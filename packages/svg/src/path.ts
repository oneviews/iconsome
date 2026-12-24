import type { Matrix } from './matrix.ts'
import { applyMatrix, isIdentityMatrix } from './matrix.ts'
import { isSeparator, readNumberAt } from './number.ts'

export type PathCommand
  = | { type: 'M', x: number, y: number }
    | { type: 'L', x: number, y: number }
    | { type: 'H', x: number }
    | { type: 'V', y: number }
    | { type: 'C', x1: number, y1: number, x2: number, y2: number, x: number, y: number }
    | { type: 'S', x2: number, y2: number, x: number, y: number }
    | { type: 'Q', x1: number, y1: number, x: number, y: number }
    | { type: 'T', x: number, y: number }
    | { type: 'A', rx: number, ry: number, rotation: number, largeArc: boolean, sweep: boolean, x: number, y: number }
    | { type: 'Z' }

export type SvgArcCommand = Extract<PathCommand, { type: 'A' }>

const COMMAND_LETTERS = new Set([
  'M',
  'm',
  'Z',
  'z',
  'L',
  'l',
  'H',
  'h',
  'V',
  'v',
  'C',
  'c',
  'S',
  's',
  'Q',
  'q',
  'T',
  't',
  'A',
  'a',
])
const EPSILON = 1e-12

export interface ArcCenterParameters {
  cx: number
  cy: number
  rx: number
  ry: number
  /** X-axis rotation in radians. */
  phi: number
  theta1: number
  deltaTheta: number
}

export function parsePathData(d: string): PathCommand[] {
  const commands: PathCommand[] = []
  const length = d.length
  let pos = 0
  let currentCommand = ''
  let cx = 0
  let cy = 0
  let subpathX = 0
  let subpathY = 0
  let first = true

  const skip = (): void => {
    while (pos < length && isSeparator(d.charAt(pos)))
      pos++
  }
  const readNumber = (): number => {
    skip()
    const number = readNumberAt(d, pos)
    if (!number)
      throw new Error(`Expected path number at position ${pos}`)
    pos = number.end
    return number.value
  }
  const readFlag = (): boolean => {
    skip()
    const char = d.charAt(pos)
    if (char !== '0' && char !== '1')
      throw new Error(`Expected arc flag at position ${pos}`)
    pos++
    return char === '1'
  }

  skip()
  while (pos < length) {
    const char = d.charAt(pos)
    if (COMMAND_LETTERS.has(char)) {
      currentCommand = char
      pos++
      skip()
    }
    else if (!currentCommand) {
      throw new Error(`Expected path command at position ${pos}`)
    }

    if (first && currentCommand !== 'M' && currentCommand !== 'm')
      throw new Error('Path data must start with a moveto command')
    first = false

    if (currentCommand === 'Z' || currentCommand === 'z') {
      commands.push({ type: 'Z' })
      cx = subpathX
      cy = subpathY
      currentCommand = ''
      skip()
      continue
    }

    const lower = currentCommand === currentCommand.toLowerCase()
    const paramsStart = pos

    switch (currentCommand.toUpperCase()) {
      case 'M': {
        let x = readNumber()
        let y = readNumber()
        if (lower) {
          x += cx
          y += cy
        }
        cx = x
        cy = y
        subpathX = x
        subpathY = y
        commands.push({ type: 'M', x, y })
        currentCommand = lower ? 'l' : 'L'
        break
      }
      case 'L': {
        let x = readNumber()
        let y = readNumber()
        if (lower) {
          x += cx
          y += cy
        }
        cx = x
        cy = y
        commands.push({ type: 'L', x, y })
        break
      }
      case 'H': {
        let x = readNumber()
        if (lower)
          x += cx
        cx = x
        commands.push({ type: 'H', x })
        break
      }
      case 'V': {
        let y = readNumber()
        if (lower)
          y += cy
        cy = y
        commands.push({ type: 'V', y })
        break
      }
      case 'C': {
        let x1 = readNumber()
        let y1 = readNumber()
        let x2 = readNumber()
        let y2 = readNumber()
        let x = readNumber()
        let y = readNumber()
        if (lower) {
          x1 += cx
          y1 += cy
          x2 += cx
          y2 += cy
          x += cx
          y += cy
        }
        cx = x
        cy = y
        commands.push({ type: 'C', x1, y1, x2, y2, x, y })
        break
      }
      case 'S': {
        let x2 = readNumber()
        let y2 = readNumber()
        let x = readNumber()
        let y = readNumber()
        if (lower) {
          x2 += cx
          y2 += cy
          x += cx
          y += cy
        }
        cx = x
        cy = y
        commands.push({ type: 'S', x2, y2, x, y })
        break
      }
      case 'Q': {
        let x1 = readNumber()
        let y1 = readNumber()
        let x = readNumber()
        let y = readNumber()
        if (lower) {
          x1 += cx
          y1 += cy
          x += cx
          y += cy
        }
        cx = x
        cy = y
        commands.push({ type: 'Q', x1, y1, x, y })
        break
      }
      case 'T': {
        let x = readNumber()
        let y = readNumber()
        if (lower) {
          x += cx
          y += cy
        }
        cx = x
        cy = y
        commands.push({ type: 'T', x, y })
        break
      }
      case 'A': {
        const rx = Math.abs(readNumber())
        const ry = Math.abs(readNumber())
        const rotation = readNumber()
        const largeArc = readFlag()
        const sweep = readFlag()
        let x = readNumber()
        let y = readNumber()
        if (lower) {
          x += cx
          y += cy
        }
        cx = x
        cy = y
        commands.push({
          type: 'A',
          rx,
          ry,
          rotation,
          largeArc,
          sweep,
          x,
          y,
        })
        break
      }
    }

    if (pos === paramsStart)
      throw new Error(`Missing parameters for path command "${currentCommand}" at position ${pos}`)
    skip()
  }

  return commands
}

