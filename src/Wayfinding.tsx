import type { Place } from './places'

// A single family of engraved line symbols for the main landmarks.
const drawings: Record<string, string> = {
  reception: 'M2 20h20M3 16h18M4 16a8 8 0 0 1 16 0M12 8V4M10 4h4',
  pool: 'M3 14q2.25-2 4.5 0t4.5 0 4.5 0 4.5 0M3 19q2.25-2 4.5 0t4.5 0 4.5 0 4.5 0M6 13V5a2 2 0 0 1 4 0M14 13V5a2 2 0 0 1 4 0M6 9h8',
  lawn: 'M12 21V10M7 21h10M9 17C0 15 8 3 12 2c4 1 12 13 3 15',
  imperial: 'M2 21h20M4 18v-7h16v7M6 11c0-5 5-5 6-9 1 4 6 4 6 9M9 18v-2a3 3 0 0 1 6 0v2M2 11h20',
  cottages: 'M2 11l10-8 10 8M5 10v10h14V10M10 20v-7h4v7',
  rooms: 'M3 20V6h18v14M3 17h18M3 12h18M7 12V9h10v3M12 9v3',
  spa: 'M12 20C5 20 2 16 2 9c5 1 9 4 10 11Zm0 0c7 0 10-4 10-11-5 1-9 4-10 11ZM8 9q1-4 4-7 3 3 4 7',
  garden: 'M4 20h16M12 20V9m0 1C8 10 6 8 5 3c5 0 7 2 7 7Zm0 5c4 0 7-3 7-7-4 0-7 2-7 7Z',
  gate: 'M3 21h18M5 21V6h14v15M9 21v-7a3 3 0 0 1 6 0v7M3 6h18M6 3h12',
}
export function VenueIcon({ place, size }: { place: Place; size: number }) {
  const path = drawings[place.id]
  if (!path) return <place.symbol aria-hidden weight="regular" size={size} />
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  )
}
export function MapLabel({ place, shift = 0 }: { place: Place; shift?: number }) {
  return (
    <span className="pin-label" style={{ transform: 'translateX(' + shift + 'px)' }}>
      <VenueIcon place={place} size={16} />
      {place.name}
    </span>
  )
}
export function WindRose() {
  return (
    <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden>
      <circle
        cx="24"
        cy="24"
        r="20"
        fill="none"
        stroke="currentColor"
        opacity=".56"
        strokeWidth="2"
        strokeDasharray=".8 4.436"
      />
      <path
        d="M21.8 12V6.5l4.4 5.5V6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M24 15 29 27 24 24.5 19 27Z" fill="currentColor" />
      <path d="M24 37 28 29 24 27 20 29Z" fill="currentColor" opacity=".5" />
    </svg>
  )
}
export function Locator() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
      <path
        d="M21 3 14 21l-2.6-8.4L3 10Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  )
}
