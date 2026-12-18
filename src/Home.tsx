import { inUdaipur, type Page } from './guide'
import { MapIcon, Profile, ServiceBell, GuestBook, landmarkIcons, line } from './icons'
import { buggy as Buggy } from './MapIcons'
import { roomLabel, type GuestSnapshot } from './service/model'

type HomeProps = {
  guest?: GuestSnapshot
  staff: boolean
  go: (view: Page) => void
  night: boolean
  now: number
}

const Lock = line(
  'M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 14v3',
)

export function Home({ guest, staff, go, night, now }: HomeProps) {
  const date = inUdaipur(now).slice(0, 10)
  const name = guest?.guest.name
  const account = guest ? roomLabel(guest.guest.room) : undefined
  return (
    <div className="guide-page guide-home">
      <div className="home-masthead">
        <header className="guide-head">
          <div className="home-venue">
            Ramee Royal Resort &amp; Spa
            <span>Udaipur, Rajasthan</span>
          </div>
          {!staff && (
            <button onClick={() => go('stay')} aria-label={name || account || 'Guest sign in'}>
              <Profile size={18} aria-hidden />
              <span>{name ? name.split(' ')[0] : account || 'Sign in'}</span>
            </button>
          )}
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
        <span className="preview-action">
          <MapIcon size={19} />
          Resort map
        </span>
      </button>
      <div className="quick-links">
        <button onClick={() => go('directory')}>
          <GuestBook aria-hidden size={30} />
          Guest directory
        </button>
        <button onClick={() => go('buggy')}>
          <Buggy aria-hidden size={30} />
          Request a buggy
        </button>
        <button onClick={() => go('help')}>
          <ServiceBell aria-hidden size={30} />
          Get help
        </button>
      </div>
      <button className="home-admin" onClick={() => go('admin')}>
        <Lock size={16} aria-hidden />
        {staff ? 'Admin dashboard' : 'Admin sign in'}
      </button>
    </div>
  )
}