export function serializePathData(commands: PathCommand[]): string {
  return commands.map(serializeCommand).join(' ')
}

export function transformPathCommands(commands: PathCommand[], matrix: Matrix): PathCommand[] {
  if (isIdentityMatrix(matrix))
    return commands.map(command => ({ ...command }))

  const result: PathCommand[] = []
  let cx = 0
  let cy = 0
  let subpathX = 0
  let subpathY = 0

  for (const command of commands) {
    switch (command.type) {
      case 'M': {
        const point = applyMatrix(matrix, { x: command.x, y: command.y })
        result.push({ type: 'M', x: point.x, y: point.y })
        cx = command.x
        cy = command.y
        subpathX = cx
        subpathY = cy
        break
      }
      case 'L': {
        const point = applyMatrix(matrix, { x: command.x, y: command.y })
        result.push({ type: 'L', x: point.x, y: point.y })
        cx = command.x
        cy = command.y
        break
      }
      case 'H': {
        const point = applyMatrix(matrix, { x: command.x, y: cy })
        result.push({ type: 'L', x: point.x, y: point.y })
        cx = command.x
        break
      }
      case 'V': {
        const point = applyMatrix(matrix, { x: cx, y: command.y })
        result.push({ type: 'L', x: point.x, y: point.y })
        cy = command.y
        break
      }
      case 'C': {
        const p1 = applyMatrix(matrix, { x: command.x1, y: command.y1 })
        const p2 = applyMatrix(matrix, { x: command.x2, y: command.y2 })
        const end = applyMatrix(matrix, { x: command.x, y: command.y })
        result.push({
          type: 'C',
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          x: end.x,
          y: end.y,
        })
        cx = command.x
        cy = command.y
        break
      }
      case 'S': {
        const p2 = applyMatrix(matrix, { x: command.x2, y: command.y2 })
        const end = applyMatrix(matrix, { x: command.x, y: command.y })
        result.push({
          type: 'S',
          x2: p2.x,
          y2: p2.y,
          x: end.x,
          y: end.y,
        })
        cx = command.x
        cy = command.y
        break
      }
      case 'Q': {
        const p1 = applyMatrix(matrix, { x: command.x1, y: command.y1 })
        const end = applyMatrix(matrix, { x: command.x, y: command.y })
        result.push({
          type: 'Q',
          x1: p1.x,
          y1: p1.y,
          x: end.x,
          y: end.y,
        })
        cx = command.x
        cy = command.y
        break
      }
      case 'T': {
        const end = applyMatrix(matrix, { x: command.x, y: command.y })
        result.push({ type: 'T', x: end.x, y: end.y })
        cx = command.x
        cy = command.y
        break
      }
      case 'A': {
        result.push(transformArcCommand(cx, cy, command, matrix))
        cx = command.x
        cy = command.y
        break
      }
      case 'Z': {
        result.push({ type: 'Z' })
        cx = subpathX
        cy = subpathY
        break
      }
    }
  }

  return result
}

export function transformPathData(d: string, matrix: Matrix): string {
  return serializePathData(transformPathCommands(parsePathData(d), matrix))
}

export function endpointToCenterParameters(x0: number, y0: number, arc: SvgArcCommand): ArcCenterParameters | null {
  let rx = Math.abs(arc.rx)
  let ry = Math.abs(arc.ry)
  if (rx === 0 || ry === 0)
    return null

  const phi = (arc.rotation * Math.PI) / 180
  const cosPhi = Math.cos(phi)
  const sinPhi = Math.sin(phi)
  const dx = (x0 - arc.x) / 2
  const dy = (y0 - arc.y) / 2
  const x1p = cosPhi * dx + sinPhi * dy
  const y1p = -sinPhi * dx + cosPhi * dy

  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
  if (lambda > 1) {
    const scale = Math.sqrt(lambda)
    rx *= scale
    ry *= scale
  }

  const rx2 = rx * rx
  const ry2 = ry * ry
  const x1p2 = x1p * x1p
  const y1p2 = y1p * y1p
  const numerator = rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2
  const denominator = rx2 * y1p2 + ry2 * x1p2
  const sign = arc.largeArc === arc.sweep
    ? -1
    : 1
  const coefficient = denominator === 0
    ? 0
    : sign * Math.sqrt(Math.max(0, numerator / denominator))
  const cxp = coefficient * ((rx * y1p) / ry)
  const cyp = coefficient * (-(ry * x1p) / rx)
  const cx = cosPhi * cxp - sinPhi * cyp + (x0 + arc.x) / 2
  const cy = sinPhi * cxp + cosPhi * cyp + (y0 + arc.y) / 2

  const ux = (x1p - cxp) / rx
  const uy = (y1p - cyp) / ry
  const vx = (-x1p - cxp) / rx
  const vy = (-y1p - cyp) / ry
  const theta1 = Math.atan2(uy, ux)
  let deltaTheta = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  if (!arc.sweep && deltaTheta > 0)
    deltaTheta -= 2 * Math.PI
  else if (arc.sweep && deltaTheta < 0)
    deltaTheta += 2 * Math.PI

  return {
    cx,
    cy,
    rx,
    ry,
    phi,
    theta1,
    deltaTheta,
  }
}

