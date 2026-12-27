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

/** Snaps world coordinates to the 1-unit grid when enabled, otherwise rounds to 0.01. */
export function snapWorldPointToGrid(point: Point, gridEnabled: boolean): Point {
  if (gridEnabled) {
    return {
      x: Math.round(point.x),
      y: Math.round(point.y),
    }
  }
  return {
    x: roundCoordinate(point.x),
    y: roundCoordinate(point.y),
  }
}

function roundCoordinate(value: number): number {
  const rounded = Math.round(value * 100) / 100
  return Object.is(rounded, -0)
    ? 0
    : rounded
}
