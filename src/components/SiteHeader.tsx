import type { ReactNode } from 'react'

export default function SiteHeader({ active, children }: { active: 'home' | 'how' | 'app'; children?: ReactNode }) {
  const base = import.meta.env.BASE_URL
  return (
    <header className="topbar">
      <a className="brand" href={base}>
        Switchback<span>step-free routing for campuses</span>
      </a>
      <nav className="site-nav" aria-label="Sections">
        <a href={base} aria-current={active === 'home' ? 'page' : undefined}>Overview</a>
        <a href={`${base}how/`} aria-current={active === 'how' ? 'page' : undefined}>What it does</a>
        <a href={`${base}app/`} aria-current={active === 'app' ? 'page' : undefined}>Planner</a>
      </nav>
      {children ? <div className="topbar-extra">{children}</div> : null}
    </header>
  )
}
