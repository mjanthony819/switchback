import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/arc/button/button'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { Combobox } from '@/components/arc/combobox/combobox'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { AnimatedNumber } from '@/components/motion/animated-number'
import { ActionSwapBlurButton } from '@/components/motion/action-swap-blur'
import { Alert, AlertContent, AlertTitle } from '@/components/motion/alert'
import MapView from '@/components/MapView'
import SiteHeader from '@/components/SiteHeader'
import {
  buildGraph, nearestNode, route as findRoute, PROFILES, F, has,
  type AreaData, type Graph, type ProfileId, type Route,
} from '@/lib/graph'
import { formatMeters, formatMinutes, haversine } from '@/lib/geo'
import {
  BARRIER_KINDS, loadReports, saveReport, confirmReport, ageLabel,
  type BarrierKind, type BarrierReport,
} from '@/lib/reports'

const AREAS = [
  { id: 'iisc', label: 'IISc Bengaluru' },
  { id: 'iitb', label: 'IIT Bombay' },
]

type PickMode = 'none' | 'from' | 'to' | 'barrier'

function useAreaData(areaId: string) {
  const [data, setData] = useState<AreaData | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    setData(null)
    setError(null)
    fetch(`${import.meta.env.BASE_URL}data/${areaId}.json?v=2026-12-24b`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json: AreaData) => { if (live) setData(json) })
      .catch((e: Error) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [areaId])
  return { data, error }
}

function defaultPair(data: AreaData): [number, number] {
  const pois = data.pois
  const find = (re: RegExp) => pois.find((p) => re.test(p.n))
  const a = find(/aryabhatta hostel/i) ?? find(/main building|admin|central office/i) ?? pois[0]
  const b = find(/computer science and automation/i) ?? find(/library|physics|chemistry|department/i) ?? pois[pois.length - 1]
  if (a && b && a.i !== b.i) return [a.i, b.i]
  return [pois[0].i, pois[Math.min(pois.length - 1, Math.floor(pois.length / 2))].i]
}

function buildOverrides(graph: Graph, reports: BarrierReport[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const r of reports) {
    const penalty = r.kind === 'blocked' || r.kind === 'steps' ? -1 : r.kind === 'kerb' ? 15 : 40
    for (const e of graph.edges) {
      const a = graph.data.nodes[e.a]
      const b = graph.data.nodes[e.b]
      if (haversine(r.lat, r.lon, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) <= 14) map.set(e.key, penalty)
    }
  }
  return map
}

