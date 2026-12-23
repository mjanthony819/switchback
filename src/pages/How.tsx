import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'

const base = import.meta.env.BASE_URL

const costs: { profile: string; steps: string; kerb: string; rough: string; steep: string; crossing: string }[] = [
  { profile: 'Wheelchair', steps: 'blocked', kerb: '+12 m', rough: '×2.8', steep: '×3.2', crossing: 'no charge' },
  { profile: 'Stroller', steps: 'blocked', kerb: '+6 m', rough: '×2.2', steep: '×2.4', crossing: 'no charge' },
  { profile: 'Low vision', steps: '×2.3', kerb: 'no charge', rough: '×1.4', steep: 'no charge', crossing: '+25 m' },
  { profile: 'Everyone', steps: '×1.6', kerb: 'no charge', rough: 'no charge', steep: 'no charge', crossing: 'no charge' },
]

export default function How() {
  return (
    <div className="site">
      <SiteHeader active="how" />
      <main className="page">
        <section className="page-head">
          <p className="eyebrow">What it does</p>
          <h1>Four steps, and what each one costs.</h1>
          <p className="hero-lede">
            Switchback is a graph, a cost model and a search, plus the honesty layer around them. Nothing in
            it is a model output that cannot be inspected: the numbers below are the routing weights, and they
            live in <code>src/lib/graph.ts</code> where anyone can read or argue with them.
          </p>
        </section>

        <section className="prose-block">
          <h2>1. Build a walkable graph</h2>
          <p>
            <code>scripts/build-graph.mjs</code> reads an OpenStreetMap XML extract and keeps the pedestrian
            network: footways, paths, steps, pedestrian streets, living streets, service roads and residential
            streets. Consecutive nodes become segments with a haversine length. Each segment carries the tags
            that matter to a body in motion: steps, surface, incline, kerb, width, wheelchair access,
            construction, and whether a crossing has tactile paving. Isolated fragments are dropped and only
            the largest connected component survives, so the router never sends anyone into a stub.
          </p>
          <p className="note">
            IISc Bengaluru: 3,423 nodes, 3,906 segments, 284 named buildings and landmarks. IIT Bombay: 1,289
            nodes, 1,400 segments. Both are built from a live OpenStreetMap extract on the day of the build.
          </p>
        </section>

        <section className="prose-block">
          <h2>2. Price each segment for a profile</h2>
          <p>
            A segment's cost is its length multiplied by the profile's factor, plus a flat charge in metres.
            Blocked segments are removed from the search entirely. "No charge" means the profile treats the
            feature as neutral, not that the feature is absent.
          </p>
          <table className="cost-table">
            <thead>
              <tr>
                <th scope="col">Profile</th>
                <th scope="col">Steps</th>
                <th scope="col">Raised kerb</th>
                <th scope="col">Rough surface</th>
                <th scope="col">Steep ramp</th>
                <th scope="col">Crossing, no tactile paving</th>
              </tr>
            </thead>
            <tbody>
              {costs.map((c) => (
                <tr key={c.profile}>
                  <th scope="row">{c.profile}</th>
                  <td className={c.steps === 'blocked' ? 'cell-block' : ''}>{c.steps}</td>
                  <td>{c.kerb}</td>
                  <td>{c.rough}</td>
                  <td>{c.steep}</td>
                  <td>{c.crossing}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">
            The multipliers are judgement calls, not measurements. They are deliberately visible so a campus
            accessibility officer can say "a raised kerb costs a wheelchair user more than twelve metres" and
            change one line.
          </p>
        </section>

        <section className="prose-block">
          <h2>3. Search, then re-search when someone corrects the map</h2>
          <p>
            Routing is A* over the segment graph with a haversine heuristic, run once per profile. A barrier
            report adds a penalty, or a block, to the segment nearest the tap: steps or a blocked path make it
            impassable, rough surface and steep ramps add forty metres, a kerb adds fifteen. The route is
            recomputed and the panel reports what the change cost in distance and time, so a report is
            visibly worth making.
          </p>
        </section>

        <section className="prose-block">
          <h2>4. Say what is unknown</h2>
          <p>
            Every segment knows whether its surface and incline were ever tagged. The route sums the distance
            on untagged ground and shows it as a share of the whole. The step-free route from Aryabhatta
            Hostel to Computer Science and Automation carries 67% of its length with no surface record, which
            is the honest answer to "is this accessible" in a country where footpath tagging is thin.
          </p>
          <p>
            The comparison control draws the unrestricted shortest walk underneath the profile's route, so the
            detour a profile costs is visible rather than asserted.
          </p>
        </section>

        <section className="prose-block two-col">
          <div>
            <h2>Data</h2>
            <p className="note">
              Path data &copy; OpenStreetMap contributors, ODbL. Barrier reports are stored in the browser's
              local storage in this build. A deployment would need a shared store with moderation and expiry,
              because accessibility data decays: a dropped kerb gets rebuilt, a gate gets locked, a ramp gets
              removed.
            </p>
          </div>
          <div>
            <h2>How it was built</h2>
            <p className="note">
              React 19, Vite and TypeScript. The component layer is Arc UI and beUI, installed as source
              through the shadcn registry; the layout, type and palette are hand-written. Built with AI
              assistance, and the routing model and cost table were worked through with it rather than
              generated by it.
            </p>
          </div>
        </section>

        <section className="cta">
          <div>
            <h2>Open the planner</h2>
            <p className="note">Real campus, real paths, real gaps in the data.</p>
          </div>
          <a className="btn-primary" href={`${base}app/`}>Open the planner</a>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
