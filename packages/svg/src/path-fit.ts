import type { Point } from './matrix.ts'
import type { PathSubpath } from './path-structure.ts'
import type { PathCommand } from './path.ts'
import { parsePathStructure, samplePathSegmentPoint } from './path-structure.ts'
import { endpointToCenterParameters } from './path.ts'

export type SimplifyPathMode = 'polyline' | 'curves'

export interface SimplifyPathOptions {
  mode?: SimplifyPathMode
}

export interface TidyPathOptions {
  /** Maximum deviation for removing collinear line points (default 0). */
  tolerance?: number
  /** Remove collinear line points (default true). */
  collinear?: boolean
  /** Replace axis-aligned L segments with H/V (default true). */
  axisShorthand?: boolean
}

export interface SimplifyPathResult {
  commands: PathCommand[]
  maxError: number
}

const EPSILON = 1e-9

/**
 * Simplifies path geometry: `polyline` flattens curves to RDP-simplified lines,
 * `curves` fits cubic bezier chains within the tolerance.
 */
export function simplifyPathCommands(
  commands: readonly PathCommand[],
  tolerance: number = 0.5,
  options: SimplifyPathOptions = {},
): PathCommand[] {
  assertTolerance(tolerance)
  const mode = options.mode ?? 'polyline'
  if (mode === 'polyline')
    return simplifyPolyline(commands, tolerance)
  return fitCurves(commands, tolerance).commands
}

/** Fits cubic bezier curves to the path within tolerance and returns the maximum sampled error. */
export function fitPathCurves(commands: readonly PathCommand[], tolerance: number): SimplifyPathResult {
  assertTolerance(tolerance)
  return fitCurves(commands, tolerance)
}

/** Estimates the maximum sampled distance between two paths (both directions). */
export function measurePathDeviation(commands: readonly PathCommand[], other: readonly PathCommand[]): number {
  const first = samplePathPoints(commands, 32)
  const second = samplePathPoints(other, 32)
  if (first.length === 0 || second.length === 0)
    return 0
  const maxFirst = maxNearestDistance(first, second)
  const maxSecond = maxNearestDistance(second, first)
  return Math.max(maxFirst, maxSecond)
}

/** Tidies a path: removes duplicate line points, collinear line points and writes H/V shorthands. */
export function tidyPathCommands(commands: readonly PathCommand[], options: TidyPathOptions = {}): PathCommand[] {
  const tolerance = options.tolerance ?? 0
  if (!Number.isFinite(tolerance) || tolerance < 0)
    throw new Error('容差必须是不小于 0 的数字')
  const collinear = options.collinear ?? true
  const axisShorthand = options.axisShorthand ?? true
  const structure = parsePathStructure(commands)
  const result: PathCommand[] = []
  for (const subpath of structure.subpaths) {
    const nextSubpath = structure.subpaths[subpath.index + 1]
    const start = subpath.startCommandIndex
    const end = nextSubpath
      ? nextSubpath.startCommandIndex - 1
      : commands.length - 1
    const slice = commands.slice(start, end + 1)
    const lineOnly = slice.every(command => command.type === 'M' || command.type === 'L' || command.type === 'H' || command.type === 'V' || command.type === 'Z')
    if (lineOnly && collinear) {
      tidyLineSubpath(subpath, slice, tolerance, axisShorthand, result)
      continue
    }
    tidyMixedSubpath(slice, axisShorthand, tolerance, result)
  }
  return result
}

function simplifyPolyline(commands: readonly PathCommand[], tolerance: number): PathCommand[] {
  const flattened = flattenSubpaths(commands, tolerance)
  const result: PathCommand[] = []
  for (const subpath of flattened) {
    let points = dedupePoints(subpath.points)
    if (subpath.closed && points.length > 1 && samePoint(points[0]!, points[points.length - 1]!))
      points = points.slice(0, -1)
    const simplified = simplifyRdp(points, tolerance)
    if (simplified.length === 0)
      continue
    result.push({ type: 'M', x: simplified[0]!.x, y: simplified[0]!.y })
    for (let index = 1; index < simplified.length; index++) {
      const point = simplified[index]!
      result.push({ type: 'L', x: point.x, y: point.y })
    }
    if (subpath.closed)
      result.push({ type: 'Z' })
  }
  return result
}

