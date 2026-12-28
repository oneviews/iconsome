import type { Point } from './matrix.ts'
import type { PathCommand } from './path.ts'
import { endpointToCenterParameters, parsePathData } from './path.ts'

/**
 * A closed polygon ring. The closing edge from the last point back to the first is implied.
 * Rings are interpreted with the even-odd rule, so nesting a ring inside another creates a hole.
 */
export type PolygonRing = Point[]

/** A polygon shape composed of multiple rings (filled with the even-odd rule). */
export type PolygonShape = PolygonRing[]

export type BooleanOperation = 'union' | 'subtract' | 'intersect'

export interface BooleanOptions {
  /** Samples per cubic / quadratic segment when flattening paths (default 12). */
  curveSteps?: number
}

export interface FlattenPathOptions {
  /** Samples per cubic / quadratic segment (default 12). */
  curveSteps?: number
}

const EPSILON = 1e-6
const BOUNDARY_EPSILON = 1e-5
const PROBE_OFFSET = 1e-3
const AREA_EPSILON = 1e-9
const KEY_PRECISION = 1e5

interface Segment {
  a: Point
  b: Point
}

interface Edge {
  a: Point
  b: Point
  ka: string
  kb: string
}

type PointClass = 'inside' | 'outside' | 'boundary'

/**
 * Boolean operation on polygon shapes with even-odd fill semantics.
 * Inputs are treated as filled regions; output rings use the even-odd rule.
 */
export function booleanPolygons(
  a: PolygonShape,
  b: PolygonShape,
  operation: BooleanOperation,
): PolygonShape {
  const shapeA = normalizeShape(a)
  const shapeB = normalizeShape(b)

  if (shapeA.length === 0) {
    if (operation === 'union')
      return cloneShape(shapeB)
    if (operation === 'subtract')
      return []
    return []
  }
  if (shapeB.length === 0) {
    if (operation === 'intersect')
      return []
    return cloneShape(shapeA)
  }

  const segmentsA = collectSegments(shapeA)
  const segmentsB = collectSegments(shapeB)
  const splitsA: number[][] = segmentsA.map(() => [])
  const splitsB: number[][] = segmentsB.map(() => [])

  for (let i = 0; i < segmentsA.length; i++) {
    for (let j = 0; j < segmentsB.length; j++) {
      const hits = intersectSegmentPair(segmentsA[i]!, segmentsB[j]!)
      for (const t of hits.tA)
        splitsA[i]!.push(t)
      for (const u of hits.tB)
        splitsB[j]!.push(u)
    }
  }

  const piecesA = splitSegments(segmentsA, splitsA)
  const piecesB = splitSegments(segmentsB, splitsB)
  const kept: Segment[] = []

  for (const piece of piecesA) {
    const midpoint = segmentMidpoint(piece)
    const pointClass = classifyPoint(midpoint, shapeB)
    if (operation === 'union') {
      if (pointClass === 'outside')
        kept.push(piece)
      else if (pointClass === 'boundary' && sameInteriorSide(piece, shapeA, shapeB))
        kept.push(piece)
    }
    else if (operation === 'intersect') {
      if (pointClass === 'inside')
        kept.push(piece)
      else if (pointClass === 'boundary' && sameInteriorSide(piece, shapeA, shapeB))
        kept.push(piece)
    }
    else if (pointClass === 'outside') {
      kept.push(piece)
    }
    else if (pointClass === 'boundary' && !sameInteriorSide(piece, shapeA, shapeB)) {
      // Shapes only touch along this edge: it stays part of the A result boundary.
      kept.push(piece)
    }
  }

  for (const piece of piecesB) {
    const midpoint = segmentMidpoint(piece)
    const pointClass = classifyPoint(midpoint, shapeA)
    if (operation === 'union') {
      if (pointClass === 'outside')
        kept.push(piece)
    }
    else if (operation === 'intersect') {
      if (pointClass === 'inside')
        kept.push(piece)
    }
    else if (pointClass === 'inside') {
      kept.push(piece)
    }
  }

  return chainSegments(kept)
}

/** Serializes a polygon shape into SVG path data (even-odd fill). */
export function polygonShapeToPathData(shape: PolygonShape): string {
  const parts: string[] = []
  for (const ring of shape) {
    if (ring.length === 0)
      continue
    const cleaned = cleanRing(ring)
    if (!cleaned)
      continue
    const commands = cleaned.map((point, index) => `${index === 0
      ? 'M'
      : 'L'}${formatNumber(point.x)} ${formatNumber(point.y)}`)
    parts.push(`${commands.join(' ')} Z`)
  }
  return parts.join(' ')
}

