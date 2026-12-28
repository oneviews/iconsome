import type { ContourOrientation } from './contours.ts'
import type { StrokeLineCap, StrokeLineJoin } from './stroke-outline.ts'
import { rewindContourShape } from './contours.ts'
import { booleanPolygons, flattenPathToPolygonShape, polygonShapeToPathData } from './polygon.ts'
import { expandStrokeToOutline } from './stroke-outline.ts'

export interface OutlinePathOptions {
  curveSteps?: number
  circleSegments?: number
  outerOrientation?: ContourOrientation
}

export interface OutlinePathResult {
  d: string
  attributes: Record<string, string>
  changed: boolean
}

const STROKE_ATTRIBUTES = [
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-opacity',
]

/** Converts a stroked path + presentation attributes into closed filled contour geometry. */
export function outlinePathStyle(
  d: string,
  attributes: Readonly<Record<string, string>>,
  options: OutlinePathOptions = {},
): OutlinePathResult {
  const copied = { ...attributes }
  const strokeRaw = attributes.stroke
  const strokeNormalized = normalizePaint(strokeRaw)
  if (strokeRaw === undefined || strokeNormalized === 'none' || strokeNormalized === 'transparent')
    return { d, attributes: copied, changed: false }

  const fillRaw = attributes.fill
  const fillNormalized = normalizePaint(fillRaw)
  const fillVisible = fillNormalized !== 'none' && fillNormalized !== 'transparent'
  const strokeWidth = attributes['stroke-width'] === undefined
    ? 1
    : Number(attributes['stroke-width'])
  const linecap = normalizePaint(attributes['stroke-linecap']) ?? 'butt'
  const linejoin = normalizePaint(attributes['stroke-linejoin']) ?? 'miter'
  const miterLimit = attributes['stroke-miterlimit'] === undefined
    ? 4
    : Number(attributes['stroke-miterlimit'])
  const outline = expandStrokeToOutline(d, {
    strokeWidth,
    linecap: linecap as StrokeLineCap,
    linejoin: linejoin as StrokeLineJoin,
    miterLimit,
    curveSteps: options.curveSteps,
    circleSegments: options.circleSegments,
    outerOrientation: options.outerOrientation,
  })

  for (const name of STROKE_ATTRIBUTES)
    delete copied[name]

  const strokeOpacity = attributes['stroke-opacity']
  if (!fillVisible) {
    copied.fill = strokeRaw
    if (strokeOpacity !== undefined)
      copied['fill-opacity'] = strokeOpacity
    return { d: outline.pathData, attributes: copied, changed: true }
  }

  const fillShape = flattenPathToPolygonShape(d, { curveSteps: options.curveSteps ?? 12 })
  const merged = booleanPolygons(fillShape, outline.shape, 'union')
  const shape = rewindContourShape(merged.length > 0
    ? merged
    : outline.shape, {
    outerOrientation: options.outerOrientation ?? 'clockwise',
  })
  return {
    d: polygonShapeToPathData(shape),
    attributes: copied,
    changed: true,
  }
}

function normalizePaint(value: string | undefined): string | undefined {
  return value?.trim().toLowerCase()
}
