import type { ContourOrientation } from './contours.ts'
import type { Point } from './matrix.ts'
import type { PathCommand } from './path.ts'
import type { PolygonRing, PolygonShape } from './polygon.ts'
import { rewindContourShape } from './contours.ts'
import { endpointToCenterParameters, parsePathData } from './path.ts'
import { booleanPolygons, polygonShapeToPathData } from './polygon.ts'

export type StrokeLineCap = 'butt' | 'round' | 'square'
export type StrokeLineJoin = 'miter' | 'round' | 'bevel'

export type StrokeOutlineErrorCode
  = | 'invalid-stroke-width'
    | 'invalid-miter-limit'
    | 'unsupported-linecap'
    | 'unsupported-linejoin'
    | 'empty-stroke'

export class SvgStrokeOutlineError extends Error {
  readonly code: StrokeOutlineErrorCode

  constructor(code: StrokeOutlineErrorCode, message: string) {
    super(message)
    this.name = 'SvgStrokeOutlineError'
    this.code = code
  }
}

export interface StrokeOutlineOptions {
  strokeWidth: number
  linecap?: StrokeLineCap
  linejoin?: StrokeLineJoin
  miterLimit?: number
  /** Samples per cubic / quadratic segment when flattening paths (default 12). */
  curveSteps?: number
  /** Polygon segments used to approximate round caps / joins (default 16). */
  circleSegments?: number
  /** Desired winding direction for outermost contours (default `clockwise`). */
  outerOrientation?: ContourOrientation
}

export interface StrokeOutlineResult {
  pathData: string
  shape: PolygonShape
  rings: number
}

interface FlattenedSubpath {
  points: Point[]
  closed: boolean
}

const EPSILON = 1e-6

/** Expands a stroked path into closed filled contour geometry (SVG `Outline Stroke` semantics). */
export function expandStrokeToOutline(
  input: string | readonly PathCommand[],
  options: StrokeOutlineOptions,
): StrokeOutlineResult {
  const halfWidth = validateHalfWidth(options)
  const linecap = validateLinecap(options.linecap ?? 'butt')
  const linejoin = validateLinejoin(options.linejoin ?? 'miter')
  const miterLimit = validateMiterLimit(options.miterLimit ?? 4)
  const curveSteps = Math.max(1, Math.trunc(options.curveSteps ?? 12))
  const circleSegments = Math.max(8, Math.trunc(options.circleSegments ?? 16))

  const subpaths = flattenPathSubpaths(input, curveSteps)
  const pieces: PolygonShape[] = []

  for (const subpath of subpaths) {
    const points = subpath.points
    if (points.length === 0)
      continue
    if (points.length === 1) {
      if (subpath.closed)
        continue
      const cap = zeroLengthCap(points[0]!, halfWidth, linecap, circleSegments)
      if (cap)
        pieces.push([cap])
      continue
    }

    const segmentCount = subpath.closed
      ? points.length
      : points.length - 1
    let hasSegment = false
    for (let index = 0; index < segmentCount; index++) {
      const a = points[index]!
      const b = points[(index + 1) % points.length]!
      if (distance(a, b) <= EPSILON)
        continue
      hasSegment = true
      pieces.push([
        segmentQuad(a, b, halfWidth),
      ])
    }
    if (!hasSegment) {
      if (subpath.closed)
        continue
      const cap = zeroLengthCap(points[0]!, halfWidth, linecap, circleSegments)
      if (cap)
        pieces.push([cap])
      continue
    }

    const joins = collectJoins(points, subpath.closed, halfWidth, linejoin, miterLimit, circleSegments)
    for (const piece of joins)
      pieces.push(piece)

    if (!subpath.closed) {
      const first = points[0]!
      const second = points[1]!
      const last = points[points.length - 1]!
      const beforeLast = points[points.length - 2]!
      const startCap = endCap(first, direction(second, first), halfWidth, linecap, circleSegments)
      if (startCap)
        pieces.push([startCap])
      const finishCap = endCap(last, direction(beforeLast, last), halfWidth, linecap, circleSegments)
      if (finishCap)
        pieces.push([finishCap])
    }
  }

  let shape: PolygonShape = []
  for (const piece of pieces)
    shape = booleanPolygons(shape, piece, 'union')
  const rewound = rewindContourShape(shape, {
    outerOrientation: options.outerOrientation ?? 'clockwise',
  })
  if (rewound.length === 0)
    throw new SvgStrokeOutlineError('empty-stroke', '描边轮廓化为空：没有可展开的描边几何')

  return {
    pathData: polygonShapeToPathData(rewound),
    shape: rewound,
    rings: rewound.length,
  }
}

