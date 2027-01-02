export interface ComposeView {
  zoom: number
  /** ViewBox origin in canvas coordinates. */
  offsetX: number
  offsetY: number
}

export interface CanvasRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PointLike {
  x: number
  y: number
}

export const MIN_COMPOSE_ZOOM = 0.5
export const MAX_COMPOSE_ZOOM = 8
export const COMPOSE_GRID_SIZE = 4
export const COMPOSE_VIEW_PADDING = 24
export const COMPOSE_CANVAS_GRID_SIZE = 1
export const COMPOSE_CANVAS_MAJOR_GRID_FACTOR = 8
const MIN_FIT_SCALE = 0.1
const MAX_FIT_SCALE = 128

export interface ComposeCanvasTransform {
  /** Pixels per document unit at 100% zoom (fit to stage with padding). */
  fitScale: number
  /** Effective pixels per document unit for the current zoom. */
  scale: number
  translateX: number
  translateY: number
}

/**
 * Maps the compose view to a draw-style world transform rendered in a full-stage SVG.
 * Mirrors draw's `fitView` (24px padding, centered) combined with compose's relative zoom/pan state.
 */
export function computeComposeCanvasTransform(
  view: ComposeView,
  documentWidth: number,
  documentHeight: number,
  stageWidth: number,
  stageHeight: number,
): ComposeCanvasTransform {
  const safeWidth = Number.isFinite(documentWidth) && documentWidth > 0
    ? documentWidth
    : 1
  const safeHeight = Number.isFinite(documentHeight) && documentHeight > 0
    ? documentHeight
    : 1
  const width = Math.max(1, Number.isFinite(stageWidth)
    ? stageWidth
    : 1)
  const height = Math.max(1, Number.isFinite(stageHeight)
    ? stageHeight
    : 1)
  const availableWidth = Math.max(1, width - COMPOSE_VIEW_PADDING * 2)
  const availableHeight = Math.max(1, height - COMPOSE_VIEW_PADDING * 2)
  const fitScale = clamp(Math.min(availableWidth / safeWidth, availableHeight / safeHeight), MIN_FIT_SCALE, MAX_FIT_SCALE)
  const clamped = clampComposeView(view, safeWidth, safeHeight)
  const rect = visibleRect(clamped, safeWidth, safeHeight)
  const scale = fitScale * clamped.zoom
  const fittedLeft = (width - safeWidth * fitScale) / 2
  const fittedTop = (height - safeHeight * fitScale) / 2
  return {
    fitScale,
    scale,
    translateX: normalizeZero(fittedLeft - rect.x * scale),
    translateY: normalizeZero(fittedTop - rect.y * scale),
  }
}

export function createComposeView(): ComposeView {
  return {
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
  }
}

/** Clamps zoom to [MIN_COMPOSE_ZOOM, MAX_COMPOSE_ZOOM] and keeps the view inside the canvas. */
export function clampComposeView(view: ComposeView, canvasWidth: number, canvasHeight: number): ComposeView {
  const zoom = clamp(view.zoom, MIN_COMPOSE_ZOOM, MAX_COMPOSE_ZOOM)
  const visibleWidth = canvasWidth / zoom
  const visibleHeight = canvasHeight / zoom
  let offsetX: number
  let offsetY: number
  if (zoom <= 1) {
    offsetX = (canvasWidth - visibleWidth) / 2
    offsetY = (canvasHeight - visibleHeight) / 2
  }
  else {
    offsetX = clamp(view.offsetX, 0, canvasWidth - visibleWidth)
    offsetY = clamp(view.offsetY, 0, canvasHeight - visibleHeight)
  }
  return {
    zoom,
    offsetX: normalizeZero(offsetX),
    offsetY: normalizeZero(offsetY),
  }
}

/** The visible region in canvas coordinates. */
export function visibleRect(view: ComposeView, canvasWidth: number, canvasHeight: number): CanvasRect {
  const clamped = clampComposeView(view, canvasWidth, canvasHeight)
  return {
    x: clamped.offsetX,
    y: clamped.offsetY,
    width: canvasWidth / clamped.zoom,
    height: canvasHeight / clamped.zoom,
  }
}

/** Zooms around a canvas-space anchor point, keeping that point stationary on screen. */
export function zoomComposeViewAt(
  view: ComposeView,
  canvasWidth: number,
  canvasHeight: number,
  point: PointLike,
  factor: number,
): ComposeView {
  const current = clampComposeView(view, canvasWidth, canvasHeight)
  const nextZoom = clamp(current.zoom * factor, MIN_COMPOSE_ZOOM, MAX_COMPOSE_ZOOM)
  if (nextZoom === current.zoom)
    return current
  const rect = visibleRect(current, canvasWidth, canvasHeight)
  const fractionX = rect.width === 0
    ? 0
    : (point.x - rect.x) / rect.width
  const fractionY = rect.height === 0
    ? 0
    : (point.y - rect.y) / rect.height
  const width = canvasWidth / nextZoom
  const height = canvasHeight / nextZoom
  return clampComposeView({
    zoom: nextZoom,
    offsetX: point.x - fractionX * width,
    offsetY: point.y - fractionY * height,
  }, canvasWidth, canvasHeight)
}

/** Pans the view by a canvas-space delta (positive dx/dy drags content right/down). */
export function panComposeViewBy(
  view: ComposeView,
  canvasWidth: number,
  canvasHeight: number,
  dx: number,
  dy: number,
): ComposeView {
  const current = clampComposeView(view, canvasWidth, canvasHeight)
  return clampComposeView({
    zoom: current.zoom,
    offsetX: current.offsetX - dx,
    offsetY: current.offsetY - dy,
  }, canvasWidth, canvasHeight)
}

/** Snaps a coordinate to the nearest grid multiple. */
export function snapToGrid(value: number, gridSize = COMPOSE_GRID_SIZE): number {
  if (!Number.isFinite(value) || !Number.isFinite(gridSize) || gridSize <= 0)
    return value
  const sign = value < 0
    ? -1
    : 1
  const snapped = sign * Math.round(Math.abs(value) / gridSize) * gridSize
  return normalizeZero(Math.round(snapped * 1e6) / 1e6)
}

export function snapPointToGrid(point: PointLike, gridSize = COMPOSE_GRID_SIZE): PointLike {
  return {
    x: snapToGrid(point.x, gridSize),
    y: snapToGrid(point.y, gridSize),
  }
}

export function formatZoomPercent(zoom: number): string {
  return `${Math.round(zoom * 100)}%`
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

function normalizeZero(value: number): number {
  return Object.is(value, -0)
    ? 0
    : value
}