function fitCurves(commands: readonly PathCommand[], tolerance: number): SimplifyPathResult {
  const flattened = flattenSubpaths(commands, Math.min(tolerance / 4, 0.05))
  const result: PathCommand[] = []
  let maxError = 0
  for (const subpath of flattened) {
    let points = dedupePoints(subpath.points)
    if (subpath.closed && points.length > 1 && samePoint(points[0]!, points[points.length - 1]!))
      points = points.slice(0, -1)
    if (points.length === 0)
      continue
    if (points.length === 1) {
      result.push({ type: 'M', x: points[0]!.x, y: points[0]!.y })
      if (subpath.closed)
        result.push({ type: 'Z' })
      continue
    }
    if (!subpath.closed && isNearlyStraight(points, tolerance)) {
      result.push({ type: 'M', x: points[0]!.x, y: points[0]!.y })
      result.push({ type: 'L', x: points[points.length - 1]!.x, y: points[points.length - 1]!.y })
      continue
    }
    result.push({ type: 'M', x: points[0]!.x, y: points[0]!.y })
    if (subpath.closed) {
      const splitIndex = farthestPointIndex(points, points[0]!)
      const firstChain = points.slice(0, splitIndex + 1)
      const secondChain = [
        ...points.slice(splitIndex),
        points[0]!,
      ]
      const prev = points[(splitIndex - 1 + points.length) % points.length]!
      const next = points[(splitIndex + 1) % points.length]!
      const centerForward = normalizeVector({ x: next.x - prev.x, y: next.y - prev.y })
      const startTangent = normalizeVector({ x: points[1]!.x - points[0]!.x, y: points[1]!.y - points[0]!.y })
      const endTangent = normalizeVector({ x: points[points.length - 1]!.x - points[1]!.x, y: points[points.length - 1]!.y - points[1]!.y })
      const firstSegments = firstChain.length >= 2
        ? fitCubicChain(firstChain, startTangent, { x: -centerForward.x, y: -centerForward.y }, tolerance)
        : []
      const secondSegments = secondChain.length >= 2
        ? fitCubicChain(secondChain, centerForward, endTangent, tolerance)
        : []
      for (const segment of [
        ...firstSegments,
        ...secondSegments,
      ]) {
        result.push({
          type: 'C',
          x1: segment.c1.x,
          y1: segment.c1.y,
          x2: segment.c2.x,
          y2: segment.c2.y,
          x: segment.p3.x,
          y: segment.p3.y,
        })
        maxError = Math.max(maxError, segment.error)
      }
      result.push({ type: 'Z' })
      continue
    }
    const leftTangent = normalizeVector({ x: points[1]!.x - points[0]!.x, y: points[1]!.y - points[0]!.y })
    const rightTangent = normalizeVector({ x: points[points.length - 2]!.x - points[points.length - 1]!.x, y: points[points.length - 2]!.y - points[points.length - 1]!.y })
    const segments = fitCubicChain(points, leftTangent, rightTangent, tolerance)
    for (const segment of segments) {
      result.push({
        type: 'C',
        x1: segment.c1.x,
        y1: segment.c1.y,
        x2: segment.c2.x,
        y2: segment.c2.y,
        x: segment.p3.x,
        y: segment.p3.y,
      })
      maxError = Math.max(maxError, segment.error)
    }
  }
  return { commands: result, maxError }
}

interface FitSegment {
  p0: Point
  c1: Point
  c2: Point
  p3: Point
  error: number
}