function transformArcCommand(x0: number, y0: number, arc: SvgArcCommand, matrix: Matrix): PathCommand {
  const end = applyMatrix(matrix, { x: arc.x, y: arc.y })
  const params = endpointToCenterParameters(x0, y0, arc)
  if (!params)
    return { type: 'L', x: end.x, y: end.y }

  const [a, b, c, d] = matrix
  const cosPhi = Math.cos(params.phi)
  const sinPhi = Math.sin(params.phi)
  const b1x = a * params.rx * cosPhi + c * params.rx * sinPhi
  const b1y = b * params.rx * cosPhi + d * params.rx * sinPhi
  const b2x = -a * params.ry * sinPhi + c * params.ry * cosPhi
  const b2y = -b * params.ry * sinPhi + d * params.ry * cosPhi

  const p = b1x * b1x + b1y * b1y
  const q = b1x * b2x + b1y * b2y
  const r = b2x * b2x + b2y * b2y
  const trace = p + r
  const diff = p - r
  const discriminant = Math.sqrt(diff * diff + 4 * q * q)
  const lambda1 = (trace + discriminant) / 2
  const lambda2 = (trace - discriminant) / 2
  const rx = Math.sqrt(Math.max(lambda1, 0))
  const ry = Math.sqrt(Math.max(lambda2, 0))

  if (rx < EPSILON || ry < EPSILON)
    return { type: 'L', x: end.x, y: end.y }

  let vx: number
  let vy: number
  if (Math.abs(q) > EPSILON) {
    vx = q
    vy = lambda1 - p
  }
  else if (p >= r) {
    vx = 1
    vy = 0
  }
  else {
    vx = 0
    vy = 1
  }
  const vLength = Math.hypot(vx, vy)
  if (vLength < EPSILON) {
    vx = 1
    vy = 0
  }
  else {
    vx /= vLength
    vy /= vLength
  }

  let ux = (b1x * vx + b2x * vy) / rx
  let uy = (b1y * vx + b2y * vy) / rx
  if (Math.hypot(ux, uy) < EPSILON) {
    ux = 1
    uy = 0
  }
  const rotation = (Math.atan2(uy, ux) * 180) / Math.PI
  const flipped = a * d - b * c < 0

  return {
    type: 'A',
    rx,
    ry,
    rotation,
    largeArc: arc.largeArc,
    sweep: flipped
      ? !arc.sweep
      : arc.sweep,
    x: end.x,
    y: end.y,
  }
}

function serializeCommand(command: PathCommand): string {
  switch (command.type) {
    case 'M':
      return `M${formatNumber(command.x)} ${formatNumber(command.y)}`
    case 'L':
      return `L${formatNumber(command.x)} ${formatNumber(command.y)}`
    case 'H':
      return `H${formatNumber(command.x)}`
    case 'V':
      return `V${formatNumber(command.y)}`
    case 'C':
      return `C${formatNumber(command.x1)} ${formatNumber(command.y1)} ${formatNumber(command.x2)} ${formatNumber(command.y2)} ${formatNumber(command.x)} ${formatNumber(command.y)}`
    case 'S':
      return `S${formatNumber(command.x2)} ${formatNumber(command.y2)} ${formatNumber(command.x)} ${formatNumber(command.y)}`
    case 'Q':
      return `Q${formatNumber(command.x1)} ${formatNumber(command.y1)} ${formatNumber(command.x)} ${formatNumber(command.y)}`
    case 'T':
      return `T${formatNumber(command.x)} ${formatNumber(command.y)}`
    case 'A': {
      const largeArc = command.largeArc ? 1 : 0
      const sweep = command.sweep ? 1 : 0
      return `A${formatNumber(command.rx)} ${formatNumber(command.ry)} ${formatNumber(command.rotation)} ${largeArc} ${sweep} ${formatNumber(command.x)} ${formatNumber(command.y)}`
    }
    case 'Z':
      return 'Z'
  }
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value))
    throw new TypeError(`Cannot serialize non-finite path number: ${value}`)
  return String(Object.is(value, -0)
    ? 0
    : value)
}