function nearestEdge(graph: Graph, lat: number, lon: number, candidates?: Graph['edges']) {
  const pool = candidates ?? graph.edges
  let best = pool[0]
  let bestD = Infinity
  for (const e of pool) {
    const a = graph.data.nodes[e.a]
    const b = graph.data.nodes[e.b]
    const d = haversine(lat, lon, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    if (d < bestD) { bestD = d; best = e }
  }
  return { edge: best, distance: bestD }
}

export default function App() {
  const [areaId, setAreaId] = useState('iisc')
  const { data, error } = useAreaData(areaId)
  const [profile, setProfile] = useState<ProfileId>('wheelchair')
  const [fromNode, setFromNode] = useState<number | null>(null)
  const [toNode, setToNode] = useState<number | null>(null)
  const [reports, setReports] = useState<BarrierReport[]>([])
  const [pickMode, setPickMode] = useState<PickMode>('none')
  const [showAllSegments, setShowAllSegments] = useState(false)
  const [showShortest, setShowShortest] = useState(false)
  const [draft, setDraft] = useState<{ lat: number; lon: number; edgeKey: string } | null>(null)
  const [kind, setKind] = useState<BarrierKind>('steps')
  const [note, setNote] = useState('')
  const [change, setChange] = useState<{ meters: number; minutes: number } | null>(null)
  const [shareUrl, setShareUrl] = useState('')
  const appliedQuery = useRef(false)

  const graph = useMemo(() => (data ? buildGraph(data) : null), [data])

  useEffect(() => {
    if (!data || !graph) return
    setReports(loadReports(areaId))
    if (appliedQuery.current) return
    appliedQuery.current = true
    const q = new URLSearchParams(window.location.search)
    const qa = q.get('a')
    if (qa && AREAS.some((a) => a.id === qa) && qa !== areaId) { setAreaId(qa); return }
    const qp = q.get('p') as ProfileId | null
    if (qp && PROFILES.some((p) => p.id === qp)) setProfile(qp)
    const rawF = q.get('f')
    const rawT = q.get('t')
    const qf = rawF === null ? NaN : Number(rawF)
    const qt = rawT === null ? NaN : Number(rawT)
    const okF = Number.isInteger(qf) && qf > 0 && qf < data.nodes.length
    const okT = Number.isInteger(qt) && qt > 0 && qt < data.nodes.length
    if (okF) setFromNode(qf)
    if (okT) setToNode(qt)
    if (!okF || !okT) {
      const g = buildGraph(data)
      const [a, b] = defaultPair(data)
      const reachable = findRoute(g, a, b, 'wheelchair')
      if (reachable) {
        if (!okF) setFromNode(a)
        if (!okT) setToNode(b)
      } else {
        const start = data.pois.find((x) => /aryabhatta hostel|main building|admin|central/i.test(x.n)) ?? data.pois[0]
        const target = data.pois.find((x) => x.i !== start.i && findRoute(g, start.i, x.i, 'wheelchair'))
        if (!okF) setFromNode(start.i)
        if (!okT && target) setToNode(target.i)
        else if (!okT) setToNode(b)
      }
    }
  }, [data, graph, areaId])

  const overrides = useMemo(() => (graph ? buildOverrides(graph, reports) : new Map<string, number>()), [graph, reports])

  const route = useMemo<Route | null>(() => {
    if (!graph || fromNode === null || toNode === null) return null
    return findRoute(graph, fromNode, toNode, profile, overrides)
  }, [graph, fromNode, toNode, profile, overrides])

  const shortest = useMemo<Route | null>(() => {
    if (!graph || fromNode === null || toNode === null || !showShortest) return null
    return findRoute(graph, fromNode, toNode, 'everyone', overrides)
  }, [graph, fromNode, toNode, showShortest, overrides])

  const blockedCount = useMemo(() => (route ? route.steps.filter((s) => s.warnings.length > 0).length : 0), [route])

  useEffect(() => {
    if (fromNode === null || toNode === null) return
    setShareUrl(`${window.location.origin}${import.meta.env.BASE_URL}app/?a=${areaId}&p=${profile}&f=${fromNode}&t=${toNode}`)
  }, [areaId, profile, fromNode, toNode])

  const poiOptions = useMemo(
    () => (data ? data.pois.map((p) => ({ value: String(p.i), label: p.n })) : []),
    [data]
  )

  const onPick = useCallback((lat: number, lon: number) => {
    if (!graph) return
    if (pickMode === 'from') {
      setFromNode(nearestNode(graph, lat, lon))
      setPickMode('none')
    } else if (pickMode === 'to') {
      setToNode(nearestNode(graph, lat, lon))
      setPickMode('none')
    } else if (pickMode === 'barrier') {
      const onRoute = route ? nearestEdge(graph, lat, lon, route.steps.map((s) => s.edge)) : null
      const pick = onRoute && onRoute.distance < 40 ? onRoute.edge : nearestEdge(graph, lat, lon).edge
      const a = graph.data.nodes[pick.a]
      const b = graph.data.nodes[pick.b]
      setDraft({ lat: (a[0] + b[0]) / 2, lon: (a[1] + b[1]) / 2, edgeKey: pick.key })
      setKind('steps')
      setNote('')
      setPickMode('none')
    }
  }, [graph, pickMode, route])

  const commitBarrier = () => {
    if (!graph || !draft || fromNode === null || toNode === null) return
    const report: BarrierReport = {
      id: `b-${Date.now()}`,
      area: areaId,
      kind,
      note: note.trim(),
      lat: draft.lat,
      lon: draft.lon,
      edgeKey: draft.edgeKey,
      at: new Date().toISOString(),
      confirms: 1,
    }
    const nextReports = saveReport(report)
    const after = findRoute(graph, fromNode, toNode, profile, buildOverrides(graph, nextReports))
    if (after && route) {
      setChange({ meters: Math.round(after.meters - route.meters), minutes: Math.round(after.minutes - route.minutes) })
    }
    setReports(nextReports)
    setDraft(null)
  }

  const profileDef = PROFILES.find((p) => p.id === profile)!
  const unknownShare = route && route.meters > 0 ? Math.round((route.unknownMeters / route.meters) * 100) : 0
  const segments = route ? route.steps.filter((s) => s.edge.len > 4) : []
  const shownSegments = showAllSegments ? segments : segments.slice(0, 6)
  const stepFlights = shortest ? shortest.steps.filter((s) => has(s.edge.flags, F.steps)).length : 0

  return (
    <div className="app">
      <SiteHeader active="app">
        <div className="area-pick" role="group" aria-label="Campus">
          {AREAS.map((a) => (
            <button
              key={a.id}
              className="area-btn"
              aria-pressed={a.id === areaId}
              onClick={() => { appliedQuery.current = true; setAreaId(a.id); setChange(null) }}
            >
              {a.label}
            </button>
          ))}
        </div>
      </SiteHeader>

      <div className="split">
        <aside className="panel">
          <ScrollArea className="panel-scroll" maxHeight="100%">
            <p className="eyebrow">Route planner · {data ? data.area.name : 'loading'}</p>
            <h1>Around the steps, not through them.</h1>
            <p className="lede">
              Most campus maps pick the shortest walk. For a wheelchair, a stroller or a white cane that is
              often the wrong walk. Switchback prices every segment for the body using it, and says how much
              of the route nobody has checked yet.
            </p>

            <div className="section" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
              <div className="section-label"><span>Travel profile</span></div>
              <SegmentedControl
                label="Travel profile"
                fullWidth
                options={PROFILES.map((p) => ({ value: p.id, label: p.label }))}
                value={profile}
                onValueChange={(v) => setProfile(v as ProfileId)}
              />
              <p className="blurb">{profileDef.blurb}</p>
            </div>

            <div className="section">
              <div className="section-label"><span>Journey</span><span>{pickMode !== 'none' ? 'tap the map' : ''}</span></div>
              <div className="pickers">
                <Combobox
                  label="From"
                  options={poiOptions}
                  value={fromNode !== null ? String(fromNode) : undefined}
                  onValueChange={(v) => setFromNode(Number(v))}
                  placeholder="Search buildings and landmarks"
                />
                <Combobox
                  label="To"
                  options={poiOptions}
                  value={toNode !== null ? String(toNode) : undefined}
                  onValueChange={(v) => setToNode(Number(v))}
                  placeholder="Search buildings and landmarks"
                />
              </div>
              <div className="swap-row">
                <button className="linkish" onClick={() => { setFromNode(toNode); setToNode(fromNode); setChange(null) }}>
                  Swap ends
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <Button variant="secondary" size="sm" onClick={() => setPickMode(pickMode === 'from' ? 'none' : 'from')}>
                  Pick start on map
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setPickMode(pickMode === 'to' ? 'none' : 'to')}>
                  Pick finish
                </Button>
              </div>
            </div>

            <div className="section">
              <div className="section-label"><span>This route</span><span>{profileDef.label}</span></div>
              {error && <p className="hint">Map data failed to load ({error}).</p>}
              {!route && !error && fromNode !== null && toNode !== null && (
                <div>
                  <p className="note">
                    No step-free route joins these two points: every path between them crosses steps or a
                    blocked segment. That is an answer too, and the map below still shows the network.
                  </p>
                  <div style={{ marginTop: 10 }}>
                    <Button variant="secondary" size="sm" onClick={() => setProfile('everyone')}>
                      Show the shortest walk instead
                    </Button>
                  </div>
                </div>
              )}
              {!route && !error && (fromNode === null || toNode === null) && (
                <p className="note">Choose two points to see a route.</p>
              )}
              {route && (
                <>
                  <div className="summary">
                    <div className="big">
                      <AnimatedNumber value={route.meters} format={(n) => formatMeters(n).replace(/ (m|km)$/, '')} duration={0.7} startOnView={false} />
                      <small>{formatMeters(route.meters).endsWith('km') ? 'km' : 'm'}</small>
                    </div>
                    <div className="side">
                      <div><AnimatedNumber value={route.minutes} format={(n) => formatMinutes(n)} duration={0.7} startOnView={false} /></div>
                      <div>at an easy walking pace</div>
                    </div>
                  </div>

                  <dl className="stats">
                    <div className="stat">
                      <dt>Barriers on route</dt>
                      <dd>{blockedCount} <span className="unit">segments</span></dd>
                    </div>
                    <div className="stat">
                      <dt>Nobody has checked</dt>
                      <dd>{unknownShare}<span className="unit">% of distance</span></dd>
                    </div>
                  </dl>

                  {change && (
                    <div style={{ marginTop: 12 }}>
                      <Alert variant={change.meters > 0 ? 'warning' : 'success'} onOpenChange={(o) => { if (!o) setChange(null) }}>
                        <AlertContent>
                          <AlertTitle>
                            {change.meters > 0
                              ? `Route re-planned: +${change.meters} m, +${change.minutes} min`
                              : `Barrier added. This route is unaffected.`}
                          </AlertTitle>
                        </AlertContent>
                      </Alert>
                    </div>
                  )}

                  <div className="actions">
                    <ActionSwapBlurButton
                      items={[
                        { id: 'idle', label: 'Report a barrier' },
                        { id: 'armed', label: 'Tap the map' },
                      ]}
                      value={pickMode === 'barrier' ? 'armed' : 'idle'}
                      onValueChange={(v) => setPickMode(v === 'armed' ? 'barrier' : 'none')}
                      variant="secondary"
                      size="md"
                    />
                    <CopyButton value={shareUrl} label="Copy link" variant="plain" />
                  </div>

                  <div style={{ marginTop: 12 }}>
                    <ChipGroup
                      label="Compare"
                      multiple={false}
                      options={[{ value: 'shortest', label: 'Show the shortest walk' }]}
                      value={showShortest ? ['shortest'] : []}
                      onValueChange={(v) => setShowShortest(v.includes('shortest'))}
                    />
                  </div>
                  {shortest && (
                    <p className="note" style={{ marginTop: 10 }}>
                      Shortest walk is {formatMeters(shortest.meters)}, {formatMinutes(shortest.minutes)}.
                      {' '}
                      {shortest.meters < route.meters
                        ? `This profile adds ${formatMeters(route.meters - shortest.meters)} to keep you off ${stepFlights} flights of steps.`
                        : 'No detour was needed here.'}
                    </p>
                  )}

                  {route.warnings.length > 0 && (
                    <ul className="warn-list">
                      {route.warnings.map((w) => (
                        <li key={w.label}>
                          <span className="flag">{w.label}</span>
                          <span className="count">{w.count}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="section">
                    <div className="section-label">
                      <span>Segments</span>
                      {segments.length > 6 && (
                        <button className="linkish" onClick={() => setShowAllSegments(!showAllSegments)}>
                          {showAllSegments ? 'Show fewer' : `All ${segments.length}`}
                        </button>
                      )}
                    </div>
                    <ul className="segments">
                      {shownSegments.map((s, i) => (
                        <li key={`${s.edge.key}-${i}`}>
                          <div>
                            <div className="seg-name">{s.edge.name ?? 'Unnamed path'}</div>
                            <div className="seg-meta">
                              {s.warnings.length ? s.warnings.join(' · ') : 'Nothing flagged'}
                              {s.unknown ? ' · surface not recorded' : ''}
                            </div>
                          </div>
                          <div className="seg-len">
                            {formatMeters(s.edge.len)}
                            <button
                              className="seg-flag"
                              onClick={() => {
                                const a = graph!.data.nodes[s.edge.a]
                                const b = graph!.data.nodes[s.edge.b]
                                setDraft({ lat: (a[0] + b[0]) / 2, lon: (a[1] + b[1]) / 2, edgeKey: s.edge.key })
                                setKind('blocked')
                                setNote('')
                              }}
                            >
                              Flag
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>

            <div className="section">
              <div className="section-label"><span>Reported barriers</span><span>{reports.length} on this campus</span></div>
              {reports.length === 0 && (
                <p className="note">
                  No reports yet. Anything you add is kept on this device and re-prices every route that crosses it.
                </p>
              )}
              <ul className="reports">
                {reports.slice().reverse().map((r) => (
                  <li key={r.id}>
                    <div>
                      <div>{BARRIER_KINDS.find((k) => k.id === r.kind)?.label}</div>
                      <div className="when">
                        {ageLabel(r.at)} · {r.confirms} {r.confirms === 1 ? 'confirmation' : 'confirmations'}
                        {r.note ? ` · ${r.note}` : ''}
                      </div>
                    </div>
                    <button className="linkish" onClick={() => setReports(confirmReport(r.id))}>Confirm</button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="section">
              <p className="note">
                <strong>Where the data comes from.</strong> Paths, steps and crossings are extracted from
                OpenStreetMap for this campus. Surface and incline are only known where someone tagged them,
                which is why every route reports the share it cannot vouch for. Reports you add stay on this
                device; in a deployment they would sync to the campus map.
              </p>
              <p className="note" style={{ marginTop: 8 }}>
                Built for Cosmo Hacks 2026. Code at github.com/mjanthony819/switchback.
              </p>
            </div>
          </ScrollArea>
        </aside>

        <div className="map-wrap">
          {graph && data && (
            <MapView
              graph={graph}
              data={data}
              route={route}
              alt={shortest}
              reports={reports}
              pickMode={pickMode}
              onPick={onPick}
              onSelectReport={() => setPickMode('none')}
            />
          )}
        </div>
      </div>

      <Dialog open={!!draft} onOpenChange={(o) => { if (!o) setDraft(null) }}>
        {draft && (
          <DialogContent
            title="What is wrong here?"
            description="This prices the segment for everyone routing through it. Add what you saw, not what you assume."
          >
            <div className="dialog-body">
              <div className="kind-list">
                {BARRIER_KINDS.map((k) => (
                  <button key={k.id} className="kind" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
                    <strong>{k.label}</strong>
                    <span>{k.hint}</span>
                  </button>
                ))}
              </div>
              <div className="field">
                <label htmlFor="note">Note (optional)</label>
                <input
                  id="note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. four steps at the east door, no ramp"
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button variant="primary" size="md" onClick={commitBarrier}>Add barrier</Button>
                <Button variant="ghost" size="md" onClick={() => setDraft(null)}>Cancel</Button>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
