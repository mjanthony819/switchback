export type AreaData = {
  area: { id: string; name: string; bbox: [number, number, number, number] };
  built: string;
  source: string;
  nodes: [number, number][];
  edges: [number, number, number, number, number][];
  names: string[];
  pois: { n: string; k: string; i: number }[];
};

export const F = {
  steps: 1, unpaved: 2, steep: 4, kerb: 8, noTactile: 16, narrow: 32,
  wcLimited: 64, construction: 128, surfaceKnown: 256, inclineKnown: 512,
} as const;

export type ProfileId = 'wheelchair' | 'stroller' | 'lowvision' | 'everyone';
export type Profile = { id: ProfileId; label: string; blurb: string };

export const PROFILES: Profile[] = [
  { id: 'wheelchair', label: 'Wheelchair', blurb: 'Steps and stairs are out. Rough ground, kerbs and steep ramps cost extra.' },
  { id: 'stroller', label: 'Stroller', blurb: 'No steps. Kerbs and rough surfaces cost extra.' },
  { id: 'lowvision', label: 'Low vision', blurb: 'Steps allowed. Crossings without tactile paving cost extra.' },
  { id: 'everyone', label: 'Everyone', blurb: 'Shortest walk. Barriers are reported, not avoided.' },
];

export type Edge = { i: number; a: number; b: number; len: number; flags: number; name: string | null; key: string };
export type Graph = { data: AreaData; edges: Edge[]; adjacency: number[][] };

export function buildGraph(data: AreaData): Graph {
  const edges: Edge[] = data.edges.map((e, i) => ({
    i, a: e[0], b: e[1], len: e[2], flags: e[3],
    name: e[4] >= 0 ? data.names[e[4]] : null,
    key: `${e[0]}-${e[1]}`,
  }));
  const adjacency: number[][] = data.nodes.map(() => []);
  for (const e of edges) { adjacency[e.a].push(e.i); adjacency[e.b].push(e.i); }
  return { data, edges, adjacency };
}

export const has = (flags: number, bit: number) => (flags & bit) !== 0;

export type Penalty = { blocked: boolean; multiplier: number; extraMeters: number };

export function edgeCost(edge: Edge, profile: ProfileId, overrides: Map<string, number>): Penalty {
  let blocked = false, multiplier = 1, extraMeters = 0;
  const f = edge.flags;
  if (has(f, F.construction)) blocked = true;
  if (profile === 'wheelchair') {
    if (has(f, F.steps)) blocked = true;
    if (has(f, F.wcLimited)) multiplier += 2.5;
    if (has(f, F.unpaved)) multiplier += 1.8;
    if (has(f, F.steep)) multiplier += 2.2;
    if (has(f, F.kerb)) extraMeters += 12;
    if (has(f, F.narrow)) multiplier += 1.4;
  } else if (profile === 'stroller') {
    if (has(f, F.steps)) blocked = true;
    if (has(f, F.unpaved)) multiplier += 1.2;
    if (has(f, F.steep)) multiplier += 1.4;
    if (has(f, F.kerb)) extraMeters += 6;
  } else if (profile === 'lowvision') {
    if (has(f, F.noTactile)) extraMeters += 25;
    if (has(f, F.steps)) multiplier += 1.3;
    if (has(f, F.unpaved)) multiplier += 0.4;
  } else {
    if (has(f, F.steps)) multiplier += 0.6;
  }
  const override = overrides.get(edge.key);
  if (override !== undefined) {
    if (override === -1) blocked = true;
    else extraMeters += override;
  }
  return { blocked, multiplier, extraMeters };
}

export type RouteStep = { edge: Edge; from: number; to: number; warnings: string[]; unknown: boolean };
export type Route = {
  nodes: number[]; steps: RouteStep[]; meters: number; cost: number; minutes: number;
  unknownMeters: number; warnings: { label: string; count: number }[];
};

export function nearestNode(graph: Graph, lat: number, lon: number): number {
  let best = -1, bestD = Infinity;
  const { nodes } = graph.data;
  for (let i = 0; i < nodes.length; i++) {
    const d = (nodes[i][0] - lat) ** 2 + (nodes[i][1] - lon) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

export function route(graph: Graph, startNode: number, endNode: number, profile: ProfileId, overrides: Map<string, number> = new Map()): Route | null {
  const { nodes } = graph.data;
  const n = nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prevNode = new Int32Array(n).fill(-1);
  const prevEdge = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const target = nodes[endNode];
  const heuristic = (i: number) => {
    const p = nodes[i];
    return Math.hypot((p[0] - target[0]) * 111320, (p[1] - target[1]) * 111320 * Math.cos((p[0] * Math.PI) / 180)) * 0.9;
  };
  const heap: { node: number; f: number }[] = [];
  const push = (node: number, f: number) => {
    heap.push({ node, f });
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].f <= heap[i].f) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].f < heap[m].f) m = l;
        if (r < heap.length && heap[r].f < heap[m].f) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };

  dist[startNode] = 0;
  push(startNode, heuristic(startNode));
  while (heap.length) {
    const { node } = pop();
    if (done[node]) continue;
    done[node] = 1;
    if (node === endNode) break;
    for (const ei of graph.adjacency[node]) {
      const edge = graph.edges[ei];
      const other = edge.a === node ? edge.b : edge.a;
      if (done[other]) continue;
      const penalty = edgeCost(edge, profile, overrides);
      if (penalty.blocked) continue;
      const nd = dist[node] + edge.len * penalty.multiplier + penalty.extraMeters;
      if (nd < dist[other]) {
        dist[other] = nd;
        prevNode[other] = node;
        prevEdge[other] = ei;
        push(other, nd + heuristic(other));
      }
    }
  }
  if (startNode !== endNode && prevNode[endNode] === -1) return null;

  const steps: RouteStep[] = [];
  const path: number[] = [];
  let cur = endNode;
  path.push(cur);
  while (cur !== startNode) {
    const ei = prevEdge[cur];
    if (ei < 0) break;
    const edge = graph.edges[ei];
    const warnings: string[] = [];
    const f = edge.flags;
    if (has(f, F.steps)) warnings.push('Steps');
    if (has(f, F.unpaved)) warnings.push('Unpaved surface');
    if (has(f, F.steep)) warnings.push('Steep incline');
    if (has(f, F.kerb)) warnings.push('Raised kerb');
    if (has(f, F.noTactile)) warnings.push('Crossing, no tactile paving');
    if (has(f, F.narrow)) warnings.push('Narrow passage');
    if (has(f, F.wcLimited)) warnings.push('Limited wheelchair access');
    const unknown = !has(f, F.surfaceKnown) || !has(f, F.inclineKnown);
    steps.push({ edge, from: prevNode[cur], to: cur, warnings, unknown });
    path.push(prevNode[cur]);
    cur = prevNode[cur];
  }
  steps.reverse();
  path.reverse();

  const meters = steps.reduce((s, x) => s + x.edge.len, 0);
  const unknownMeters = steps.reduce((s, x) => s + (x.unknown ? x.edge.len : 0), 0);
  const tally = new Map<string, number>();
  for (const s of steps) for (const w of s.warnings) tally.set(w, (tally.get(w) ?? 0) + 1);
  const warnings = [...tally.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);

  return { nodes: path, steps, meters, cost: dist[endNode], minutes: meters / (1.32 * 60), unknownMeters, warnings };
}
