import type { Point } from './matrix.ts'
import type { PathCommand } from './path.ts'
import { SvgCanonicalizeError } from './canonical.ts'
import { parsePathData } from './path.ts'

export interface OptimizePathOptions {
  /** Maximum decimals kept in coordinates. Defaults to 2. */
  precision?: number
  /** Polyline simplification tolerance in path units. `0` disables simplification. Defaults to 0.1. */
  tolerance?: number
  /** Prefer relative command encoding; default auto-selects the shorter form per command. */
  preferRelative?: boolean
}

export interface PathOptimizationResult {
  text: string
  originalBytes: number
  optimizedBytes: number
  commandsBefore: number
  commandsAfter: number
  maxDecimals: number
}

const EPSILON = 1e-9

/** Optimizes path data: quantize precision, simplify line-like subpaths and compactly encode commands. */
export function optimizePathData(d: string, options: OptimizePathOptions = {}): string {
  return optimizePathDataWithMetrics(d, options).text
}

export function optimizePathDataWithMetrics(d: string, options: OptimizePathOptions = {}): PathOptimizationResult {
  const precision = options.precision ?? 2
  if (!Number.isInteger(precision) || precision < 0 || precision > 12)
    throw new SvgCanonicalizeError('invalid-geometry', `precision 必须是 0 到 12 的整数，收到 ${String(precision)}`)
  const tolerance = options.tolerance ?? 0.1
  if (!Number.isFinite(tolerance) || tolerance < 0)
    throw new SvgCanonicalizeError('invalid-geometry', `tolerance 必须是非负有限数字，收到 ${String(tolerance)}`)

  let commands: PathCommand[]
  try {
    commands = parsePathData(d)
  }
  catch (error) {
    throw new SvgCanonicalizeError('invalid-path', `无效的 path 数据：${error instanceof Error
      ? error.message
      : String(error)}`)
  }
  const commandsBefore = commands.length
  const quantized = quantizeCommands(commands, precision)
  const simplified = simplifySubpaths(quantized, tolerance)
  const text = serializeCompactPath(simplified, precision, Boolean(options.preferRelative))
  const commandsAfter = parseCount(text)
  return {
    text,
    originalBytes: d.length,
    optimizedBytes: text.length,
    commandsBefore,
    commandsAfter,
    maxDecimals: precision,
  }
}

function parseCount(text: string): number {
  try {
    return parsePathData(text).length
  }
  catch {
    return 0
  }
}

function quantizeCommands(commands: PathCommand[], precision: number): PathCommand[] {
  return commands.map(command => quantizeCommand(command, precision))
}

function quantizeCommand(command: PathCommand, precision: number): PathCommand {
  const round = (value: number): number => {
    const factor = 10 ** precision
    const rounded = Math.round(value * factor) / factor
    return Object.is(rounded, -0)
      ? 0
      : rounded
  }
  switch (command.type) {
    case 'M':
    case 'L':
      return {
        ...command,
        x: round(command.x),
        y: round(command.y),
      }
    case 'H':
      return {
        ...command,
        x: round(command.x),
      }
    case 'V':
      return {
        ...command,
        y: round(command.y),
      }
    case 'C':
      return {
        ...command,
        x1: round(command.x1),
        y1: round(command.y1),
        x2: round(command.x2),
        y2: round(command.y2),
        x: round(command.x),
        y: round(command.y),
      }
    case 'S':
      return {
        ...command,
        x2: round(command.x2),
        y2: round(command.y2),
        x: round(command.x),
        y: round(command.y),
      }
    case 'Q':
      return {
        ...command,
        x1: round(command.x1),
        y1: round(command.y1),
        x: round(command.x),
        y: round(command.y),
      }
    case 'T':
      return {
        ...command,
        x: round(command.x),
        y: round(command.y),
      }
    case 'A':
      return {
        ...command,
        rx: round(command.rx),
        ry: round(command.ry),
        rotation: round(command.rotation),
        x: round(command.x),
        y: round(command.y),
      }
    case 'Z':
      return command
  }
}

interface Subpath {
  commands: PathCommand[]
  closed: boolean
}

function splitSubpaths(commands: readonly PathCommand[]): Subpath[] {
  const paths: Subpath[] = []
  let current: Subpath | null = null
  for (const command of commands) {
    if (command.type === 'M') {
      current = {
        commands: [command],
        closed: false,
      }
      paths.push(current)
      continue
    }
    if (!current) {
      current = {
        commands: [
          { type: 'M', x: 0, y: 0 },
        ],
        closed: false,
      }
      paths.push(current)
    }
    current.commands.push(command)
    if (command.type === 'Z')
      current.closed = true
  }
  return paths
}