/** Fits a point list (e.g. freehand stroke) into cubic bezier commands within tolerance. */
export function fitPointCurves(
  points: readonly Point[],
  tolerance: number = 0.5,
  options: { closed?: boolean } = {},
): PathCommand[] {
  assertTolerance(tolerance)
  const deduped = dedupePoints(points.map(point => ({ x: point.x, y: point.y })))
  const closed = options.closed ?? false
  let working = deduped
  if (closed && working.length > 1 && samePoint(working[0]!, working[working.length - 1]!))
    working = working.slice(0, -1)
  if (working.length === 0)
    return []
  if (working.length === 1) {
    return closed
      ? [
          { type: 'M', x: working[0]!.x, y: working[0]!.y },
          { type: 'Z' },
        ]
      : [
          { type: 'M', x: working[0]!.x, y: working[0]!.y },
        ]
  }
  if (!closed && isNearlyStraight(working, tolerance)) {
    const first = working[0]!
    const last = working[working.length - 1]!
    return [
      { type: 'M', x: first.x, y: first.y },
      { type: 'L', x: last.x, y: last.y },
    ]
  }
  const result: PathCommand[] = [
    { type: 'M', x: working[0]!.x, y: working[0]!.y },
  ]
  if (closed) {
    const splitIndex = farthestPointIndex(working, working[0]!)
    const firstChain = working.slice(0, splitIndex + 1)
    const secondChain = [
      ...working.slice(splitIndex),
      working[0]!,
    ]
    const prev = working[(splitIndex - 1 + working.length) % working.length]!
    const next = working[(splitIndex + 1) % working.length]!
    const centerForward = normalizeVector({ x: next.x - prev.x, y: next.y - prev.y })
    const startTangent = normalizeVector({ x: working[1]!.x - working[0]!.x, y: working[1]!.y - working[0]!.y })
    const endTangent = normalizeVector({ x: working[working.length - 1]!.x - working[1]!.x, y: working[working.length - 1]!.y - working[1]!.y })
    const firstSegments = firstChain.length >= 2
      ? fitCubicChain(firstChain, startTangent, { x: -centerForward.x, y: -centerForward.y }, tolerance)
      : []
    const secondSegments = secondChain.length >= 2
      ? fitCubicChain(secondChain, centerForward, endTangent, tolerance)
      : []
    for (const segment of [
      ...firstSegments,
      ...secondSegments,
    ]) {
      result.push({
        type: 'C',
        x1: segment.c1.x,
        y1: segment.c1.y,
        x2: segment.c2.x,
        y2: segment.c2.y,
        x: segment.p3.x,
        y: segment.p3.y,
      })
    }
    result.push({ type: 'Z' })
    return result
  }
  const leftTangent = normalizeVector({ x: working[1]!.x - working[0]!.x, y: working[1]!.y - working[0]!.y })
  const rightTangent = normalizeVector({ x: working[working.length - 2]!.x - working[working.length - 1]!.x, y: working[working.length - 2]!.y - working[working.length - 1]!.y })
  for (const segment of fitCubicChain(working, leftTangent, rightTangent, tolerance)) {
    result.push({
      type: 'C',
      x1: segment.c1.x,
      y1: segment.c1.y,
      x2: segment.c2.x,
      y2: segment.c2.y,
      x: segment.p3.x,
      y: segment.p3.y,
    })
  }
  return result
}

function fitCubicChain(points: Point[], leftTangent: Point, rightTangent: Point, tolerance: number): FitSegment[] {
  return fitCubicRecursive(points, leftTangent, rightTangent, tolerance, 0)
}

function fitCubicRecursive(points: Point[], leftTangent: Point, rightTangent: Point, tolerance: number, depth: number): FitSegment[] {
  const first = points[0]!
  const last = points[points.length - 1]!
  if (points.length === 2) {
    const distance = distanceBetween(first, last) / 3
    return [
      {
        p0: first,
        c1: { x: first.x + leftTangent.x * distance, y: first.y + leftTangent.y * distance },
        c2: { x: last.x + rightTangent.x * distance, y: last.y + rightTangent.y * distance },
        p3: last,
        error: 0,
      },
    ]
  }
  let u = chordLengthParameterize(points)
  let segment = generateCubic(points, u, leftTangent, rightTangent)
  let { maxError, splitIndex } = computeMaxError(points, u, segment)
  if (maxError <= tolerance || depth >= 16) {
    return [
      { ...segment, error: maxError },
    ]
  }
  if (maxError < tolerance * tolerance * 4) {
    for (let iteration = 0; iteration < 4; iteration++) {
      u = reparameterize(points, u, segment)
      segment = generateCubic(points, u, leftTangent, rightTangent)
      const result = computeMaxError(points, u, segment)
      maxError = result.maxError
      splitIndex = result.splitIndex
      if (maxError <= tolerance) {
        return [
          { ...segment, error: maxError },
        ]
      }
    }
  }
  const clampedSplit = Math.max(1, Math.min(points.length - 2, splitIndex))
  const centerTangent = normalizeVector({
    x: points[clampedSplit - 1]!.x - points[clampedSplit + 1]!.x,
    y: points[clampedSplit - 1]!.y - points[clampedSplit + 1]!.y,
  })
  const left = fitCubicRecursive(
    points.slice(0, clampedSplit + 1),
    leftTangent,
    centerTangent,
    tolerance,
    depth + 1,
  )
  const right = fitCubicRecursive(
    points.slice(clampedSplit),
    { x: -centerTangent.x, y: -centerTangent.y },
    rightTangent,
    tolerance,
    depth + 1,
  )
  return [
    ...left,
    ...right,
  ]
}

