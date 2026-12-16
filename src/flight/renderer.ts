import { WebGLRenderer, type Texture, type Color, type Material } from 'three'

export type SkyFactory = (panorama: Texture, haze: Color) => Material

// Keep the node renderer out of the map and off devices without a WebGPU adapter.
// Never switch context types on a canvas that has already acquired a GPU context.
export async function setupRenderer(
  canvas: HTMLCanvasElement,
  night: boolean,
  signal: AbortSignal,
) {
  const options = {
    canvas,
    powerPreference: 'high-performance' as const,
    antialias: true,
    alpha: false,
  }
  if (canvas.dataset.fallback !== 'true' && navigator.gpu && window.isSecureContext) {
    const adapter = await navigator.gpu
      .requestAdapter({ powerPreference: 'high-performance' })
      .catch(() => null)
    const software =
      adapter?.info?.isFallbackAdapter ||
      /swiftshader|llvmpipe/i.test(adapter?.info?.architecture ?? '')
    if (adapter && !software && !signal.aborted) {
      const { createGPU } = await import('./webgpu')
      signal.throwIfAborted()
      return createGPU(options, night, signal)
    }
  }
  signal.throwIfAborted()
  canvas.dataset.backend = 'webgl'
  return {
    renderer: new WebGLRenderer(options),
    backend: 'webgl' as const,
    gpuWater: undefined,
    gpuSky: undefined,
  }
}