function simplifySubpaths(commands: PathCommand[], tolerance: number): PathCommand[] {
  const result: PathCommand[] = []
  for (const subpath of splitSubpaths(commands)) {
    const simplified = simplifySubpath(subpath, tolerance)
    result.push(...simplified)
  }
  return result
}

function simplifySubpath(subpath: Subpath, tolerance: number): PathCommand[] {
  const body = subpath.commands.slice(1)
  if (body.every(command => command.type === 'L' || command.type === 'H' || command.type === 'V' || command.type === 'Z'))
    return simplifyLineSubpath(subpath, tolerance)
  const result: PathCommand[] = [subpath.commands[0]!]
  let current: Point = { x: (subpath.commands[0] as Extract<PathCommand, { type: 'M' }>).x, y: (subpath.commands[0] as Extract<PathCommand, { type: 'M' }>).y }
  for (const command of body) {
    if (command.type === 'L' || command.type === 'H' || command.type === 'V') {
      const next = commandEndpoint(command, current)
      if (Math.hypot(next.x - current.x, next.y - current.y) <= EPSILON)
        continue
      result.push(command.type === 'L'
        ? { type: 'L', x: next.x, y: next.y }
        : command)
      current = next
      continue
    }
    result.push(command)
    if (command.type === 'Z') {
      const start = subpath.commands[0] as Extract<PathCommand, { type: 'M' }>
      current = { x: start.x, y: start.y }
    }
    else {
      current = commandEndpoint(command, current)
    }
  }
  return result
}

function simplifyLineSubpath(subpath: Subpath, tolerance: number): PathCommand[] {
  const start = subpath.commands[0] as Extract<PathCommand, { type: 'M' }>
  let current: Point = { x: start.x, y: start.y }
  let closed = false
  const points: Point[] = [
    { x: start.x, y: start.y },
  ]
  for (const command of subpath.commands.slice(1)) {
    if (command.type === 'Z') {
      closed = true
      break
    }
    const next = commandEndpoint(command, current)
    const previous = points[points.length - 1]!
    if (Math.hypot(next.x - previous.x, next.y - previous.y) > EPSILON)
      points.push(next)
    current = next
  }
  if (closed && points.length > 1) {
    const first = points[0]!
    const last = points[points.length - 1]!
    if (Math.hypot(first.x - last.x, first.y - last.y) <= EPSILON)
      points.pop()
  }
  let simplified = points
  if (tolerance > 0 && points.length > 2) {
    if (closed) {
      const ring = [...points, points[0]!]
      const reduced = simplifyRDP(ring, tolerance)
      reduced.pop()
      if (reduced.length >= 3)
        simplified = reduced
    }
    else {
      simplified = simplifyRDP(points, tolerance)
    }
  }
  if (simplified.length === 0)
    return []
  const result: PathCommand[] = [
    { type: 'M', x: simplified[0]!.x, y: simplified[0]!.y },
  ]
  for (let index = 1; index < simplified.length; index++)
    result.push({ type: 'L', x: simplified[index]!.x, y: simplified[index]!.y })
  if (closed && simplified.length >= 2)
    result.push({ type: 'Z' })
  return result
}

function commandEndpoint(command: PathCommand, current: Point): Point {
  switch (command.type) {
    case 'H':
      return { x: command.x, y: current.y }
    case 'V':
      return { x: current.x, y: command.y }
    case 'M':
    case 'L':
    case 'C':
    case 'S':
    case 'Q':
    case 'T':
    case 'A':
      return { x: command.x, y: command.y }
    case 'Z':
      return current
  }
}

function simplifyRDP(points: readonly Point[], tolerance: number): Point[] {
  if (points.length <= 2)
    return points.map(point => ({ ...point }))
  const first = points[0]!
  const last = points[points.length - 1]!
  let maxDistance = -1
  let splitIndex = 0
  for (let index = 1; index < points.length - 1; index++) {
    const distance = perpendicularDistance(points[index]!, first, last)
    if (distance > maxDistance) {
      maxDistance = distance
      splitIndex = index
    }
  }
  if (maxDistance > tolerance) {
    const left = simplifyRDP(points.slice(0, splitIndex + 1), tolerance)
    const right = simplifyRDP(points.slice(splitIndex), tolerance)
    return [
      ...left.slice(0, -1),
      ...right,
    ]
  }
  return [
    { ...first },
    { ...last },
  ]
}

