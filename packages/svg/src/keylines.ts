export interface MaterialKeylineViewBox {
  minX: number
  minY: number
  width: number
  height: number
}

export interface KeylineRect {
  x: number
  y: number
  width: number
  height: number
  /** Corner radius in viewBox units for rounded keyline rectangles. */
  cornerRadius?: number
}

export interface KeylineCircle {
  cx: number
  cy: number
  r: number
}

export interface KeylineLine {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface KeylineGrid {
  vertical: KeylineLine[]
  horizontal: KeylineLine[]
}

export interface MaterialKeylines {
  /** Scale factor of one 24-grid unit (`min(width, height) / 24`). */
  base: number
  originX: number
  originY: number
  /** Scaled 24×24 keyline frame centered in the viewBox. */
  frame: KeylineRect
  /** Two corner-to-corner diagonals crossing the frame center. */
  diagonals: KeylineLine[]
  /** Full-span 8 / 12 / 16 grid lines (both thirds and center axes). */
  grid: KeylineGrid
  /** 18×18 rounded square centered on the 24 grid (corner radius 2). */
  square: KeylineRect
  /** Outer circle keyline (diameter 20). */
  circle: KeylineCircle
  /** Inner construction circle (diameter 10). */
  innerCircle: KeylineCircle
  /** 16×20 rounded vertical rectangle keyline (corner radius 2). */
  verticalRect: KeylineRect
  /** 20×16 rounded horizontal rectangle keyline (corner radius 2). */
  horizontalRect: KeylineRect
}

export const MATERIAL_KEYLINE_GRID = 24
export const MATERIAL_KEYLINE_CORNER_RADIUS = 2

function round(value: number): number {
  const rounded = Math.round(value * 1e4) / 1e4
  return Object.is(rounded, -0)
    ? 0
    : rounded
}

/** Computes Material Design 3 icon keylines for a viewBox; returns null for invalid dimensions. */
export function computeMaterialKeylines(viewBox: MaterialKeylineViewBox): MaterialKeylines | null {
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
  const rect = (x: number, y: number, w: number, h: number, cornerRadius?: number): KeylineRect => ({
    x: toX(x),
    y: toY(y),
    width: round(w * base),
    height: round(h * base),
    ...(cornerRadius === undefined
      ? {}
      : {
          cornerRadius: round(cornerRadius * base),
        }),
  })
  const radius = MATERIAL_KEYLINE_CORNER_RADIUS
  const frame = rect(0, 0, MATERIAL_KEYLINE_GRID, MATERIAL_KEYLINE_GRID)
  const frameRight = round(frame.x + frame.width)
  const frameBottom = round(frame.y + frame.height)
  const centerX = toX(MATERIAL_KEYLINE_GRID / 2)
  const centerY = toY(MATERIAL_KEYLINE_GRID / 2)
  const gridVertical = [8, 12, 16].map((value): KeylineLine => ({
    x1: toX(value),
    y1: frame.y,
    x2: toX(value),
    y2: frameBottom,
  }))
  const gridHorizontal = [8, 12, 16].map((value): KeylineLine => ({
    x1: frame.x,
    y1: toY(value),
    x2: frameRight,
    y2: toY(value),
  }))

  return {
    base: round(base),
    originX: round(originX),
    originY: round(originY),
    frame,
    diagonals: [
      {
        x1: frame.x,
        y1: frame.y,
        x2: frameRight,
        y2: frameBottom,
      },
      {
        x1: frameRight,
        y1: frame.y,
        x2: frame.x,
        y2: frameBottom,
      },
    ],
    grid: {
      vertical: gridVertical,
      horizontal: gridHorizontal,
    },
    square: rect(3, 3, 18, 18, radius),
    circle: {
      cx: centerX,
      cy: centerY,
      r: round(10 * base),
    },
    innerCircle: {
      cx: centerX,
      cy: centerY,
      r: round(5 * base),
    },
    verticalRect: rect(4, 2, 16, 20, radius),
    horizontalRect: rect(2, 4, 20, 16, radius),
  }
}
