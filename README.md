# Switchback

Step-free walking routes for a campus, priced for the body using them.

Most campus maps give the shortest walk. For a wheelchair, a stroller, or a white cane that is
often the wrong walk: the shortest line goes up a flight of steps, over broken paving, or across
a road with no tactile edge. Switchback builds a walkable graph from OpenStreetMap, prices every
segment against a travel profile, and routes with A* over those prices. It also states what it
cannot vouch for: the share of the route whose surface and incline nobody has recorded.

## What it does

- **Four travel profiles.** Wheelchair and stroller block steps outright and price kerbs, rough
  ground, narrow passages and steep ramps. Low vision allows steps but prices crossings that have
  no tactile paving. "Everyone" is the plain shortest walk, kept for comparison.
- **A real graph, not a drawing.** `scripts/build-graph.mjs` reads an OSM extract, keeps the
  pedestrian network, computes segment lengths, flags steps, unpaved surfaces, steep inclines,
  raised kerbs, narrow passages, crossings without tactile paving and construction, then keeps the
  largest connected component. Two campuses ship with the app (IISc Bengaluru: 3,423 nodes, 3,906
  segments, 284 named buildings; IIT Bombay: 1,289 nodes, 1,400 segments).
- **Barrier reports.** Anyone can tap a path and report what is actually there: steps the map
  missed, a blocked path, rough surface, a steep ramp, a raised kerb. The report re-prices that
  segment, the route re-plans live, and the panel says what the detour cost.
- **Honest uncertainty.** Every route shows the percentage of its distance whose surface and
  incline are untagged, and lists the barriers it crosses rather than hiding them.
- **Shareable routes.** The URL carries campus, profile and both ends.

## Running it

```bash
npm install
npm run dev
```

Rebuild a campus graph from a fresh OSM extract:

```bash
curl -A 'switchback/1.0' "https://api.openstreetmap.org/api/0.6/map?bbox=80.4950,16.5050,80.5060,16.5210" -o data/vitap.osm
node scripts/build-graph.mjs data/vitap.osm vitap "VIT-AP"
```

The first argument is the OSM XML file, the second the output id under `public/data/`, the third the
label shown in the app. Add the id to `AREAS` in `src/App.tsx` to switch to it in the UI.

## Stack

React 19 + Vite + TypeScript. The component layer is two component libraries, installed as source
through the shadcn registry rather than pulled in as a package:

- **Arc UI** — design foundation tokens, button, segmented control, combobox, dialog, copy button,
  scroll area, chip group (`src/components/arc/`).
- **beUI** — animated number, action-swap button, alert, radio, switch, toast stack
  (`src/components/motion/`).

The layout, type scale and palette are hand-written in `src/index.css`; neither library picks the
composition.

Routing lives in `src/lib/graph.ts` (graph build, cost model per profile, A* with a haversine
heuristic), geometry in `src/lib/geo.ts`, barrier reports in `src/lib/reports.ts`.

## Data and limits

Path data comes from OpenStreetMap contributors, ODbL. Reports are kept in `localStorage`, so they
are per device: a real deployment would sync them to a shared store with moderation and expiry,
because accessibility data decays. Tags are uneven in India, which is why the app surfaces the
untagged share instead of implying the route is verified. Routing is over tagged paths only;
building interiors are not modelled.

## AI disclosure

Built with AI assistance: the architecture, routing model, cost model and copy were worked through
with an AI assistant, and the code was written with it. Every design decision in the cost model is
stated in `src/lib/graph.ts` and can be read and challenged there.

Built for Cosmo Hacks 2026 (theme: Tech for Student & Community Life).
