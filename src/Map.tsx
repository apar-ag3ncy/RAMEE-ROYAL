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
  const worldKey = (props.night ? 'night' : 'day') + (worker ? '-worker' : webgl ? '-compat' : '')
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
    let failed = false,
      timeout = 0
    const broken = () => {
      if (failed || request.signal.aborted) return
      failed = true
      clearTimeout(timeout)
      setReady('')
      if (worker) setWorker(false)
      else if (!webgl && navigator.gpu && result.dataset.backend !== 'webgl') setWebgl(true)
      else props.onFallback()
    }
    // A fresh canvas is required to change GPU backends.
    timeout = window.setTimeout(broken, 18000)
    const start = worker ? renderInWorker : startWorld
    start(result, props.night, request.signal, broken, map.current)
      .then((model) => {
        if (!model || request.signal.aborted || failed) return
        clearTimeout(timeout)
        result.dataset.renderer = model.backend
        map.setModel(model)
        setReady(worldKey)
      })
      .catch(broken)
    return () => {
      clearTimeout(timeout)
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
      {started && ready !== worldKey && (
        <div className="map-loading glass" role="status">
          <i className="spinner" />
          Loading 3D map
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
        <use href="#ground-route" stroke="#142425b8" strokeWidth="8" />
        <use href="#ground-route" stroke="#ffe1a0" strokeWidth="4" />
        <circle r="6" fill="#192529" stroke="#ffebc1" strokeWidth="3" />
        <circle r="6" fill="#ffebc1" stroke="#192529" strokeWidth="2" />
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
