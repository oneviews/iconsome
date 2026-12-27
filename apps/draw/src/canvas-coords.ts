import type { Point } from '@iconsome/svg'
import type { ViewState } from './view.ts'
import type { ViewBox } from './workspace.ts'

export interface ClientPointInput {
  clientX: number
  clientY: number
  rectLeft: number
  rectTop: number
  view: Pick<ViewState, 'panX' | 'panY' | 'zoom'>
  viewBox: Pick<ViewBox, 'minX' | 'minY'>
}

/** Converts viewport client coordinates into document world coordinates. */
export function clientPointToWorld(input: ClientPointInput): Point {
  return {
    x: (input.clientX - input.rectLeft - input.view.panX) / input.view.zoom + input.viewBox.minX,
    y: (input.clientY - input.rectTop - input.view.panY) / input.view.zoom + input.viewBox.minY,
  }
}

export function roundCoordinate(value: number, precision = 4): number {
  const factor = 10 ** precision
  const rounded = Math.round(value * factor) / factor
  return Object.is(rounded, -0)
    ? 0
    : rounded
}

/** Quantizes an absolute coordinate or delta to the nearest multiple of `step`. */
export function quantizeToStep(value: number, step: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0)
    return roundCoordinate(value)
  return roundCoordinate(Math.round(value / step) * step)
}

/** Quantizes a movement delta to the nearest multiple of `step` (4-decimal precision). */
export function quantizeDeltaToStep(delta: number, step: number): number {
  return quantizeToStep(delta, step)
}

export function quantizePointToStep(point: Point, step: number): Point {
  return {
    x: quantizeToStep(point.x, step),
    y: quantizeToStep(point.y, step),
  }
}

export function roundPointToPrecision(point: Point, precision = 4): Point {
  return {
    x: roundCoordinate(point.x, precision),
    y: roundCoordinate(point.y, precision),
  }
}

/** Keyboard nudge distance: 1x moveStep, or 10x with Shift. */
export function nudgeStep(step: number, large = false): number {
  if (!Number.isFinite(step) || step <= 0)
    return 0
  return roundCoordinate((large
    ? 10
    : 1) * step)
}
