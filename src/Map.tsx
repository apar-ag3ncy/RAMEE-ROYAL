import { MapLabel } from './Wayfinding'
import { LocationMarker } from './LocationMarker'
import {
  forwardRef,
  lazy,
  Suspense,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { MapProps, MapControls } from './FlatMap'
import { startWorld } from './flight/start'
import { renderInWorker, supportsRenderWorker } from './flight/thread'
import { mapButtonName, places } from './places'
import { mapController } from './flight/controller'
export type { MapControls } from './FlatMap'

const FlatMap = lazy(() => import('./FlatMap').then(({ FlatMap }) => ({ default: FlatMap })))

type Props = MapProps & { fallback: boolean; onFallback: () => void }

const WorldMap = forwardRef<MapControls, Props>(function WorldMap(props, ref) {
  const surface = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const controller = useRef<ReturnType<typeof mapController> | null>(null)
  const [webgl, setWebgl] = useState(false)
  const [worker, setWorker] = useState(supportsRenderWorker)
  const [started, setStarted] = useState(!props.paused)
  const [ready, setReady] = useState('')
  const [slow, setSlow] = useState(false)
  const worldKey = (props.night ? 'night' : 'day') + (worker ? '-worker' : webgl ? '-compat' : '')
  const loading = started && ready !== worldKey
  // Bound the total wait across worker and graphics retries. Keep search
  // usable and offer the illustrated view on a stalled connection.
  const fallback = useRef(props.onFallback)
  fallback.current = props.onFallback
  useEffect(() => {
    if (!loading) {
      setSlow(false)
      return
    }
    const prompt = window.setTimeout(() => setSlow(true), 4500)
    const limit = window.setTimeout(() => fallback.current(), 15000)
    return () => {
      clearTimeout(prompt)
      clearTimeout(limit)
    }
  }, [loading])
  // Direct links to a full-screen sheet do not need the map until it is visible.
  useEffect(() => {
    if (!props.paused) setStarted(true)
  }, [props.paused])
  useLayoutEffect(() => {
    const map = mapController(surface.current!, props)
    controller.current = map
    return () => {
      map.dispose()
      controller.current = null
    }
  }, [])
  useLayoutEffect(() => {
    controller.current?.sync(props)
  }, [props])
  useImperativeHandle(ref, () => controller.current!.controls, [])
  useEffect(() => {
    if (!started) return
    const result = canvas.current!,
      map = controller.current!
    const request = new AbortController()
    let failed = false
    const broken = () => {
      if (failed || request.signal.aborted) return
      failed = true
      setReady('')
      if (worker) setWorker(false)
      else if (!webgl && navigator.gpu && result.dataset.backend !== 'webgl') setWebgl(true)
      else props.onFallback()
    }
    // A fresh canvas is required to change GPU backends.
    const start = worker ? renderInWorker : startWorld
    start(result, props.night, request.signal, broken, map.current)
      .then((model) => {
        if (!model || request.signal.aborted || failed) return
        result.dataset.renderer = model.backend
        map.setModel(model)
        setReady(worldKey)
      })
      .catch(broken)
    return () => {
      request.abort()
      map.setModel()
    }
  }, [worldKey, started])
  return (
    <div
      className={'terrain model' + (ready === worldKey ? ' loaded' : ' preparing')}
      style={started ? undefined : { backgroundImage: 'none' }}
      ref={surface}
      role="region"
      aria-label="3D resort map. Drag to move, pinch to zoom, twist to rotate or slide two fingers up and down to tilt."
    >
      <canvas
        key={worldKey}
        ref={canvas}
        className="world"
        data-thread={worker ? 'worker' : 'main'}
        data-fallback={webgl}
        aria-hidden="true"
      />
      {loading && (
        <div className="map-loading glass" role="status">
          <i className="spinner" />
          Loading 3D map
          {slow && (
            <button type="button" onClick={props.onFallback}>
              Use 2D map
            </button>
          )}
        </div>
      )}
      <svg className="ground" width="100%" height="100%" aria-hidden>
        <path className="uncertainty" />
      </svg>
      <svg
        className="path"
        width="100%"
        height="100%"
        aria-hidden
        style={{ display: props.track ? '' : 'none' }}
      >
        <defs>
          <path id="ground-route" />
        </defs>
        <use href="#ground-route" stroke="#153258e0" strokeWidth="8" />
        <use href="#ground-route" stroke="#fff" strokeWidth="4" />
        <circle r="6" fill="#153258" stroke="#fff" strokeWidth="3" />
        <circle r="6" fill="#fff" stroke="#153258" strokeWidth="2" />
      </svg>
      {places.map((p) => (
        <button
          key={p.id}
          aria-label={mapButtonName(p)}
          className={'pin' + (props.active === p ? ' focus-pin' : '')}
          onClick={() => props.select(p)}
        >
          <MapLabel place={p} />
        </button>
      ))}
      {props.fix && <LocationMarker fix={props.fix} onGPS={props.onGPS} />}
    </div>
  )
})

export const ResortMap = forwardRef<MapControls, Props>(function ResortMap(props, ref) {
  // Keep the map usable on phones that cannot create either GPU context.
  if (props.fallback)
    return (
      <Suspense fallback={<div className="terrain model" />}>
        <FlatMap {...props} ref={ref} />
      </Suspense>
    )
  return <WorldMap {...props} ref={ref} />
})
