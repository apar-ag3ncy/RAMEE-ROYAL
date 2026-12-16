import { useState, useCallback, useEffect, useRef } from 'react'
import { grid, inside, type Point } from './geo'

export interface Fix {
  point: Point
  accuracy: number
  at: number
}
type GPSState =
  | {
      status: 'idle' | 'waiting' | 'outside' | 'weak' | 'denied' | 'unavailable' | 'insecure'
      fix?: undefined
    }
  | { status: 'live'; fix: Fix }
export const gpsText = {
  idle: 'Use this phone’s GPS to see your position on the resort map. Your location stays on this device.',
  waiting: 'Looking for a GPS signal…',
  live: 'Your position updates on this phone only.',
  outside: 'You’re outside the resort. Live location is available on the grounds.',
  weak: 'GPS accuracy is low. Try again outdoors with precise location enabled.',
  denied: 'Location is off. Allow precise location in your browser settings and try again.',
  unavailable: 'No GPS fix. Check location services and try again outdoors.',
  insecure: 'Location needs a secure HTTPS connection. You can still explore the resort.',
}
export function useGPS() {
  const [gps, setGPS] = useState<GPSState>({ status: 'idle' })
  const watch = useRef<number | null>(null)
  const timeout = useRef(0)
  const clear = useCallback(() => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    watch.current = null
    window.clearTimeout(timeout.current)
  }, [])
  const stop = useCallback(() => {
    clear()
    setGPS({ status: 'idle' })
  }, [clear])
  const start = useCallback(() => {
    clear()
    if (!window.isSecureContext) return setGPS({ status: 'insecure' })
    if (!navigator.geolocation) return setGPS({ status: 'unavailable' })
    setGPS({ status: 'waiting' })
    const fail = (status: 'weak' | 'unavailable' | 'outside' | 'denied') => {
      clear()
      setGPS({ status })
    }
    let weak = false
    let fresh = false
    timeout.current = window.setTimeout(() => fail(weak ? 'weak' : 'unavailable'), 20000)
    const id = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        if (watch.current !== id) return
        const point = grid(coords.latitude, coords.longitude)
        if (coords.accuracy > 60 || Date.now() - timestamp > 45000) {
          weak = true
          return
        }
        if (!inside(point)) return fail('outside')
        fresh = true
        window.clearTimeout(timeout.current)
        setGPS({
          status: 'live',
          fix: { point, accuracy: Math.ceil(coords.accuracy), at: timestamp },
        })
        // Request a fresh reading after stationary periods, never leave an old pin indefinitely.
        timeout.current = window.setTimeout(() => {
          if (watch.current === id) start()
        }, 45000)
      },
      (e) => {
        if (watch.current !== id) return
        if (e.code === 1) return fail('denied')
        // Phones can report POSITION_UNAVAILABLE during a change of provider.
        // Leave the watch alive while it recovers, and expire the last fix.
        if (fresh) {
          fresh = false
          clearTimeout(timeout.current)
          timeout.current = window.setTimeout(() => fail(weak ? 'weak' : 'unavailable'), 15000)
        }
      },
      { enableHighAccuracy: true, timeout: 18000, maximumAge: 5000 },
    )
    watch.current = id
  }, [clear])
  useEffect(() => {
    function refresh() {
      if (!document.hidden && watch.current !== null) start()
    }
    document.addEventListener('visibilitychange', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      clear()
    }
  }, [clear, start])
  return { gps, start, stop }
}