function validateHalfWidth(options: StrokeOutlineOptions): number {
  const width = options.strokeWidth
  if (!Number.isFinite(width) || width <= 0)
    throw new SvgStrokeOutlineError('invalid-stroke-width', 'strokeWidth 必须是大于 0 的有限数字')
  return width / 2
}

function validateLinecap(value: string): StrokeLineCap {
  if (value === 'butt' || value === 'round' || value === 'square')
    return value
  throw new SvgStrokeOutlineError('unsupported-linecap', `不支持的 linecap "${value}"`)
}

function validateLinejoin(value: string): StrokeLineJoin {
  if (value === 'miter' || value === 'round' || value === 'bevel')
    return value
  throw new SvgStrokeOutlineError('unsupported-linejoin', `不支持的 linejoin "${value}"`)
}

function validateMiterLimit(value: number): number {
  if (!Number.isFinite(value) || value < 1)
    throw new SvgStrokeOutlineError('invalid-miter-limit', 'miterLimit 必须是大于等于 1 的有限数字')
  return value
}

function flattenPathSubpaths(
  input: string | readonly PathCommand[],
  curveSteps: number,
): FlattenedSubpath[] {
  const commands = typeof input === 'string'
    ? parsePathData(input)
    : input
  const result: FlattenedSubpath[] = []
  let points: Point[] | null = null
  let closed = false
  let cx = 0
  let cy = 0
  let startX = 0
  let startY = 0
  let lastCubic: Point | null = null
  let lastQuadratic: Point | null = null

  const flush = (): void => {
    if (!points || points.length === 0) {
      points = null
      closed = false
      return
    }
    result.push({
      points: dedupePoints(points, closed),
      closed,
    })
    points = null
    closed = false
  }
  const ensure = (): Point[] => {
    if (!points) {
      points = [
        { x: cx, y: cy },
      ]
      closed = false
    }
    return points
  }
  const push = (x: number, y: number): void => {
    ensure().push({ x, y })
  }

  for (const command of commands) {
    switch (command.type) {
      case 'M': {
        flush()
        cx = command.x
        cy = command.y
        startX = cx
        startY = cy
        points = [
          { x: cx, y: cy },
        ]
        closed = false
        lastCubic = null
        lastQuadratic = null
        break
      }
      case 'L': {
        push(command.x, command.y)
        cx = command.x
        cy = command.y
        lastCubic = null
        lastQuadratic = null
        break
      }
      case 'H': {
        push(command.x, cy)
        cx = command.x
        lastCubic = null
        lastQuadratic = null
        break
      }
      case 'V': {
        push(cx, command.y)
        cy = command.y
        lastCubic = null
        lastQuadratic = null
        break
      }
      case 'C': {
        for (let step = 1; step <= curveSteps; step++) {
          const t = step / curveSteps
          push(
            cubicAt(cx, command.x1, command.x2, command.x, t),
            cubicAt(cy, command.y1, command.y2, command.y, t),
          )
        }
        cx = command.x
        cy = command.y
        lastCubic = { x: command.x2, y: command.y2 }
        lastQuadratic = null
        break
      }
      case 'S': {
        const x1: number = lastCubic
          ? 2 * cx - lastCubic.x
          : cx
        const y1: number = lastCubic
          ? 2 * cy - lastCubic.y
          : cy
        for (let step = 1; step <= curveSteps; step++) {
          const t = step / curveSteps
          push(
            cubicAt(cx, x1, command.x2, command.x, t),
            cubicAt(cy, y1, command.y2, command.y, t),
          )
        }
        cx = command.x
        cy = command.y
        lastCubic = { x: command.x2, y: command.y2 }
        lastQuadratic = null
        break
      }
      case 'Q': {
        for (let step = 1; step <= curveSteps; step++) {
          const t = step / curveSteps
          push(
            quadraticAt(cx, command.x1, command.x, t),
            quadraticAt(cy, command.y1, command.y, t),
          )
        }
        cx = command.x
        cy = command.y
        lastQuadratic = { x: command.x1, y: command.y1 }
        lastCubic = null
        break
      }
      case 'T': {
        const x1: number = lastQuadratic
          ? 2 * cx - lastQuadratic.x
          : cx
        const y1: number = lastQuadratic
          ? 2 * cy - lastQuadratic.y
          : cy
        for (let step = 1; step <= curveSteps; step++) {
          const t = step / curveSteps
          push(
            quadraticAt(cx, x1, command.x, t),
            quadraticAt(cy, y1, command.y, t),
          )
        }
        cx = command.x
        cy = command.y
        lastQuadratic = { x: x1, y: y1 }
        lastCubic = null
        break
      }
      case 'A': {
        const params = endpointToCenterParameters(cx, cy, command)
        if (!params) {
          push(command.x, command.y)
        }
        else {
          const steps = Math.max(2, Math.ceil(Math.abs(params.deltaTheta) / (Math.PI / 16)))
          const cosPhi = Math.cos(params.phi)
          const sinPhi = Math.sin(params.phi)
          for (let step = 1; step <= steps; step++) {
            const theta = params.theta1 + (params.deltaTheta * step) / steps
            const x = step === steps
              ? command.x
              : params.cx + params.rx * Math.cos(theta) * cosPhi - params.ry * Math.sin(theta) * sinPhi
            const y = step === steps
              ? command.y
              : params.cy + params.rx * Math.cos(theta) * sinPhi + params.ry * Math.sin(theta) * cosPhi
            push(x, y)
          }
        }
        cx = command.x
        cy = command.y
        lastCubic = null
        lastQuadratic = null
        break
      }
      case 'Z': {
        if (points) {
          closed = true
          flush()
        }
        cx = startX
        cy = startY
        lastCubic = null
        lastQuadratic = null
        break
      }
    }
  }
  flush()
  return result
}