function generateCubic(points: Point[], u: number[], leftTangent: Point, rightTangent: Point): Omit<FitSegment, 'error'> {
  const first = points[0]!
  const last = points[points.length - 1]!
  let c00 = 0
  let c01 = 0
  let c11 = 0
  let x0 = 0
  let x1 = 0
  const temps: Point[] = []
  for (let index = 0; index < points.length; index++) {
    const t = u[index]!
    const b0 = (1 - t) ** 3
    const b1 = 3 * (1 - t) ** 2 * t
    const b2 = 3 * (1 - t) * t ** 2
    const b3 = t ** 3
    const a0 = { x: leftTangent.x * b1, y: leftTangent.y * b1 }
    const a1 = { x: rightTangent.x * b2, y: rightTangent.y * b2 }
    c00 += a0.x * a0.x + a0.y * a0.y
    c01 += a0.x * a1.x + a0.y * a1.y
    c11 += a1.x * a1.x + a1.y * a1.y
    const baseX = first.x * (b0 + b1) + last.x * (b2 + b3)
    const baseY = first.y * (b0 + b1) + last.y * (b2 + b3)
    const temp = { x: points[index]!.x - baseX, y: points[index]!.y - baseY }
    temps.push(temp)
    x0 += a0.x * temp.x + a0.y * temp.y
    x1 += a1.x * temp.x + a1.y * temp.y
  }
  const determinant = c00 * c11 - c01 * c01
  let alphaLeft = 0
  let alphaRight = 0
  if (Math.abs(determinant) > 1e-12) {
    alphaLeft = (x0 * c11 - x1 * c01) / determinant
    alphaRight = (c00 * x1 - c01 * x0) / determinant
  }
  const segmentLength = distanceBetween(first, last)
  const epsilon = 1e-6 * segmentLength
  if (alphaLeft < epsilon || alphaRight < epsilon) {
    alphaLeft = segmentLength / 3
    alphaRight = segmentLength / 3
  }
  return {
    p0: first,
    c1: { x: first.x + alphaLeft * leftTangent.x, y: first.y + alphaLeft * leftTangent.y },
    c2: { x: last.x + alphaRight * rightTangent.x, y: last.y + alphaRight * rightTangent.y },
    p3: last,
  }
}

function reparameterize(points: Point[], u: number[], segment: Omit<FitSegment, 'error'>): number[] {
  return points.map((point, index) => {
    const t = u[index]!
    const d = cubicDerivatives(segment, t)
    const difference = { x: d.point.x - point.x, y: d.point.y - point.y }
    const numerator = difference.x * d.first.x + difference.y * d.first.y
    const denominator = d.first.x * d.first.x + d.first.y * d.first.y + difference.x * d.second.x + difference.y * d.second.y
    if (Math.abs(denominator) < 1e-12)
      return t
    return Math.max(0, Math.min(1, t - numerator / denominator))
  })
}

function computeMaxError(points: Point[], u: number[], segment: Omit<FitSegment, 'error'>): { maxError: number, splitIndex: number } {
  let maxError = 0
  let splitIndex = Math.floor(points.length / 2)
  for (let index = 1; index < points.length - 1; index++) {
    const point = cubicPoint(segment, u[index]!)
    const error = distanceBetween(point, points[index]!)
    if (error >= maxError) {
      maxError = error
      splitIndex = index
    }
  }
  return { maxError, splitIndex }
}

