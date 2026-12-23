import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'

const base = import.meta.env.BASE_URL

function RouteSketch() {
  return (
    <svg className="sketch" viewBox="0 0 520 340" role="img" aria-label="A shortest path running through a flight of steps, and a longer step-free path going around them">
      <rect x="0" y="0" width="520" height="340" fill="none" />
      <g stroke="#d9d5c9" strokeWidth="1">
        <line x1="40" y1="60" x2="480" y2="60" />
        <line x1="40" y1="120" x2="480" y2="120" />
        <line x1="40" y1="180" x2="480" y2="180" />
        <line x1="40" y1="240" x2="480" y2="240" />
        <line x1="120" y1="20" x2="120" y2="320" />
        <line x1="280" y1="20" x2="280" y2="320" />
        <line x1="400" y1="20" x2="400" y2="320" />
      </g>
      <g>
        <rect x="216" y="112" width="86" height="60" fill="#e7e3d7" stroke="#c9c4b4" />
        {[0, 1, 2, 3].map((i) => (
          <line key={i} x1="216" y1={126 + i * 12} x2="302" y2={126 + i * 12} stroke="#a9a495" strokeWidth="2" />
        ))}
        <text x="259" y="196" textAnchor="middle" fontSize="10" fill="#6f6e62" letterSpacing="1.4">STEPS</text>
      </g>
      <path d="M70 270 L216 270 L259 142 L302 270 L470 270" fill="none" stroke="#8b8578" strokeWidth="2" strokeDasharray="5 6" />
      <path d="M70 270 L120 270 L120 150 L120 96 L400 96 L400 230 L470 230" fill="none" stroke="#1d4a38" strokeWidth="3.5" strokeLinejoin="round" />
      <circle cx="70" cy="270" r="6" fill="#1d4a38" />
      <circle cx="470" cy="230" r="6" fill="#14140f" />
      <text x="70" y="296" fontSize="10" fill="#6f6e62" letterSpacing="1.4">START</text>
      <text x="432" y="256" fontSize="10" fill="#6f6e62" letterSpacing="1.4">FINISH</text>
      <text x="330" y="118" fontSize="10" fill="#b23a2e" letterSpacing="1.2">SHORTEST, 210 M</text>
      <text x="150" y="88" fontSize="10" fill="#1d4a38" letterSpacing="1.2">STEP-FREE, 290 M</text>
    </svg>
  )
}

export default function Landing() {
  return (
    <div className="site">
      <SiteHeader active="home" />
      <main className="page">
        <section className="hero">
          <div>
            <p className="eyebrow">Cosmo Hacks 2026 · Tech for student and community life</p>
            <h1>The shortest way is not always a way through.</h1>
            <p className="hero-lede">
              Campus maps give the shortest walk. For a wheelchair, a stroller or a white cane, that walk
              usually goes up a flight of steps, over broken paving, or across a road with no tactile edge.
              Switchback prices every path segment for the body using it, routes around what blocks you, and
              says plainly how much of the route nobody has checked.
            </p>
            <div className="hero-actions">
              <a className="btn-primary" href={`${base}app/`}>Open the planner</a>
              <a className="btn-quiet" href={`${base}how/`}>What it does</a>
            </div>
            <p className="hero-meta">
              Two campuses ship with it: IISc Bengaluru and IIT Bombay. Anywhere with mapped footpaths can be
              added from an OpenStreetMap extract.
            </p>
          </div>
          <div className="hero-art">
            <RouteSketch />
          </div>
        </section>

        <section className="band">
          <div className="band-figure">
            <div className="figure-number">47</div>
            <p className="figure-label">
              flights of steps on the IISc pedestrian network. A shortest-path router walks straight through
              them.
            </p>
          </div>
          <div className="band-figure">
            <div className="figure-number">3,906</div>
            <p className="figure-label">
              path segments extracted for that campus, each carrying what OpenStreetMap knows about its
              surface, incline, kerbs and width.
            </p>
          </div>
          <div className="band-figure">
            <div className="figure-number">67%</div>
            <p className="figure-label">
              of the step-free route from Aryabhatta Hostel to Computer Science and Automation sits on paths
              whose surface nobody recorded. Switchback reports that share instead of implying the route is
              verified.
            </p>
          </div>
        </section>

        <section className="prose-block">
          <h2>What it actually does</h2>
          <ol className="numbered">
            <li>
              <strong>Prices the route for a body, not an average.</strong> Wheelchair and stroller profiles
              refuse steps outright and add cost for raised kerbs, rough ground, steep ramps and narrow
              passages. Low vision allows steps but charges crossings without tactile paving.
            </li>
            <li>
              <strong>Routes on a real network.</strong> The map is not a drawing: it is a graph built from
              OpenStreetMap, cleaned to its largest connected component, then searched with A* under the
              profile's cost model.
            </li>
            <li>
              <strong>Lets people correct the map.</strong> Tap a path, report what is there (steps the map
              missed, a blocked gate, rough surface, a kerb with no dropped section), and the route re-plans
              with the detour cost shown.
            </li>
            <li>
              <strong>Says what it does not know.</strong> Every route states the share of its distance whose
              surface and incline are untagged, and lists the barriers it crosses rather than hiding them.
            </li>
          </ol>
        </section>

        <section className="prose-block two-col">
          <div>
            <h2>Who it is for</h2>
            <p>
              Students and staff who cannot take the stairs, parents pushing a stroller across campus,
              visitors who do not know which door has a ramp, and the accessibility office that currently
              answers those questions one email at a time. It is also a tool for the people who map: a
              barrier report is a correction to shared data, not a complaint.
            </p>
          </div>
          <div>
            <h2>What it will not do</h2>
            <p>
              It will not tell you a route is accessible when nobody has checked it. It does not model
              building interiors, door widths or gradients from elevation data, and its reports live on your
              device in this build. Those limits are written down in the planner and in the repository,
              because a tool that overstates its certainty is worse than one that admits a gap.
            </p>
          </div>
        </section>

        <section className="cta">
          <div>
            <h2>Try it on a real campus</h2>
            <p className="note">
              Choose IISc Bengaluru, pick a start and a finish, then switch profiles to see the route change.
            </p>
          </div>
          <a className="btn-primary" href={`${base}app/`}>Open the planner</a>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
