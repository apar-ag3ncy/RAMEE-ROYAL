import { inUdaipur, type Page } from './guide'
import { MapIcon, Profile, ServiceBell, UsersThree, landmarkIcons, line } from './icons'
import { buggy as Buggy } from './MapIcons'
import type { GuestSnapshot } from './service/model'

const Expand = line('M14 4h6v6m0-6-6.5 6.5M10 20H4v-6m0 6 6.5-6.5')

type HomeProps = {
  guest?: GuestSnapshot
  go: (view: Page) => void
  night: boolean
  now: number
}

export function Home({ guest, go, night, now }: HomeProps) {
  const date = inUdaipur(now).slice(0, 10)
  const name = guest?.guest.name
  return (
    <div className="guide-page guide-home">
      <div className="home-masthead">
        <header className="guide-head">
          <div className="home-venue">
            Ramee Royal Resort &amp; Spa
            <span>Udaipur, Rajasthan</span>
          </div>
          <button
            className="glass-chip"
            onClick={() => go('stay')}
            aria-label={name || 'Guest sign in'}
          >
            <Profile size={19} />
            <span>{name ? name.split(' ')[0] : 'Sign in'}</span>
          </button>
        </header>
        <div className="invitation">
          <h1>
            {date < '2027-02-15' ? 'You’re invited' : date > '2027-02-17' ? 'Thank you' : 'Welcome'}
          </h1>
          <p>15–17 February 2027</p>
        </div>
      </div>
      <button className="home-map" aria-label="Open resort map" onClick={() => go('map')}>
        <img
          src={night ? '/guide/map-night.webp' : '/guide/map-day.webp'}
          width="900"
          height="452"
          alt=""
          fetchPriority="high"
        />
        <span className="preview-marker reception-marker" aria-hidden>
          <landmarkIcons.reception size={16} />
        </span>
        <span className="preview-marker pool-marker" aria-hidden>
          <landmarkIcons.pool size={16} />
        </span>
        <span className="preview-action glass-chip">
          <MapIcon size={19} />
          Resort map
          <Expand size={16} />
        </span>
      </button>
      <div className="quick-links">
        <button onClick={() => go('directory')}>
          <span className="glass-chip">
            <UsersThree size={24} />
          </span>
          Guest directory
        </button>
        <button onClick={() => go('buggy')}>
          <span className="glass-chip">
            <Buggy size={24} />
          </span>
          Request a buggy
        </button>
        <button onClick={() => go('help')}>
          <span className="glass-chip">
            <ServiceBell size={24} />
          </span>
          Get help
        </button>
      </div>
    </div>
  )
}