function dedupePoints(points: readonly Point[], closed: boolean): Point[] {
  const deduped: Point[] = []
  for (const point of points) {
    const previous = deduped[deduped.length - 1]
    if (previous && distance(previous, point) <= EPSILON)
      continue
    deduped.push({ x: point.x, y: point.y })
  }
  if (closed && deduped.length > 1 && distance(deduped[0]!, deduped[deduped.length - 1]!) <= EPSILON)
    deduped.pop()
  return deduped
}

function collectJoins(
  points: readonly Point[],
  closed: boolean,
  halfWidth: number,
  linejoin: StrokeLineJoin,
  miterLimit: number,
  circleSegments: number,
): PolygonShape[] {
  const joins: PolygonShape[] = []
  const count = points.length
  const startIndex = closed ? 0 : 1
  const endIndex = closed
    ? count
    : count - 1
  for (let index = startIndex; index < endIndex; index++) {
    const vertex = points[index]!
    const previous = points[(index - 1 + count) % count]!
    const next = points[(index + 1) % count]!
    if (distance(previous, vertex) <= EPSILON || distance(vertex, next) <= EPSILON)
      continue
    if (linejoin === 'round') {
      joins.push([
        circleRing(vertex, halfWidth, circleSegments),
      ])
      continue
    }
    const d1 = unitVector(previous, vertex)
    const d2 = unitVector(vertex, next)
    if (!d1 || !d2)
      continue
    const cross = d1.x * d2.y - d1.y * d2.x
    if (Math.abs(cross) <= 1e-9)
      continue
    const outerSign = cross > 0
      ? -1
      : 1
    const n1 = leftNormal(d1)
    const n2 = leftNormal(d2)
    const outerPrev = {
      x: vertex.x + n1.x * halfWidth * outerSign,
      y: vertex.y + n1.y * halfWidth * outerSign,
    }
    const outerNext = {
      x: vertex.x + n2.x * halfWidth * outerSign,
      y: vertex.y + n2.y * halfWidth * outerSign,
    }
    if (linejoin === 'bevel') {
      joins.push([
        [vertex, outerPrev, outerNext],
      ])
      continue
    }
    const dot = clamp(d1.x * d2.x + d1.y * d2.y, -1, 1)
    const cosHalf = Math.sqrt((1 + dot) / 2)
    if (cosHalf <= 1e-6 || 1 / cosHalf > miterLimit) {
      joins.push([
        [vertex, outerPrev, outerNext],
      ])
      continue
    }
    const bx = n1.x * outerSign + n2.x * outerSign
    const by = n1.y * outerSign + n2.y * outerSign
    const length = Math.hypot(bx, by)
    if (length <= 1e-9) {
      joins.push([
        [vertex, outerPrev, outerNext],
      ])
      continue
    }
    const tipDistance = halfWidth / cosHalf
    const tip = {
      x: vertex.x + (bx / length) * tipDistance,
      y: vertex.y + (by / length) * tipDistance,
    }
    joins.push([
      [vertex, outerPrev, tip],
    ], [
      [vertex, tip, outerNext],
    ])
  }
  return joins
}