function cubicPoint(segment: Omit<FitSegment, 'error'>, t: number): Point {
  const u = 1 - t
  const b0 = u ** 3
  const b1 = 3 * u ** 2 * t
  const b2 = 3 * u * t ** 2
  const b3 = t ** 3
  return {
    x: b0 * segment.p0.x + b1 * segment.c1.x + b2 * segment.c2.x + b3 * segment.p3.x,
    y: b0 * segment.p0.y + b1 * segment.c1.y + b2 * segment.c2.y + b3 * segment.p3.y,
  }
}

function cubicDerivatives(segment: Omit<FitSegment, 'error'>, t: number): { point: Point, first: Point, second: Point } {
  const u = 1 - t
  const b0 = u ** 3
  const b1 = 3 * u ** 2 * t
  const b2 = 3 * u * t ** 2
  const b3 = t ** 3
  const point = {
    x: b0 * segment.p0.x + b1 * segment.c1.x + b2 * segment.c2.x + b3 * segment.p3.x,
    y: b0 * segment.p0.y + b1 * segment.c1.y + b2 * segment.c2.y + b3 * segment.p3.y,
  }
  const first = {
    x: 3 * u ** 2 * (segment.c1.x - segment.p0.x) + 6 * u * t * (segment.c2.x - segment.c1.x) + 3 * t ** 2 * (segment.p3.x - segment.c2.x),
    y: 3 * u ** 2 * (segment.c1.y - segment.p0.y) + 6 * u * t * (segment.c2.y - segment.c1.y) + 3 * t ** 2 * (segment.p3.y - segment.c2.y),
  }
  const second = {
    x: 6 * u * (segment.c2.x - 2 * segment.c1.x + segment.p0.x) + 6 * t * (segment.p3.x - 2 * segment.c2.x + segment.c1.x),
    y: 6 * u * (segment.c2.y - 2 * segment.c1.y + segment.p0.y) + 6 * t * (segment.p3.y - 2 * segment.c2.y + segment.c1.y),
  }
  return { point, first, second }
}

function chordLengthParameterize(points: Point[]): number[] {
  const u = [0]
  for (let index = 1; index < points.length; index++)
    u.push(u[index - 1]! + distanceBetween(points[index - 1]!, points[index]!))
  const total = u[u.length - 1]!
  if (total < EPSILON)
    return points.map((_, index) => index / Math.max(1, points.length - 1))
  return u.map(value => value / total)
}

function isNearlyStraight(points: Point[], tolerance: number): boolean {
  const first = points[0]!
  const last = points[points.length - 1]!
  for (let index = 1; index < points.length - 1; index++) {
    if (distancePointToSegment(points[index]!, first, last) > tolerance)
      return false
  }
  return true
}

function farthestPointIndex(points: Point[], origin: Point): number {
  let index = 1
  let maximum = -1
  for (let current = 1; current < points.length; current++) {
    const distance = distanceBetween(points[current]!, origin)
    if (distance > maximum) {
      maximum = distance
      index = current
    }
  }
  return index
}

function samplePathPoints(commands: readonly PathCommand[], samplesPerSegment: number): Point[] {
  const structure = parsePathStructure(commands)
  const points: Point[] = []
  for (const segment of structure.segments) {
    const command = commands[segment.commandIndex]
    for (let step = 0; step <= samplesPerSegment; step++)
      points.push(samplePathSegmentPoint(segment, command, step / samplesPerSegment))
  }
  if (points.length === 0 && structure.nodes.length > 0)
    points.push({ x: structure.nodes[0]!.x, y: structure.nodes[0]!.y })
  return points
}

function maxNearestDistance(points: Point[], targets: Point[]): number {
  let maximum = 0
  for (const point of points) {
    let minimum = Number.POSITIVE_INFINITY
    for (let index = 0; index < targets.length; index++) {
      const target = targets[index]!
      const next = targets[index + 1]
      const distance = next
        ? distancePointToSegment(point, target, next)
        : distanceBetween(point, target)
      if (distance < minimum)
        minimum = distance
    }
    if (minimum !== Number.POSITIVE_INFINITY)
      maximum = Math.max(maximum, minimum)
  }
  return maximum
}

