import { useEffect, useState } from 'react'
import {
  Bag,
  CalendarDays,
  Download,
  Complete,
  House,
  MapIcon,
  RoomKey,
  UsersThree,
  Compass,
} from './icons'
import { buggy as Buggy } from './MapIcons'
import { isMapSaved, saveMap } from './offline'
import type { Page } from './guide'

const tabs = [
  ['home', 'Home', House],
  ['events', 'Events', CalendarDays],
  ['map', 'Explore', Compass],
  ['mart', 'MJ Mart', Bag],
  ['stay', 'My Stay', RoomKey],
] as const

type Navigation = { page: Page; go: (next: Page) => void }
// A second tap returns the current list to its start, preserving any filters,
// forms and basket. The map continues to handle its own navigation.
function returnToTop() {
  const firstDay = document.querySelector<HTMLButtonElement>('.planner .date-options button')
  if (firstDay) {
    firstDay.click()
    return
  }
  const pane = document.querySelector(
    '.guide-page, .planner .sheet-content, .shop-list, .rs-scroll, .rs-login',
  )
  pane?.scrollTo({
    top: 0,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}

export function Dock({ page, go, unread }: Navigation & { unread?: boolean }) {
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
        <button
          key={id}
          aria-description={id === 'events' && unread ? 'New guest update' : undefined}
          onClick={() => {
            // The itinerary switches sections in place and updates the hash.
            const current = id === 'events' ? location.hash === '#events' : page === id
            if (current && id !== 'map') returnToTop()
            else go(id)
          }}
          aria-current={id === selected ? 'page' : undefined}
        >
          <Icon aria-hidden size={24} />
          {title}
          {id === 'events' && unread && <i className="dock-alert" aria-hidden />}
        </button>
      ))}
      <span
        className="dock-highlight"
        aria-hidden
        style={{ transform: `translateX(${index * 100}%)` }}
      />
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
        <Buggy size={24} />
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
          <Complete size={19} aria-hidden />
        ) : (
          <Download size={21} />
        )}
      </button>
    </aside>
  )
}
