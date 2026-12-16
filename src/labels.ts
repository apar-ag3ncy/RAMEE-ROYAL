// Labels float 16px above the point on the terrain. Try a small horizontal
// adjustment before dropping a lower-priority place, keeping the leader
// attached and clear of other labels as the camera rotates.
export type VisibleLabel = { x: number; y: number; center: number; r: number }
export function labelCenter(
  x: number,
  y: number,
  r: number,
  width: number,
  shown: VisibleLabel[],
  user?: { x: number; y: number },
) {
  const left = r + 8,
    right = width - left
  const clamp = (cx: number) => Math.max(left, Math.min(right, cx))
  if (user && Math.hypot(x - user.x, y - user.y) < 45) return null
  const fits = (cx: number) => {
    if (user && Math.abs(cx - user.x) < r + 24 && Math.abs(y - 30 - user.y) < 40) return false
    for (const t of shown) {
      const dy = y - t.y
      if (Math.abs(dy) > 56) continue
      if (Math.abs(dy) < 34 && Math.abs(cx - t.center) < t.r + r + 7) return false
      if (dy >= 0 && Math.abs(cx - t.x) < r + 10) return false
      if (dy <= 0 && Math.abs(x - t.center) < t.r + 10) return false
      if (Math.hypot(t.x - x, dy) < 44) return false
    }
    return true
  }
  const start = clamp(x)
  if (fits(start)) return start
  const d = r * 0.52
  if (fits(clamp(x + d))) return clamp(x + d)
  if (fits(clamp(x - d))) return clamp(x - d)
  return null
}