function perpendicularDistance(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  if (length <= EPSILON)
    return Math.hypot(point.x - start.x, point.y - start.y)
  return Math.abs(dy * point.x - dx * point.y + end.x * start.y - end.y * start.x) / length
}

function serializeCompactPath(commands: readonly PathCommand[], precision: number, preferRelative: boolean): string {
  let output = ''
  let cx = 0
  let cy = 0
  let startX = 0
  let startY = 0
  let firstCommand = true
  const round = (value: number): number => {
    const factor = 10 ** precision
    const rounded = Math.round(value * factor) / factor
    return Object.is(rounded, -0)
      ? 0
      : rounded
  }
  const choose = (absolute: string, relative: string): string => {
    if (preferRelative) {
      return relative.length <= absolute.length
        ? relative
        : absolute
    }
    return relative.length < absolute.length
      ? relative
      : absolute
  }
  for (const command of commands) {
    switch (command.type) {
      case 'M': {
        const x = round(command.x)
        const y = round(command.y)
        const dx = round(x - cx)
        const dy = round(y - cy)
        if (firstCommand) {
          output += `M${joinParams([x, y])}`
          firstCommand = false
        }
        else {
          output += choose(`M${joinParams([x, y])}`, `m${joinParams([dx, dy])}`)
        }
        cx = x
        cy = y
        startX = x
        startY = y
        break
      }
      case 'L': {
        const x = round(command.x)
        const y = round(command.y)
        const dx = round(x - cx)
        const dy = round(y - cy)
        if (x === cx && y === cy)
          break
        const candidates = [`L${joinParams([x, y])}`, `l${joinParams([dx, dy])}`]
        if (y === cy) {
          candidates.push(`H${formatCompactNumber(x)}`, `h${formatCompactNumber(dx)}`)
        }
        if (x === cx) {
          candidates.push(`V${formatCompactNumber(y)}`, `v${formatCompactNumber(dy)}`)
        }
        output += chooseShortest(candidates, preferRelative)
        cx = x
        cy = y
        break
      }
      case 'H': {
        const x = round(command.x)
        const dx = round(x - cx)
        if (x === cx)
          break
        output += chooseShortest([`H${formatCompactNumber(x)}`, `h${formatCompactNumber(dx)}`], preferRelative)
        cx = x
        break
      }
      case 'V': {
        const y = round(command.y)
        const dy = round(y - cy)
        if (y === cy)
          break
        output += chooseShortest([`V${formatCompactNumber(y)}`, `v${formatCompactNumber(dy)}`], preferRelative)
        cy = y
        break
      }
      case 'C': {
        const x = round(command.x)
        const y = round(command.y)
        const abs = `C${joinParams([
          command.x1,
          command.y1,
          command.x2,
          command.y2,
          x,
          y,
        ])}`
        const rel = `c${joinParams([
          round(command.x1 - cx),
          round(command.y1 - cy),
          round(command.x2 - cx),
          round(command.y2 - cy),
          round(x - cx),
          round(y - cy),
        ])}`
        output += choose(abs, rel)
        cx = x
        cy = y
        break
      }
      case 'S': {
        const x = round(command.x)
        const y = round(command.y)
        const abs = `S${joinParams([command.x2, command.y2, x, y])}`
        const rel = `s${joinParams([
          round(command.x2 - cx),
          round(command.y2 - cy),
          round(x - cx),
          round(y - cy),
        ])}`
        output += choose(abs, rel)
        cx = x
        cy = y
        break
      }
      case 'Q': {
        const x = round(command.x)
        const y = round(command.y)
        const abs = `Q${joinParams([command.x1, command.y1, x, y])}`
        const rel = `q${joinParams([
          round(command.x1 - cx),
          round(command.y1 - cy),
          round(x - cx),
          round(y - cy),
        ])}`
        output += choose(abs, rel)
        cx = x
        cy = y
        break
      }
      case 'T': {
        const x = round(command.x)
        const y = round(command.y)
        const abs = `T${joinParams([x, y])}`
        const rel = `t${joinParams([
          round(x - cx),
          round(y - cy),
        ])}`
        output += choose(abs, rel)
        cx = x
        cy = y
        break
      }
      case 'A': {
        const x = round(command.x)
        const y = round(command.y)
        const abs = `A${joinParams([
          command.rx,
          command.ry,
          command.rotation,
          command.largeArc ? 1 : 0,
          command.sweep ? 1 : 0,
          x,
          y,
        ])}`
        const rel = `a${joinParams([
          command.rx,
          command.ry,
          command.rotation,
          command.largeArc ? 1 : 0,
          command.sweep ? 1 : 0,
          round(x - cx),
          round(y - cy),
        ])}`
        output += choose(abs, rel)
        cx = x
        cy = y
        break
      }
      case 'Z': {
        output += 'Z'
        cx = startX
        cy = startY
        break
      }
    }
  }
  return output
}

