import type { LayerTransform } from '@iconsome/weave'

export interface PointLike {
  x: number
  y: number
}

/** Re-anchors a layer transform so its local bbox center maps to the given world center. */
export function createTransformHandleBase(
  localCenter: PointLike,
  worldCenter: PointLike,
  transform: LayerTransform,
): LayerTransform {
  return {
    ...transform,
    x: round6(worldCenter.x - localCenter.x),
    y: round6(worldCenter.y - localCenter.y),
    pivotX: round6(localCenter.x),
    pivotY: round6(localCenter.y),
  }
}

/** Uniformly scales a transform around its current handle base. */
export function scaleHandleTransform(base: LayerTransform, factor: number): LayerTransform {
  if (!Number.isFinite(factor) || factor <= 0)
    return { ...base }
  return {
    ...base,
    scaleX: round6(base.scaleX * factor),
    scaleY: round6(base.scaleY * factor),
  }
}

/** Rotates a transform around its current handle base. */
export function rotateHandleTransform(base: LayerTransform, deltaDegrees: number): LayerTransform {
  if (!Number.isFinite(deltaDegrees))
    return { ...base }
  return {
    ...base,
    rotation: round6(base.rotation + deltaDegrees),
  }
}

/** Ratio of pointer distances from the transform center (used by corner scale handles). */
export function computeScaleFactor(
  center: PointLike,
  startPoint: PointLike,
  currentPoint: PointLike,
): number {
  const startDistance = Math.hypot(startPoint.x - center.x, startPoint.y - center.y)
  if (startDistance < 1e-6)
    return 1
  const currentDistance = Math.hypot(currentPoint.x - center.x, currentPoint.y - center.y)
  const factor = currentDistance / startDistance
  return Number.isFinite(factor)
    ? Math.min(20, Math.max(0.05, factor))
    : 1
}

/** Rotation delta in degrees between two pointer positions around a center. */
export function computeRotationDelta(
  center: PointLike,
  startPoint: PointLike,
  currentPoint: PointLike,
  snapDegrees = 0,
): number {
  const startAngle = Math.atan2(startPoint.y - center.y, startPoint.x - center.x)
  const currentAngle = Math.atan2(currentPoint.y - center.y, currentPoint.x - center.x)
  let delta = (currentAngle - startAngle) * 180 / Math.PI
  while (delta > 180)
    delta -= 360
  while (delta <= -180)
    delta += 360
  if (Number.isFinite(snapDegrees) && snapDegrees > 0)
    delta = Math.round(delta / snapDegrees) * snapDegrees
  return round6(delta)
}

function round6(value: number): number {
  const rounded = Math.round(value * 1e6) / 1e6
  return Object.is(rounded, -0)
    ? 0
    : rounded
}
