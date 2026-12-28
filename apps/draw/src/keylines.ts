import type { ViewBox } from './workspace.ts'

export interface KeylineRect {
  x: number
  y: number
  width: number
  height: number
}

export interface KeylineCircle {
  cx: number
  cy: number
  r: number
}

export interface KeylineCenterLines {
  vertical: {
    x: number
    y1: number
    y2: number
  }
  horizontal: {
    y: number
    x1: number
    x2: number
  }
}

export interface MaterialKeylines {
  /** Scale factor of one 24-grid unit (`min(width, height) / 24`). */
  base: number
  originX: number
  originY: number
  /** Scaled 24×24 keyline frame centered in the viewBox. */
  frame: KeylineRect
  /** 20×20 live area inset by 2 units (trim padding). */
  liveArea: KeylineRect
  /** 18×18 square keyline. */
  square: KeylineRect
  /** Circle keyline (diameter 20). */
  circle: KeylineCircle
  /** 16×20 vertical rectangle keyline. */
  verticalRect: KeylineRect
  /** 20×16 horizontal rectangle keyline. */
  horizontalRect: KeylineRect
  /** Center cross spanning the scaled 24×24 frame. */
  centerLines: KeylineCenterLines
}

export const MATERIAL_KEYLINE_GRID = 24
export const MATERIAL_KEYLINE_TRIM = 2

function round(value: number): number {
  const rounded = Math.round(value * 1e4) / 1e4
  return Object.is(rounded, -0)
    ? 0
    : rounded
}

/** Computes Google Material icon-design keylines for a viewBox; returns null for invalid dimensions. */
export function computeMaterialKeylines(viewBox: ViewBox): MaterialKeylines | null {
  const { minX, minY, width, height } = viewBox
  if (
    !Number.isFinite(minX)
    || !Number.isFinite(minY)
    || !Number.isFinite(width)
    || !Number.isFinite(height)
    || width <= 0
    || height <= 0
  ) {
    return null
  }

  const base = Math.min(width, height) / MATERIAL_KEYLINE_GRID
  if (!Number.isFinite(base) || base <= 0)
    return null

  const originX = minX + (width - base * MATERIAL_KEYLINE_GRID) / 2
  const originY = minY + (height - base * MATERIAL_KEYLINE_GRID) / 2
  if (!Number.isFinite(originX) || !Number.isFinite(originY))
    return null

  const toX = (value: number) => round(originX + value * base)
  const toY = (value: number) => round(originY + value * base)
  const rect = (x: number, y: number, w: number, h: number): KeylineRect => ({
    x: toX(x),
    y: toY(y),
    width: round(w * base),
    height: round(h * base),
  })

  const frame = rect(0, 0, MATERIAL_KEYLINE_GRID, MATERIAL_KEYLINE_GRID)
  const trim = MATERIAL_KEYLINE_TRIM
  const liveSize = MATERIAL_KEYLINE_GRID - trim * 2
  const verticalX = toX(MATERIAL_KEYLINE_GRID / 2)
  const horizontalY = toY(MATERIAL_KEYLINE_GRID / 2)

  return {
    base: round(base),
    originX: round(originX),
    originY: round(originY),
    frame,
    liveArea: rect(trim, trim, liveSize, liveSize),
    square: rect(3, 3, 18, 18),
    circle: {
      cx: verticalX,
      cy: horizontalY,
      r: round(10 * base),
    },
    verticalRect: rect(4, 2, 16, 20),
    horizontalRect: rect(2, 4, 20, 16),
    centerLines: {
      vertical: {
        x: verticalX,
        y1: frame.y,
        y2: round(frame.y + frame.height),
      },
      horizontal: {
        y: horizontalY,
        x1: frame.x,
        x2: round(frame.x + frame.width),
      },
    },
  }
}