/** Flattens SVG path data (curves and arcs sampled) into polygon rings. */
export function flattenPathToPolygonShape(
  input: string | PathCommand[],
  options: FlattenPathOptions = {},
): PolygonShape {
  const commands = typeof input === 'string'
    ? parsePathData(input)
    : input
  const curveSteps = Math.max(1, Math.trunc(options.curveSteps ?? 12))
  const rings: PolygonShape = []
  let ring: Point[] | null = null
  let cx = 0
  let cy = 0
  let startX = 0
  let startY = 0
  let lastCubicControl: Point | null = null
  let lastQuadraticControl: Point | null = null

  const push = (x: number, y: number): void => {
    if (!ring) {
      ring = [
        { x: cx, y: cy },
      ]
      rings.push(ring)
    }
    ring.push({ x, y })
  }

  for (const command of commands) {
    switch (command.type) {
      case 'M': {
        cx = command.x
        cy = command.y
        startX = cx
        startY = cy
        ring = [
          { x: cx, y: cy },
        ]
        rings.push(ring)
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
      case 'L': {
        push(command.x, command.y)
        cx = command.x
        cy = command.y
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
      case 'H': {
        push(command.x, cy)
        cx = command.x
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
      case 'V': {
        push(cx, command.y)
        cy = command.y
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
      case 'C': {
        for (let i = 1; i <= curveSteps; i++) {
          const t = i / curveSteps
          push(
            cubicAt(cx, command.x1, command.x2, command.x, t),
            cubicAt(cy, command.y1, command.y2, command.y, t),
          )
        }
        cx = command.x
        cy = command.y
        lastCubicControl = { x: command.x2, y: command.y2 }
        lastQuadraticControl = null
        break
      }
      case 'S': {
        const x1: number = lastCubicControl
          ? 2 * cx - lastCubicControl.x
          : cx
        const y1: number = lastCubicControl
          ? 2 * cy - lastCubicControl.y
          : cy
        for (let i = 1; i <= curveSteps; i++) {
          const t = i / curveSteps
          push(
            cubicAt(cx, x1, command.x2, command.x, t),
            cubicAt(cy, y1, command.y2, command.y, t),
          )
        }
        cx = command.x
        cy = command.y
        lastCubicControl = { x: command.x2, y: command.y2 }
        lastQuadraticControl = null
        break
      }
      case 'Q': {
        for (let i = 1; i <= curveSteps; i++) {
          const t = i / curveSteps
          push(
            quadraticAt(cx, command.x1, command.x, t),
            quadraticAt(cy, command.y1, command.y, t),
          )
        }
        cx = command.x
        cy = command.y
        lastQuadraticControl = { x: command.x1, y: command.y1 }
        lastCubicControl = null
        break
      }
      case 'T': {
        const x1: number = lastQuadraticControl
          ? 2 * cx - lastQuadraticControl.x
          : cx
        const y1: number = lastQuadraticControl
          ? 2 * cy - lastQuadraticControl.y
          : cy
        for (let i = 1; i <= curveSteps; i++) {
          const t = i / curveSteps
          push(
            quadraticAt(cx, x1, command.x, t),
            quadraticAt(cy, y1, command.y, t),
          )
        }
        cx = command.x
        cy = command.y
        lastQuadraticControl = { x: x1, y: y1 }
        lastCubicControl = null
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
          for (let i = 1; i <= steps; i++) {
            const theta = params.theta1 + (params.deltaTheta * i) / steps
            const x = i === steps
              ? command.x
              : params.cx + params.rx * Math.cos(theta) * cosPhi - params.ry * Math.sin(theta) * sinPhi
            const y = i === steps
              ? command.y
              : params.cy + params.rx * Math.cos(theta) * sinPhi + params.ry * Math.sin(theta) * cosPhi
            push(x, y)
          }
        }
        cx = command.x
        cy = command.y
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
      case 'Z': {
        cx = startX
        cy = startY
        ring = null
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
    }
  }

  return normalizeShape(rings)
}

/** Flattens two SVG paths and applies a boolean operation, returning SVG path data. */
export function booleanPathData(
  a: string,
  b: string,
  operation: BooleanOperation,
  options: BooleanOptions = {},
): string {
  const shapeA = flattenPathToPolygonShape(a, { curveSteps: options.curveSteps })
  const shapeB = flattenPathToPolygonShape(b, { curveSteps: options.curveSteps })
  return polygonShapeToPathData(booleanPolygons(shapeA, shapeB, operation))
}

/** Signed area of a single ring (positive = clockwise in SVG's y-down coordinate system). */
export function ringSignedArea(ring: Point[]): number {
  return signedArea(ring)
}

/** Point containment test using the even-odd rule (points on the boundary count as inside). */
export function pointInPolygonShape(shape: PolygonShape, point: Point): boolean {
  return classifyPoint(point, shape) !== 'outside'
}

function normalizeShape(shape: PolygonShape): PolygonShape {
  const result: PolygonShape = []
  for (const ring of shape) {
    const cleaned = cleanRing(ring)
    if (!cleaned)
      continue
    if (Math.abs(signedArea(cleaned)) <= AREA_EPSILON)
      continue
    result.push(cleaned)
  }
  return result
}

function cleanRing(ring: Point[]): Point[] | null {
  const cleaned: Point[] = []
  for (const point of ring) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y))
      continue
    const last = cleaned[cleaned.length - 1]
    if (last && distanceSquared(last, point) <= EPSILON * EPSILON)
      continue
    cleaned.push({ x: point.x, y: point.y })
  }
  while (cleaned.length > 1 && distanceSquared(cleaned[0]!, cleaned[cleaned.length - 1]!) <= EPSILON * EPSILON)
    cleaned.pop()
  return cleaned.length >= 3
    ? cleaned
    : null
}

function cloneShape(shape: PolygonShape): PolygonShape {
  return shape.map(ring => ring.map(point => ({ x: point.x, y: point.y })))
}

function collectSegments(shape: PolygonShape): Segment[] {
  const segments: Segment[] = []
  for (const ring of shape) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % ring.length]!
      if (distanceSquared(a, b) > EPSILON * EPSILON)
        segments.push({ a, b })
    }
  }
  return segments
}

