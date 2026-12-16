import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { FlatMap, type MapProps, type MapControls } from './FlatMap'
import { imagery } from './geo'
import { places } from './places'
import { mapController } from './flight/controller'
export type { MapControls } from './FlatMap'

type Props = MapProps & { fallback: boolean; onFallback: () => void }

const WorldMap = forwardRef<MapControls, Props>(function WorldMap(props, ref) {
  const surface = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const controller = useRef<ReturnType<typeof mapController> | null>(null)
  const [webgl, setWebgl] = useState(false)
  const [ready, setReady] = useState('')
  const worldKey = (props.night ? 'night' : 'day') + (webgl ? '-compat' : '')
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
      if (!webgl && navigator.gpu && result.dataset.backend !== 'webgl') setWebgl(true)
      else props.onFallback()
    }
    // A fresh canvas is required to change GPU backends.
    timeout = window.setTimeout(broken, 18000)
    import('./flight/engine')
      .then(async ({ createWorld }) => {
        if (request.signal.aborted) return
        const model = await createWorld(result, props.night, request.signal, broken, map.current)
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
  }, [worldKey])
  return (
    <div
      className={'terrain model' + (ready === worldKey ? ' loaded' : ' preparing')}
      ref={surface}
      role="region"
      aria-label="3D resort map. Drag to move, pinch to zoom, twist to rotate or slide two fingers up and down to tilt."
    >
      <canvas
        key={worldKey}
        ref={canvas}
        className="world"
        data-fallback={webgl}
        aria-hidden="true"
      />
      {ready !== worldKey && (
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
        <use href="#ground-route" stroke="#151930ae" strokeWidth="11" />
        <use href="#ground-route" stroke="white" strokeWidth="8" />
        <use href="#ground-route" stroke="#0979f6" strokeWidth="5" />
        <use
          href="#ground-route"
          className="dashes"
          stroke="white"
          strokeWidth="2.5"
          strokeDasharray="1 13"
        />
        <circle r="6" fill="#0c284c" stroke="white" strokeWidth="3" />
        <circle r="6" fill="#007aff" stroke="white" strokeWidth="3" />
      </svg>
      {places.map((p) => (
        <button
          key={p.id}
          aria-label={p.name}
          className={'pin' + (props.active === p ? ' focus-pin' : '')}
          onClick={() => props.select(p)}
        >
          <span className="medal" style={{ '--tint': p.color } as React.CSSProperties}>
            <p.symbol size={20} weight="fill" />
          </span>
          <span className="pin-label">{p.name}</span>
        </button>
      ))}
      {props.fix && (
        <button className="you" onClick={props.onGPS} aria-label="Your live location">
          <i />
        </button>
      )}
    </div>
  )
})

export const ResortMap = forwardRef<MapControls, Props>(function ResortMap(props, ref) {
  // Keep the map usable on phones that cannot create either GPU context.
  if (props.fallback || props.aerial) return <FlatMap {...props} ref={ref} />
  return (
    <>
      <WorldMap {...props} ref={ref} />
      {props.requestSatellite && (
        <img
          hidden
          src={imagery}
          referrerPolicy="no-referrer"
          onLoad={props.onReady}
          onError={props.onError}
          alt=""
        />
      )}
    </>
  )
})
