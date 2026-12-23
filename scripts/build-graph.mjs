// Build a routing graph from an OSM XML extract (api.openstreetmap.org/api/0.6/map?bbox=...)
import fs from 'node:fs';
import path from 'node:path';

const [,, inFile, outName, label] = process.argv;
const xml = fs.readFileSync(inFile, 'utf8');

const ROADS = new Set(['footway','path','steps','pedestrian','living_street','service','residential','unclassified','tertiary','secondary','primary','track','cycleway','corridor','crossing']);
const BAD_SURFACE = new Set(['unpaved','gravel','dirt','ground','earth','grass','mud','sand','cobblestone','sett','pebblestone','woodchips','compacted','fine_gravel']);
const GOOD_SURFACE = new Set(['asphalt','paved','concrete','concrete:plates','concrete:lanes','paving_stones','sett','metal','wood','rubber','tartan']);

const nodes = new Map(); // id -> [lat, lon]
const ways = []; // {id, refs, tags}
const rawPois = [];

const nodeRe = /<node\b([^>]*?)(\/?)>/g;
const wayRe = /<way\b[^>]*>([\s\S]*?)<\/way>/g;
const tagRe = /<tag\b([^>]*)\/>/g;
function attrs(s){ const o={}; s.replace(/([a-zA-Z_:]+)="([^"]*)"/g,(_,k,v)=>{o[k]=v;return ''}); return o; }

let m;
while ((m = nodeRe.exec(xml))) {
  const a = attrs(m[1]);
  if (a.lat && a.lon) nodes.set(a.id, [parseFloat(a.lat), parseFloat(a.lon), a.id]);
}
// node tags (POIs)
const nodeBlockRe = /<node\b([^>]*)>([\s\S]*?)<\/node>/g;
while ((m = nodeBlockRe.exec(xml))) {
  const a = attrs(m[1]);
  const tags = {}; let t;
  while ((t = tagRe.exec(m[2]))) { const ta = attrs(t[1]); tags[ta.k] = ta.v; }
  tagRe.lastIndex = 0;
  if (tags.name && (tags.amenity || tags.building || tags.shop || tags.office || tags.tourism || tags.leisure)) {
    rawPois.push({ name: tags.name, kind: tags.amenity || tags.building || tags.shop || tags.tourism || tags.leisure, lat: parseFloat(a.lat), lon: parseFloat(a.lon) });
  }
}

while ((m = wayRe.exec(xml))) {
  const head = attrs(m[0].slice(0, m[0].indexOf('>')));
  const body = m[1];
  const refs = [...body.matchAll(/<nd\b([^>]*)\/>/g)].map(r => attrs(r[1]).ref);
  const tags = {}; let t;
  while ((t = tagRe.exec(body))) { const ta = attrs(t[1]); tags[ta.k] = ta.v; }
  tagRe.lastIndex = 0;
  const hw = tags.highway;
  const isBuilding = tags.building && tags.name;
  if (hw && ROADS.has(hw) && refs.length > 1) ways.push({ refs, tags, hw });
  else if (isBuilding) {
    // building centroid as a POI
    const pts = refs.map(r => nodes.get(r)).filter(Boolean);
    if (pts.length) {
      const lat = pts.reduce((s,p)=>s+p[0],0)/pts.length;
      const lon = pts.reduce((s,p)=>s+p[1],0)/pts.length;
      rawPois.push({ name: tags.name, kind: tags.building === 'yes' ? (tags.amenity || 'building') : tags.building, lat, lon });
    }
  }
}

const B = { steps:1, unpaved:2, steep:4, kerb:8, noTactile:16, narrow:32, wcLimited:64, construction:128, surfaceKnown:256, inclineKnown:512 };
const names = []; const nameIdx = new Map();
function ni(n){ if(!n) return -1; if(!nameIdx.has(n)){ nameIdx.set(n, names.length); names.push(n);} return nameIdx.get(n); }

const idx = new Map(); const outNodes = [];
function nodeId(osmId){
  if (idx.has(osmId)) return idx.get(osmId);
  const n = nodes.get(osmId); if (!n) return -1;
  const id = outNodes.length; outNodes.push([+n[0].toFixed(6), +n[1].toFixed(6)]); idx.set(osmId, id); return id;
}
function hav(a,b){
  const R=6371000, toR=Math.PI/180;
  const dLat=(b[0]-a[0])*toR, dLon=(b[1]-a[1])*toR;
  const s=Math.sin(dLat/2)**2 + Math.cos(a[0]*toR)*Math.cos(b[0]*toR)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(s));
}

