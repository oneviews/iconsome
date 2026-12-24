import type { ViewBox } from './workspace.ts'

export interface ViewSize {
  width: number
  height: number
}

/**
 * Canvas viewport state. Kept independent from document state / undo history so view changes
 * (zoom, pan, grid) never pollute editing history.
 */
export interface ViewState {
  zoom: number
  /** Screen-pixel offset of the viewBox origin. */
  panX: number
  panY: number
  showGrid: boolean
  /** True while the view tracks automatic fit-to-viewport sizing. */
  fitted: boolean
}

export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 128
export const DEFAULT_VIEW_PADDING = 24
export const DEFAULT_GRID_SIZE = 1
export const DEFAULT_MAJOR_GRID_FACTOR = 8

export function createViewState(showGrid: boolean = true): ViewState {
  return {
    zoom: 1,
    panX: 0,
    panY: 0,
    showGrid,
    fitted: true,
  }
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom))
    return 1
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

export function fitView(viewBox: ViewBox, viewport: ViewSize, padding: number = DEFAULT_VIEW_PADDING, showGrid: boolean = true): ViewState {
  const availableWidth = Math.max(1, viewport.width - padding * 2)
  const availableHeight = Math.max(1, viewport.height - padding * 2)
  const zoom = clampZoom(Math.min(availableWidth / viewBox.width, availableHeight / viewBox.height))
  return {
    zoom,
    panX: (viewport.width - viewBox.width * zoom) / 2,
    panY: (viewport.height - viewBox.height * zoom) / 2,
    showGrid,
    fitted: true,
  }
}

/** Zooms by `factor` keeping the world point under `(anchorX, anchorY)` fixed on screen. */
export function zoomViewAt(view: ViewState, factor: number, anchorX: number, anchorY: number): ViewState {
  const zoom = clampZoom(view.zoom * factor)
  if (zoom === view.zoom)
    return { ...view, fitted: false }
  const ratio = zoom / view.zoom
  return {
    ...view,
    zoom,
    panX: anchorX - (anchorX - view.panX) * ratio,
    panY: anchorY - (anchorY - view.panY) * ratio,
    fitted: false,
  }
}

export function panView(view: ViewState, deltaX: number, deltaY: number): ViewState {
  return {
    ...view,
    panX: view.panX + deltaX,
    panY: view.panY + deltaY,
    fitted: false,
  }
}

export function toggleGridView(view: ViewState): ViewState {
  return { ...view, showGrid: !view.showGrid }
}

export function resizeView(
  view: ViewState,
  oldSize: ViewSize,
  newSize: ViewSize,
  viewBox: ViewBox,
  padding: number = DEFAULT_VIEW_PADDING,
): ViewState {
  if (view.fitted)
    return fitView(viewBox, newSize, padding, view.showGrid)
  return {
    ...view,
    panX: view.panX + (newSize.width - oldSize.width) / 2,
    panY: view.panY + (newSize.height - oldSize.height) / 2,
  }
}

/** SVG transform mapping viewBox user coordinates into viewport screen pixels. */
export function viewBoxTransform(view: ViewState, viewBox: ViewBox): string {
  return `translate(${formatNumber(view.panX)} ${formatNumber(view.panY)}) scale(${formatNumber(view.zoom)}) translate(${formatNumber(-viewBox.minX)} ${formatNumber(-viewBox.minY)})`
}

function formatNumber(value: number): string {
  return String(Number(value.toFixed(4)))
}
