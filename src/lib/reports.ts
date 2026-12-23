export type BarrierKind = 'steps' | 'blocked' | 'rough' | 'steep' | 'kerb';

export type BarrierReport = {
  id: string;
  area: string;
  kind: BarrierKind;
  note: string;
  lat: number;
  lon: number;
  edgeKey: string;
  at: string;
  confirms: number;
};

export const BARRIER_KINDS: { id: BarrierKind; label: string; hint: string }[] = [
  { id: 'steps', label: 'Steps here', hint: 'A flight the map has not recorded, or one it thinks is a ramp' },
  { id: 'blocked', label: 'Path blocked', hint: 'Construction, locked gate, or a barrier across the whole path' },
  { id: 'rough', label: 'Rough surface', hint: 'Gravel, broken paving, mud' },
  { id: 'steep', label: 'Steep ramp', hint: 'Too steep to push up without help' },
  { id: 'kerb', label: 'Raised kerb', hint: 'A kerb with no dropped section' },
];

const KEY = 'switchback.reports.v1';

export function loadReports(area: string): BarrierReport[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const all = JSON.parse(raw) as BarrierReport[];
    return all.filter((r) => r.area === area);
  } catch {
    return [];
  }
}

export function saveReport(report: BarrierReport): BarrierReport[] {
  let all: BarrierReport[] = [];
  try {
    all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as BarrierReport[];
  } catch {
    all = [];
  }
  all.push(report);
  localStorage.setItem(KEY, JSON.stringify(all));
  return all.filter((r) => r.area === report.area);
}

export function confirmReport(id: string): BarrierReport[] {
  let all: BarrierReport[] = [];
  try {
    all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as BarrierReport[];
  } catch {
    all = [];
  }
  const next = all.map((r) => (r.id === id ? { ...r, confirms: r.confirms + 1 } : r));
  localStorage.setItem(KEY, JSON.stringify(next));
  const one = next.find((r) => r.id === id);
  return one ? next.filter((r) => r.area === one.area) : next;
}

export function overridesFor(reports: BarrierReport[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of reports) {
    if (r.kind === 'blocked' || r.kind === 'steps') map.set(r.edgeKey, -1);
    else if (r.kind === 'rough') map.set(r.edgeKey, 40);
    else if (r.kind === 'steep') map.set(r.edgeKey, 40);
    else if (r.kind === 'kerb') map.set(r.edgeKey, 15);
  }
  return map;
}

export function ageLabel(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? 'a month ago' : `${months} months ago`;
}
