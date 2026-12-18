import { useEffect, useState } from 'react'
import {
  Bag,
  CalendarDays,
  Car,
  Download,
  House,
  MapIcon,
  Profile,
  UsersThree,
  Compass,
} from './icons'
import { isMapSaved, saveMap } from './offline'
import type { Page } from './guide'

const tabs = [
  ['home', 'Home', House],
  ['events', 'Events', CalendarDays],
  ['map', 'Explore', Compass],
  ['mart', 'MJ Mart', Bag],
  ['stay', 'My Stay', Profile],
] as const

type Navigation = { page: Page; go: (next: Page) => void }
export function Dock({ page, go }: Navigation) {
  const selected =
    page === 'invite'
      ? 'home'
      : page === 'meals'
        ? 'events'
        : page === 'directory'
          ? 'map'
          : ['help', 'buggy', 'medical', 'room'].includes(page)
            ? 'stay'
            : page
  const index = tabs.findIndex(([id]) => id === selected)
  return (
    <nav className="wedding-dock" aria-label="Wedding guide">
      {tabs.map(([id, title, Icon]) => (
        <button key={id} onClick={() => go(id)} aria-current={id === selected ? 'page' : undefined}>
          <Icon aria-hidden size={24} />
          {title}
        </button>
      ))}
      {/* Counter-slide the white ink inside the lens so text stays legible in transit. */}
      <span
        className="dock-highlight"
        aria-hidden
        style={{ transform: `translateX(${index * 100}%)` }}
      >
        <span
          className="dock-ink"
          style={{ transform: `translateX(${(-index * 100) / tabs.length}%)` }}
        >
          {tabs.map(([id, title, Icon]) => (
            <span key={id}>
              <Icon size={24} />
              {title}
            </span>
          ))}
        </span>
      </span>
    </nav>
  )
}
export function ExploreTabs({ page, go }: Navigation) {
  return (
    <nav className="explore-tabs" aria-label="Explore">
      <button aria-pressed={page === 'map'} onClick={() => go('map')}>
        <MapIcon size={17} />
        Property map
      </button>
      <button aria-pressed={page === 'directory'} onClick={() => go('directory')}>
        <UsersThree size={18} />
        Directory
      </button>
    </nav>
  )
}

export function MapTools({
  go,
  notify,
}: {
  go: Navigation['go']
  notify: (message: string) => void
}) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  useEffect(() => {
    void isMapSaved().then((exists) => {
      if (exists) setState('saved')
    })
  }, [])
  async function download() {
    if (state === 'saved') {
      notify('This map is available offline on this phone.')
      return
    }
    setState('saving')
    try {
      await saveMap()
      setState('saved')
      notify('Map saved for offline use.')
    } catch (error) {
      setState('idle')
      notify(error instanceof Error ? error.message : 'Check your connection and try again.')
    }
  }
  return (
    <aside className="map-tools">
      <button className="round glass" aria-label="Request a buggy" onClick={() => go('buggy')}>
        <Car size={22} />
      </button>
      <button
        className="round glass"
        aria-label={state === 'saved' ? 'Map saved offline' : 'Save map offline'}
        onClick={download}
        disabled={state === 'saving'}
      >
        {state === 'saving' ? (
          <i className="spinner" />
        ) : state === 'saved' ? (
          <span aria-hidden>✓</span>
        ) : (
          <Download size={21} />
        )}
      </button>
    </aside>
  )
}