function chooseShortest(candidates: readonly string[], preferRelative: boolean): string {
  let best = candidates[0]!
  for (const candidate of candidates.slice(1)) {
    if (candidate.length < best.length || (preferRelative && candidate.length === best.length && candidate === candidate.toLowerCase()))
      best = candidate
  }
  return best
}

function joinParams(values: readonly number[]): string {
  let result = ''
  for (const value of values) {
    const text = formatCompactNumber(value)
    if (result === '') {
      result = text
    }
    else {
      result += text.startsWith('-')
        ? text
        : ` ${text}`
    }
  }
  return result
}

function formatCompactNumber(value: number): string {
  const normalized = Object.is(value, -0)
    ? 0
    : value
  let text = String(normalized)
  if (text.includes('e')) {
    text = normalized.toFixed(12).replace(/0+$/, '').replace(/\.$/, '')
  }
  if (text.startsWith('0.'))
    text = text.slice(1)
  else if (text.startsWith('-0.'))
    text = `-${text.slice(2)}`
  return text
}

/** Estimates max coordinate deviation between two path data strings sampled at command endpoints/controls. */
export function maxPathCoordinateError(original: string, optimized: string): number {
  const a = flattenSamples(original)
  const b = flattenSamples(optimized)
  if (a.length === 0 && b.length === 0)
    return 0
  if (a.length !== b.length) {
    // Different simplification counts: compare bounding boxes conservatively.
    const boxA = bboxOf(a)
    const boxB = bboxOf(b)
    return Math.max(
      Math.abs(boxA.minX - boxB.minX),
      Math.abs(boxA.minY - boxB.minY),
      Math.abs(boxA.maxX - boxB.maxX),
      Math.abs(boxA.maxY - boxB.maxY),
    )
  }
  let max = 0
  for (let index = 0; index < a.length; index++)
    max = Math.max(max, Math.hypot(a[index]!.x - b[index]!.x, a[index]!.y - b[index]!.y))
  return max
}

function flattenSamples(d: string): Point[] {
  const points: Point[] = []
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  for (const command of parsePathData(d)) {
    switch (command.type) {
      case 'M':
        cx = command.x
        cy = command.y
        sx = cx
        sy = cy
        points.push({ x: cx, y: cy })
        break
      case 'L':
        cx = command.x
        cy = command.y
        points.push({ x: cx, y: cy })
        break
      case 'H':
        cx = command.x
        points.push({ x: cx, y: cy })
        break
      case 'V':
        cy = command.y
        points.push({ x: cx, y: cy })
        break
      case 'C':
        points.push({ x: command.x1, y: command.y1 }, { x: command.x2, y: command.y2 }, { x: command.x, y: command.y })
        cx = command.x
        cy = command.y
        break
      case 'S':
        points.push({ x: command.x2, y: command.y2 }, { x: command.x, y: command.y })
        cx = command.x
        cy = command.y
        break
      case 'Q':
        points.push({ x: command.x1, y: command.y1 }, { x: command.x, y: command.y })
        cx = command.x
        cy = command.y
        break
      case 'T':
        points.push({ x: command.x, y: command.y })
        cx = command.x
        cy = command.y
        break
      case 'A':
        points.push({ x: command.x, y: command.y })
        cx = command.x
        cy = command.y
        break
      case 'Z':
        cx = sx
        cy = sy
        points.push({ x: cx, y: cy })
        break
    }
  }
  return points
}

function bboxOf(points: readonly Point[]): { minX: number, minY: number, maxX: number, maxY: number } {
  if (points.length === 0)
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const point of points) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }
  return { minX, minY, maxX, maxY }
}
