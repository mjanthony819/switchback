import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { AreaData, Graph, Route } from '@/lib/graph';
import type { BarrierReport } from '@/lib/reports';

type Props = {
  graph: Graph;
  data: AreaData;
  route: Route | null;
  alt: Route | null;
  reports: BarrierReport[];
  pickMode: 'none' | 'from' | 'to' | 'barrier';
  onPick: (lat: number, lon: number) => void;
  onSelectReport: (r: BarrierReport) => void;
};

const ROUTE_COLOR = '#1d4a38';
const ALT_COLOR = '#8b8578';

export default function MapView({ graph, data, route, alt, reports, pickMode, onPick, onSelectReport }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const drawn = useRef<L.LayerGroup | null>(null);
  const pick = useRef(pickMode);
  pick.current = pickMode;
  const pickHandler = useRef(onPick);
  pickHandler.current = onPick;

  useEffect(() => {
    if (!holder.current || map.current) return;
    const [w, s, e, n] = data.area.bbox;
    const m = L.map(holder.current, {
      center: [(s + n) / 2, (w + e) / 2],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: true,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(m);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    m.fitBounds([[s, w], [n, e]], { padding: [24, 24] });
    m.on('click', (ev: L.LeafletMouseEvent) => {
      if (pick.current === 'none') return;
      pickHandler.current(ev.latlng.lat, ev.latlng.lng);
    });
    map.current = m;
    drawn.current = L.layerGroup().addTo(m);
    const refit = () => {
      m.invalidateSize();
      m.fitBounds([[s, w], [n, e]], { padding: [24, 24], maxZoom: 17, animate: false });
      if (m.getZoom() < 14) m.setView([(s + n) / 2, (w + e) / 2], 16, { animate: false });
    };
    setTimeout(refit, 150);
    setTimeout(refit, 700);
    setTimeout(refit, 1600);
    return () => {
      m.remove();
      map.current = null;
    };
  }, [data]);

  useEffect(() => {
    const m = map.current;
    const group = drawn.current;
    if (!m || !group) return;
    group.clearLayers();
    const { nodes } = graph.data;
    const line = (r: Route, color: string, weight: number, dash?: string) =>
      L.polyline(r.nodes.map((i) => [nodes[i][0], nodes[i][1]] as [number, number]), {
        color,
        weight,
        opacity: dash ? 0.55 : 0.95,
        dashArray: dash,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(group);

    if (alt) line(alt, ALT_COLOR, 3, '6 6');
    if (route) {
      L.polyline(route.nodes.map((i) => [nodes[i][0], nodes[i][1]] as [number, number]), {
        color: '#ffffff',
        weight: 9,
        opacity: 0.5,
      }).addTo(group);
      line(route, ROUTE_COLOR, 5);
      const first = route.nodes[0];
      const last = route.nodes[route.nodes.length - 1];
      L.circleMarker([nodes[first][0], nodes[first][1]], {
        radius: 8, color: '#ffffff', weight: 3, fillColor: ROUTE_COLOR, fillOpacity: 1,
      }).addTo(group).bindTooltip('Start', { direction: 'top', offset: [0, -8] });
      L.circleMarker([nodes[last][0], nodes[last][1]], {
        radius: 8, color: '#ffffff', weight: 3, fillColor: '#14140f', fillOpacity: 1,
      }).addTo(group).bindTooltip('Finish', { direction: 'top', offset: [0, -8] });
    }

    for (const r of reports) {
      const marker = L.circleMarker([r.lat, r.lon], {
        radius: 7, color: '#ffffff', weight: 2.5, fillColor: '#b23a2e', fillOpacity: 1,
      }).addTo(group);
      marker.bindTooltip(r.kind === 'steps' ? 'Steps reported' : r.kind === 'blocked' ? 'Path blocked' : 'Barrier reported', {
        direction: 'top', offset: [0, -6],
      });
      marker.on('click', () => onSelectReport(r));
    }
  }, [route, alt, reports, graph, onSelectReport]);

  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    el.style.cursor = pickMode === 'none' ? '' : 'crosshair';
  }, [pickMode]);

  return <div ref={holder} className="map-holder" aria-label="Route map" />;
}