const edges = [];
for (const w of ways) {
  const t = w.tags;
  let flags = 0;
  if (w.hw === 'steps') flags |= B.steps;
  if (t.conveying === 'yes') flags |= B.steps;
  const surf = t.surface;
  if (surf) { flags |= B.surfaceKnown; if (BAD_SURFACE.has(surf)) flags |= B.unpaved; }
  const inc = t.incline;
  if (inc) { flags |= B.inclineKnown; const v = parseFloat(inc); if (inc === 'steep' || inc === 'up' && false || (!isNaN(v) && Math.abs(v) >= 8)) flags |= B.steep; }
  if (t.kerb === 'raised' || t.kerb === 'high') flags |= B.kerb;
  if (t.wheelchair === 'no' || t.wheelchair === 'limited') flags |= B.wcLimited;
  if (t.construction || t.access === 'no' || t.access === 'private') flags |= B.construction;
  if (t.width) { const wd = parseFloat(t.width); if (!isNaN(wd) && wd < 1.2) flags |= B.narrow; }
  const crossing = t.footway === 'crossing' || t.highway === 'crossing' || !!t.crossing;
  if (crossing && t.tactile_paving !== 'yes') flags |= B.noTactile;
  const name = t.name || t.ref || null;
  for (let i = 0; i < w.refs.length - 1; i++) {
    const a = nodeId(w.refs[i]), b = nodeId(w.refs[i+1]);
    if (a < 0 || b < 0 || a === b) continue;
    const len = hav(outNodes[a], outNodes[b]);
    if (len < 0.4) continue;
    edges.push([a, b, +len.toFixed(1), flags, ni(name)]);
  }
}

// keep the largest connected component
const adj = outNodes.map(() => []);
for (const e of edges) { adj[e[0]].push(e[1]); adj[e[1]].push(e[0]); }
const comp = new Int32Array(outNodes.length).fill(-1);
let best = -1, bestSize = 0, c = 0;
for (let s = 0; s < outNodes.length; s++) {
  if (comp[s] !== -1 || adj[s].length === 0) continue;
  const stack = [s]; comp[s] = c; let size = 0;
  while (stack.length) { const v = stack.pop(); size++;
    for (const w of adj[v]) if (comp[w] === -1) { comp[w] = c; stack.push(w); } }
  if (size > bestSize) { bestSize = size; best = c; }
  c++;
}
const keepEdges = edges.filter(e => comp[e[0]] === best);
const used = new Map(); const finalNodes = []; const remap = new Int32Array(outNodes.length).fill(-1);
for (const e of keepEdges) for (const v of [e[0], e[1]]) if (remap[v] === -1) { remap[v] = finalNodes.length; finalNodes.push(outNodes[v]); }
const finalEdges = keepEdges.map(e => [remap[e[0]], remap[e[1]], e[2], e[3], e[4]]);

// POIs snapped to nearest node in graph
const pois = [];
const seenPoi = new Set();
for (const p of rawPois) {
  if (!p.name || seenPoi.has(p.name + p.kind)) continue;
  let bd = Infinity, bi = -1;
  for (let i = 0; i < finalNodes.length; i++) {
    const d = (finalNodes[i][0]-p.lat)**2 + (finalNodes[i][1]-p.lon)**2;
    if (d < bd) { bd = d; bi = i; }
  }
  if (bi < 0 || bd > 0.0004) continue; // ~ 200 m
  seenPoi.add(p.name + p.kind);
  pois.push({ n: p.name, k: p.kind, i: bi });
}
pois.sort((a,b)=>a.n.localeCompare(b.n));

const lats = finalNodes.map(n=>n[0]), lons = finalNodes.map(n=>n[1]);
const out = {
  area: { id: outName, name: label, bbox: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)] },
  built: new Date().toISOString().slice(0,10),
  source: 'OpenStreetMap contributors (ODbL)',
  nodes: finalNodes,
  edges: finalEdges,
  names,
  pois,
};
fs.mkdirSync('public/data', { recursive: true });
fs.writeFileSync(`public/data/${outName}.json`, JSON.stringify(out));
console.log(outName, 'nodes', finalNodes.length, 'edges', finalEdges.length, 'pois', pois.length, 'bytes', fs.statSync(`public/data/${outName}.json`).size);