function segmentQuad(a: Point, b: Point, halfWidth: number): PolygonRing {
  const normal = leftNormal(unitVector(a, b)!)
  const offset = { x: normal.x * halfWidth, y: normal.y * halfWidth }
  return [
    { x: a.x + offset.x, y: a.y + offset.y },
    { x: a.x - offset.x, y: a.y - offset.y },
    { x: b.x - offset.x, y: b.y - offset.y },
    { x: b.x + offset.x, y: b.y + offset.y },
  ]
}

function zeroLengthCap(point: Point, halfWidth: number, linecap: StrokeLineCap, circleSegments: number): PolygonRing | null {
  if (linecap === 'butt')
    return null
  if (linecap === 'round')
    return circleRing(point, halfWidth, circleSegments)
  return [
    { x: point.x - halfWidth, y: point.y - halfWidth },
    { x: point.x + halfWidth, y: point.y - halfWidth },
    { x: point.x + halfWidth, y: point.y + halfWidth },
    { x: point.x - halfWidth, y: point.y + halfWidth },
  ]
}

function endCap(
  point: Point,
  outwardDirection: Point | null,
  halfWidth: number,
  linecap: StrokeLineCap,
  circleSegments: number,
): PolygonRing | null {
  if (linecap === 'butt')
    return null
  if (linecap === 'round')
    return circleRing(point, halfWidth, circleSegments)
  if (!outwardDirection)
    return zeroLengthCap(point, halfWidth, linecap, circleSegments)
  const normal = leftNormal(outwardDirection)
  const tip = {
    x: point.x + outwardDirection.x * halfWidth,
    y: point.y + outwardDirection.y * halfWidth,
  }
  return [
    { x: point.x + normal.x * halfWidth, y: point.y + normal.y * halfWidth },
    { x: point.x - normal.x * halfWidth, y: point.y - normal.y * halfWidth },
    { x: tip.x - normal.x * halfWidth, y: tip.y - normal.y * halfWidth },
    { x: tip.x + normal.x * halfWidth, y: tip.y + normal.y * halfWidth },
  ]
}

function circleRing(center: Point, radius: number, segments: number): PolygonRing {
  const ring: PolygonRing = []
  for (let index = 0; index < segments; index++) {
    const angle = (Math.PI * 2 * index) / segments
    ring.push({
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    })
  }
  return ring
}

function leftNormal(direction: Point): Point {
  return { x: -direction.y, y: direction.x }
}

function direction(from: Point, to: Point): Point | null {
  return unitVector(from, to)
}

function unitVector(from: Point, to: Point): Point | null {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  if (length <= EPSILON)
    return null
  return { x: dx / length, y: dy / length }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3
}

function quadraticAt(p0: number, p1: number, p2: number, t: number): number {
  const mt = 1 - t
  return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2
}