function tidyLineSubpath(
  subpath: PathSubpath,
  slice: readonly PathCommand[],
  tolerance: number,
  axisShorthand: boolean,
  result: PathCommand[],
): void {
  let points = subpath.nodes.map(node => ({ x: node.x, y: node.y }))
  const closed = subpath.closed
  const start = points[0]
  if (!start) {
    for (const command of slice)
      result.push({ ...command })
    return
  }
  points = simplifyRdp(points, tolerance)
  const commands: PathCommand[] = [
    { type: 'M', x: points[0]!.x, y: points[0]!.y },
  ]
  let current = points[0]!
  for (let index = 1; index < points.length; index++) {
    const next = points[index]!
    if (Math.abs(next.x - current.x) < EPSILON && Math.abs(next.y - current.y) < EPSILON)
      continue
    if (axisShorthand && Math.abs(next.y - current.y) < EPSILON)
      commands.push({ type: 'H', x: next.x })
    else if (axisShorthand && Math.abs(next.x - current.x) < EPSILON)
      commands.push({ type: 'V', y: next.y })
    else
      commands.push({ type: 'L', x: next.x, y: next.y })
    current = next
  }
  if (closed)
    commands.push({ type: 'Z' })
  result.push(...commands)
}

function tidyMixedSubpath(slice: readonly PathCommand[], axisShorthand: boolean, tolerance: number, result: PathCommand[]): void {
  let current: Point = { x: 0, y: 0 }
  let lineRun: Point[] = []
  const flushLine = (): void => {
    if (lineRun.length < 2) {
      lineRun = []
      return
    }
    const simplified = simplifyRdp(lineRun, tolerance)
    let previous = simplified[0]!
    for (let index = 1; index < simplified.length; index++) {
      const next = simplified[index]!
      if (Math.abs(next.x - previous.x) < EPSILON && Math.abs(next.y - previous.y) < EPSILON)
        continue
      if (axisShorthand && Math.abs(next.y - previous.y) < EPSILON)
        result.push({ type: 'H', x: next.x })
      else if (axisShorthand && Math.abs(next.x - previous.x) < EPSILON)
        result.push({ type: 'V', y: next.y })
      else
        result.push({ type: 'L', x: next.x, y: next.y })
      previous = next
    }
    current = previous
    lineRun = []
  }
  for (const command of slice) {
    if (command.type === 'M') {
      flushLine()
      current = { x: command.x, y: command.y }
      result.push({ ...command })
      continue
    }
    if (command.type === 'Z') {
      flushLine()
      result.push({ type: 'Z' })
      continue
    }
    if (command.type === 'L' || command.type === 'H' || command.type === 'V') {
      const end = commandEndpoint(command, current)
      if (lineRun.length === 0)
        lineRun.push({ x: current.x, y: current.y })
      if (Math.abs(end.x - current.x) >= EPSILON || Math.abs(end.y - current.y) >= EPSILON) {
        lineRun.push(end)
        current = end
      }
      continue
    }
    flushLine()
    result.push({ ...command })
    current = commandEndpoint(command, current)
  }
  flushLine()
}

function commandEndpoint(command: PathCommand, current: Point): Point {
  switch (command.type) {
    case 'H':
      return { x: command.x, y: current.y }
    case 'V':
      return { x: current.x, y: command.y }
    case 'Z':
      return current
    default:
      return { x: command.x, y: command.y }
  }
}