function intersectSegmentPair(segmentA: Segment, segmentB: Segment): { tA: number[], tB: number[] } {
  const empty = { tA: [] as number[], tB: [] as number[] }
  const p = segmentA.a
  const p2 = segmentA.b
  const q = segmentB.a
  const q2 = segmentB.b
  const rx = p2.x - p.x
  const ry = p2.y - p.y
  const sx = q2.x - q.x
  const sy = q2.y - q.y
  const denominator = cross(rx, ry, sx, sy)
  const qpx = q.x - p.x
  const qpy = q.y - p.y

  if (Math.abs(denominator) > 1e-12) {
    const t = cross(qpx, qpy, sx, sy) / denominator
    const u = cross(qpx, qpy, rx, ry) / denominator
    const tA: number[] = []
    const tB: number[] = []
    if (t >= -EPSILON && t <= 1 + EPSILON && u >= -EPSILON && u <= 1 + EPSILON) {
      const clampedT = clamp01(t)
      const clampedU = clamp01(u)
      if (clampedT > EPSILON && clampedT < 1 - EPSILON)
        tA.push(clampedT)
      if (clampedU > EPSILON && clampedU < 1 - EPSILON)
        tB.push(clampedU)
    }
    return { tA, tB }
  }

  const lengthA = Math.hypot(rx, ry)
  if (lengthA <= EPSILON)
    return empty
  const distanceToLine = Math.abs(cross(qpx, qpy, rx, ry)) / lengthA
  if (distanceToLine > BOUNDARY_EPSILON)
    return empty

  const tA: number[] = []
  const tB: number[] = []
  const rr = rx * rx + ry * ry
  const ss = sx * sx + sy * sy
  if (rr > EPSILON * EPSILON) {
    for (const endpoint of [q, q2]) {
      const t = ((endpoint.x - p.x) * rx + (endpoint.y - p.y) * ry) / rr
      if (t > EPSILON && t < 1 - EPSILON)
        tA.push(t)
    }
  }
  if (ss > EPSILON * EPSILON) {
    for (const endpoint of [p, p2]) {
      const u = ((endpoint.x - q.x) * sx + (endpoint.y - q.y) * sy) / ss
      if (u > EPSILON && u < 1 - EPSILON)
        tB.push(u)
    }
  }
  return { tA, tB }
}

function splitSegments(segments: Segment[], splits: number[][]): Segment[] {
  const pieces: Segment[] = []
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i]!
    const params = [0, ...splits[i]!, 1].sort((a, b) => a - b)
    const unique: number[] = []
    for (const param of params) {
      if (unique.length === 0 || param - unique[unique.length - 1]! > 1e-9)
        unique.push(param)
    }
    for (let j = 0; j < unique.length - 1; j++) {
      const t0 = unique[j]!
      const t1 = unique[j + 1]!
      const a = lerpPoint(segment.a, segment.b, t0)
      const b = lerpPoint(segment.a, segment.b, t1)
      if (distanceSquared(a, b) > EPSILON * EPSILON)
        pieces.push({ a, b })
    }
  }
  return pieces
}

