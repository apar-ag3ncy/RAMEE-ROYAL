import type { startWorld } from './start'
import type { RenderRequest, RenderReply } from './world.worker'
import { isLocalWalk } from '../simulator/local'

export function supportsRenderWorker() {
  // WebKit can crash when the simulated position animates SVG strokes
  // while its worker is still drawing the grounds. Keep the guest path intact.
  if (import.meta.env.DEV && isLocalWalk() && navigator.vendor.startsWith('Apple')) return false
  return (
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function' &&
    typeof createImageBitmap === 'function'
  )
}

// Camera, labels and gestures stay in the document. The worker owns the
// canvas and all Three resources until the map closes or changes theme.
export function renderInWorker(
  canvas: HTMLCanvasElement,
  night: boolean,
  signal: AbortSignal,
  broken: () => void,
  current: Parameters<typeof startWorld>[4],
): ReturnType<typeof startWorld> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./world.worker.ts', import.meta.url), { type: 'module' })
    function dispose() {
      worker.terminate()
      resolve(undefined)
    }
    function failed() {
      dispose()
      if (!signal.aborted) broken()
    }
    signal.addEventListener('abort', dispose, { once: true })
    worker.onerror = (event) => {
      event.preventDefault()
      failed()
    }
    worker.onmessageerror = failed
    const frame = () => ({ ...current(), pixelRatio: devicePixelRatio })
    // Keep at most one frame in flight. If the GPU is behind, render the
    // latest camera when it catches up rather than replaying stale gestures.
    let busy = false
    let queued: [boolean, boolean] | undefined
    function draw(fast = false, constrained = false) {
      if (busy) {
        queued = [fast, constrained]
        return
      }
      busy = true
      worker.postMessage({
        type: 'draw',
        frame: frame(),
        fast,
        constrained,
      } satisfies RenderRequest)
    }
    worker.onmessage = ({ data }: MessageEvent<RenderReply>) => {
      if (data.type === 'failed') return failed()
      if (data.type === 'ready') return resolve({ backend: data.backend, draw })
      busy = false
      if (queued) {
        draw(...queued)
        queued = undefined
      }
    }
    const offscreen = canvas.transferControlToOffscreen()
    worker.postMessage(
      { type: 'start', canvas: offscreen, night, frame: frame() } satisfies RenderRequest,
      [offscreen],
    )
  })
}