function flattenSubpaths(commands: readonly PathCommand[], tolerance: number): Array<{ points: Point[], closed: boolean }> {
  const subpaths: Array<{ points: Point[], closed: boolean }> = []
  let current: { points: Point[], closed: boolean } | null = null
  const state = {
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    lastCubic: null as Point | null,
    lastQuadratic: null as Point | null,
  }
  const ensureCurrent = (): { points: Point[], closed: boolean } => {
    if (!current) {
      current = {
        points: [
          { x: state.x, y: state.y },
        ],
        closed: false,
      }
      subpaths.push(current)
    }
    return current
  }
  for (const command of commands) {
    const p0 = { x: state.x, y: state.y }
    switch (command.type) {
      case 'M':
        current = {
          points: [
            { x: command.x, y: command.y },
          ],
          closed: false,
        }
        subpaths.push(current)
        state.x = command.x
        state.y = command.y
        state.startX = command.x
        state.startY = command.y
        state.lastCubic = null
        state.lastQuadratic = null
        break
      case 'Z':
        if (current)
          current.closed = true
        state.x = state.startX
        state.y = state.startY
        state.lastCubic = null
        state.lastQuadratic = null
        break
      case 'L': {
        const subpath = ensureCurrent()
        appendPoint(subpath.points, { x: command.x, y: command.y })
        state.x = command.x
        state.y = command.y
        state.lastCubic = null
        state.lastQuadratic = null
        break
      }
      case 'H': {
        const subpath = ensureCurrent()
        appendPoint(subpath.points, { x: command.x, y: p0.y })
        state.x = command.x
        state.lastCubic = null
        state.lastQuadratic = null
        break
      }
      case 'V': {
        const subpath = ensureCurrent()
        appendPoint(subpath.points, { x: p0.x, y: command.y })
        state.y = command.y
        state.lastCubic = null
        state.lastQuadratic = null
        break
      }
      case 'C': {
        const subpath = ensureCurrent()
        flattenCubic(p0, { x: command.x1, y: command.y1 }, { x: command.x2, y: command.y2 }, { x: command.x, y: command.y }, tolerance, subpath.points, 0)
        state.x = command.x
        state.y = command.y
        state.lastCubic = { x: command.x2, y: command.y2 }
        state.lastQuadratic = null
        break
      }
      case 'S': {
        const subpath = ensureCurrent()
        const control1 = state.lastCubic
          ? { x: 2 * p0.x - state.lastCubic.x, y: 2 * p0.y - state.lastCubic.y }
          : p0
        flattenCubic(p0, control1, { x: command.x2, y: command.y2 }, { x: command.x, y: command.y }, tolerance, subpath.points, 0)
        state.x = command.x
        state.y = command.y
        state.lastCubic = { x: command.x2, y: command.y2 }
        state.lastQuadratic = null
        break
      }
      case 'Q': {
        const subpath = ensureCurrent()
        flattenQuadratic(p0, { x: command.x1, y: command.y1 }, { x: command.x, y: command.y }, tolerance, subpath.points, 0)
        state.x = command.x
        state.y = command.y
        state.lastQuadratic = { x: command.x1, y: command.y1 }
        state.lastCubic = null
        break
      }
      case 'T': {
        const subpath = ensureCurrent()
        const control = state.lastQuadratic
          ? { x: 2 * p0.x - state.lastQuadratic.x, y: 2 * p0.y - state.lastQuadratic.y }
          : p0
        flattenQuadratic(p0, control, { x: command.x, y: command.y }, tolerance, subpath.points, 0)
        state.x = command.x
        state.y = command.y
        state.lastQuadratic = control
        state.lastCubic = null
        break
      }
      case 'A': {
        const subpath = ensureCurrent()
        flattenArc(p0, command, tolerance, subpath.points)
        state.x = command.x
        state.y = command.y
        state.lastCubic = null
        state.lastQuadratic = null
        break
      }
    }
  }
  return subpaths
}

function flattenCubic(p0: Point, p1: Point, p2: Point, p3: Point, tolerance: number, points: Point[], depth: number): void {
  if (depth >= 12) {
    appendPoint(points, p3)
    return
  }
  const flatness = Math.max(distancePointToSegment(p1, p0, p3), distancePointToSegment(p2, p0, p3))
  if (flatness <= tolerance) {
    appendPoint(points, p3)
    return
  }
  const q0 = lerpPoint(p0, p1, 0.5)
  const q1 = lerpPoint(p1, p2, 0.5)
  const q2 = lerpPoint(p2, p3, 0.5)
  const r0 = lerpPoint(q0, q1, 0.5)
  const r1 = lerpPoint(q1, q2, 0.5)
  const split = lerpPoint(r0, r1, 0.5)
  flattenCubic(p0, q0, r0, split, tolerance, points, depth + 1)
  flattenCubic(split, r1, q2, p3, tolerance, points, depth + 1)
}