function classifyPoint(point: Point, shape: PolygonShape): PointClass {
  for (const ring of shape) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % ring.length]!
      if (pointSegmentDistanceSquared(point, a, b) <= BOUNDARY_EPSILON * BOUNDARY_EPSILON)
        return 'boundary'
    }
  }

  let inside = false
  for (const ring of shape) {
    for (let i = 0; i < ring.length; i++) {
      const p1 = ring[i]!
      const p2 = ring[(i + 1) % ring.length]!
      if ((p1.y > point.y) !== (p2.y > point.y)) {
        const x = p1.x + ((point.y - p1.y) * (p2.x - p1.x)) / (p2.y - p1.y)
        if (x > point.x)
          inside = !inside
      }
    }
  }
  return inside
    ? 'inside'
    : 'outside'
}

function sameInteriorSide(segment: Segment, shapeA: PolygonShape, shapeB: PolygonShape): boolean {
  const length = Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y)
  if (length <= EPSILON)
    return false
  const midpoint = segmentMidpoint(segment)
  const nx = -(segment.b.y - segment.a.y) / length
  const ny = (segment.b.x - segment.a.x) / length
  const probe = {
    x: midpoint.x + nx * PROBE_OFFSET,
    y: midpoint.y + ny * PROBE_OFFSET,
  }
  return (classifyPoint(probe, shapeA) === 'inside') === (classifyPoint(probe, shapeB) === 'inside')
}

function chainSegments(segments: Segment[]): PolygonShape {
  const edges: Edge[] = []
  const seen = new Set<string>()
  for (const segment of segments) {
    const ka = pointKey(segment.a)
    const kb = pointKey(segment.b)
    if (ka === kb)
      continue
    const key = ka < kb
      ? `${ka}|${kb}`
      : `${kb}|${ka}`
    if (seen.has(key))
      continue
    seen.add(key)
    edges.push({ a: segment.a, b: segment.b, ka, kb })
  }

  const adjacency = new Map<string, number[]>()
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i]!
    appendAdjacency(adjacency, edge.ka, i)
    appendAdjacency(adjacency, edge.kb, i)
  }

  const used = new Set<number>()
  const rings: PolygonShape = []
  for (let start = 0; start < edges.length; start++) {
    if (used.has(start))
      continue
    const startKey = edges[start]!.ka
    const ring: Point[] = []
    let currentKey = startKey
    let edgeIndex: number | undefined = start

    while (edgeIndex !== undefined && !used.has(edgeIndex)) {
      used.add(edgeIndex)
      const edge = edges[edgeIndex]!
      const leavingFromA = edge.ka === currentKey
      ring.push(leavingFromA
        ? edge.b
        : edge.a)
      currentKey = leavingFromA
        ? edge.kb
        : edge.ka
      if (currentKey === startKey)
        break
      edgeIndex = (adjacency.get(currentKey) ?? []).find(id => !used.has(id))
    }

    if (currentKey !== startKey || ring.length < 3)
      continue
    const cleaned = cleanRing(ring)
    if (!cleaned || Math.abs(signedArea(cleaned)) <= AREA_EPSILON)
      continue
    rings.push(cleaned)
  }
  return rings
}

function appendAdjacency(map: Map<string, number[]>, key: string, edgeIndex: number): void {
  const list = map.get(key)
  if (list)
    list.push(edgeIndex)
  else
    map.set(key, [edgeIndex])
}

function pointKey(point: Point): string {
  return `${Math.round(point.x * KEY_PRECISION)}:${Math.round(point.y * KEY_PRECISION)}`
}

function pointSegmentDistanceSquared(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared <= 1e-18)
    return distanceSquared(point, a)
  const t = clamp01(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared)
  const px = a.x + t * dx
  const py = a.y + t * dy
  return (point.x - px) ** 2 + (point.y - py) ** 2
}

function signedArea(ring: Point[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const current = ring[i]!
    const next = ring[(i + 1) % ring.length]!
    sum += current.x * next.y - next.x * current.y
  }
  return sum / 2
}

function segmentMidpoint(segment: Segment): Point {
  return {
    x: (segment.a.x + segment.b.x) / 2,
    y: (segment.a.y + segment.b.y) / 2,
  }
}

function lerpPoint(a: Point, b: Point, t: number): Point {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  }
}

function distanceSquared(a: Point, b: Point): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3
}

function quadraticAt(p0: number, p1: number, p2: number, t: number): number {
  const mt = 1 - t
  return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2
}

function formatNumber(value: number): string {
  const normalized = Object.is(value, -0)
    ? 0
    : value
  return String(Number(normalized.toFixed(4)))
}