function flattenQuadratic(p0: Point, p1: Point, p2: Point, tolerance: number, points: Point[], depth: number): void {
  if (depth >= 12) {
    appendPoint(points, p2)
    return
  }
  if (distancePointToSegment(p1, p0, p2) <= tolerance) {
    appendPoint(points, p2)
    return
  }
  const q0 = lerpPoint(p0, p1, 0.5)
  const q1 = lerpPoint(p1, p2, 0.5)
  const split = lerpPoint(q0, q1, 0.5)
  flattenQuadratic(p0, q0, split, tolerance, points, depth + 1)
  flattenQuadratic(split, q1, p2, tolerance, points, depth + 1)
}

function flattenArc(p0: Point, arc: Extract<PathCommand, { type: 'A' }>, tolerance: number, points: Point[]): void {
  const params = endpointToCenterParameters(p0.x, p0.y, arc)
  if (!params) {
    appendPoint(points, { x: arc.x, y: arc.y })
    return
  }
  const maxRadius = Math.max(params.rx, params.ry, 1e-6)
  const stepScale = Math.sqrt((8 * tolerance) / maxRadius)
  const steps = Math.min(128, Math.max(2, Math.ceil(Math.abs(params.deltaTheta) / Math.max(stepScale, 1e-4))))
  const cosPhi = Math.cos(params.phi)
  const sinPhi = Math.sin(params.phi)
  for (let step = 1; step < steps; step++) {
    const angle = params.theta1 + (params.deltaTheta * step) / steps
    const cosAngle = Math.cos(angle)
    const sinAngle = Math.sin(angle)
    appendPoint(points, {
      x: params.cx + params.rx * cosPhi * cosAngle - params.ry * sinPhi * sinAngle,
      y: params.cy + params.rx * sinPhi * cosAngle + params.ry * cosPhi * sinAngle,
    })
  }
  appendPoint(points, { x: arc.x, y: arc.y })
}

function simplifyRdp(points: Point[], tolerance: number): Point[] {
  if (points.length <= 2)
    return points.map(point => ({ ...point }))
  const keep = Array.from<boolean>({ length: points.length }).fill(false)
  keep[0] = true
  keep[points.length - 1] = true
  const stack: Array<[number, number]> = [
    [0, points.length - 1],
  ]
  while (stack.length > 0) {
    const [start, end] = stack.pop()!
    const a = points[start]!
    const b = points[end]!
    let maxDistance = -1
    let maxIndex = -1
    for (let index = start + 1; index < end; index++) {
      const distance = distancePointToSegment(points[index]!, a, b)
      if (distance > maxDistance) {
        maxDistance = distance
        maxIndex = index
      }
    }
    if (maxDistance > tolerance && maxIndex > start) {
      keep[maxIndex] = true
      stack.push([start, maxIndex], [maxIndex, end])
    }
  }
  return points.filter((_, index) => keep[index]).map(point => ({ ...point }))
}

function appendPoint(points: Point[], point: Point): void {
  const last = points[points.length - 1]
  if (last && samePoint(last, point))
    return
  points.push(point)
}

function dedupePoints(points: Point[]): Point[] {
  const result: Point[] = []
  for (const point of points) {
    if (result.length === 0 || !samePoint(result[result.length - 1]!, point))
      result.push({ x: point.x, y: point.y })
  }
  return result
}

function samePoint(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON
}

function lerpPoint(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function distancePointToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0)
    return Math.hypot(point.x - a.x, point.y - a.y)
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared))
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy))
}

function normalizeVector(vector: Point): Point {
  const length = Math.hypot(vector.x, vector.y)
  return length < EPSILON
    ? { x: 1, y: 0 }
    : { x: vector.x / length, y: vector.y / length }
}

function assertTolerance(tolerance: number): void {
  if (!Number.isFinite(tolerance) || tolerance <= 0)
    throw new Error('容差必须是大于 0 的数字')
}
