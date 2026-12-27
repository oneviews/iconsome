import type { PathCommand, Point, SimplifyPathOptions, SvgArcCommand } from '@iconsome/svg'
import { endpointToCenterParameters, simplifyPathCommands as simplifySvgPathCommands } from '@iconsome/svg'

export type PathAnchorKind = Exclude<PathCommand['type'], 'Z'>

export interface PathAnchorNode {
  commandIndex: number
  x: number
  y: number
  kind: PathAnchorKind
}

export type PathControlKind = 'cubic-first' | 'cubic-second' | 'quadratic'

export interface PathControlHandle {
  commandIndex: number
  kind: PathControlKind
  x: number
  y: number
  anchorX: number
  anchorY: number
}

interface TrackingState {
  x: number
  y: number
  startX: number
  startY: number
  lastCubic: Point | null
  lastQuadratic: Point | null
}

export function getPathAnchorNodes(commands: PathCommand[]): PathAnchorNode[] {
  const nodes: PathAnchorNode[] = []
  const state = createState()

  commands.forEach((command, commandIndex) => {
    switch (command.type) {
      case 'M':
        nodes.push({
          commandIndex,
          x: command.x,
          y: command.y,
          kind: 'M',
        })
        state.x = command.x
        state.y = command.y
        state.startX = command.x
        state.startY = command.y
        resetControls(state)
        break
      case 'L':
        nodes.push({
          commandIndex,
          x: command.x,
          y: command.y,
          kind: 'L',
        })
        state.x = command.x
        state.y = command.y
        resetControls(state)
        break
      case 'H':
        nodes.push({
          commandIndex,
          x: command.x,
          y: state.y,
          kind: 'H',
        })
        state.x = command.x
        resetControls(state)
        break
      case 'V':
        nodes.push({
          commandIndex,
          x: state.x,
          y: command.y,
          kind: 'V',
        })
        state.y = command.y
        resetControls(state)
        break
      case 'C':
        nodes.push({
          commandIndex,
          x: command.x,
          y: command.y,
          kind: 'C',
        })
        state.x = command.x
        state.y = command.y
        state.lastCubic = { x: command.x2, y: command.y2 }
        state.lastQuadratic = null
        break
      case 'S':
        nodes.push({
          commandIndex,
          x: command.x,
          y: command.y,
          kind: 'S',
        })
        state.x = command.x
        state.y = command.y
        state.lastCubic = { x: command.x2, y: command.y2 }
        state.lastQuadratic = null
        break
      case 'Q':
        nodes.push({
          commandIndex,
          x: command.x,
          y: command.y,
          kind: 'Q',
        })
        state.x = command.x
        state.y = command.y
        state.lastQuadratic = { x: command.x1, y: command.y1 }
        state.lastCubic = null
        break
      case 'T': {
        nodes.push({
          commandIndex,
          x: command.x,
          y: command.y,
          kind: 'T',
        })
        const reflected = state.lastQuadratic
          ? { x: 2 * state.x - state.lastQuadratic.x, y: 2 * state.y - state.lastQuadratic.y }
          : { x: state.x, y: state.y }
        state.x = command.x
        state.y = command.y
        state.lastQuadratic = reflected
        state.lastCubic = null
        break
      }
      case 'A':
        nodes.push({
          commandIndex,
          x: command.x,
          y: command.y,
          kind: 'A',
        })
        state.x = command.x
        state.y = command.y
        resetControls(state)
        break
      case 'Z':
        state.x = state.startX
        state.y = state.startY
        resetControls(state)
        break
    }
  })

  return nodes
}

export function getPathControlHandles(commands: PathCommand[]): PathControlHandle[] {
  const handles: PathControlHandle[] = []
  const state = createState()

  commands.forEach((command, commandIndex) => {
    switch (command.type) {
      case 'M':
        state.x = command.x
        state.y = command.y
        state.startX = command.x
        state.startY = command.y
        resetControls(state)
        break
      case 'L':
        state.x = command.x
        state.y = command.y
        resetControls(state)
        break
      case 'H':
        state.x = command.x
        resetControls(state)
        break
      case 'V':
        state.y = command.y
        resetControls(state)
        break
      case 'C':
        handles.push(
          {
            commandIndex,
            kind: 'cubic-first',
            x: command.x1,
            y: command.y1,
            anchorX: state.x,
            anchorY: state.y,
          },
          {
            commandIndex,
            kind: 'cubic-second',
            x: command.x2,
            y: command.y2,
            anchorX: command.x,
            anchorY: command.y,
          },
        )
        state.x = command.x
        state.y = command.y
        state.lastCubic = { x: command.x2, y: command.y2 }
        state.lastQuadratic = null
        break
      case 'S':
        handles.push({
          commandIndex,
          kind: 'cubic-second',
          x: command.x2,
          y: command.y2,
          anchorX: command.x,
          anchorY: command.y,
        })
        state.x = command.x
        state.y = command.y
        state.lastCubic = { x: command.x2, y: command.y2 }
        state.lastQuadratic = null
        break
      case 'Q':
        handles.push({
          commandIndex,
          kind: 'quadratic',
          x: command.x1,
          y: command.y1,
          anchorX: state.x,
          anchorY: state.y,
        })
        state.x = command.x
        state.y = command.y
        state.lastQuadratic = { x: command.x1, y: command.y1 }
        state.lastCubic = null
        break
      case 'T': {
        const reflected = state.lastQuadratic
          ? { x: 2 * state.x - state.lastQuadratic.x, y: 2 * state.y - state.lastQuadratic.y }
          : { x: state.x, y: state.y }
        state.x = command.x
        state.y = command.y
        state.lastQuadratic = reflected
        state.lastCubic = null
        break
      }
      case 'A':
        state.x = command.x
        state.y = command.y
        resetControls(state)
        break
      case 'Z':
        state.x = state.startX
        state.y = state.startY
        resetControls(state)
        break
    }
  })

  return handles
}

export function movePathAnchor(commands: PathCommand[], commandIndex: number, x: number, y: number): PathCommand[] {
  const next = commands.map(command => ({ ...command }))
  const command = next[commandIndex]
  if (!command || command.type === 'Z')
    return next

  switch (command.type) {
    case 'H':
    case 'V':
      next[commandIndex] = { type: 'L', x, y }
      break
    default:
      next[commandIndex] = { ...command, x, y } as PathCommand
      break
  }
  return next
}

export function movePathControl(
  commands: PathCommand[],
  commandIndex: number,
  kind: PathControlKind,
  x: number,
  y: number,
): PathCommand[] {
  const next = commands.map(command => ({ ...command }))
  const command = next[commandIndex]
  if (!command)
    return next

  if (command.type === 'C') {
    if (kind === 'cubic-first')
      next[commandIndex] = { ...command, x1: x, y1: y }
    else if (kind === 'cubic-second')
      next[commandIndex] = { ...command, x2: x, y2: y }
  }
  else if (command.type === 'S' && kind === 'cubic-second') {
    next[commandIndex] = { ...command, x2: x, y2: y }
  }
  else if (command.type === 'Q' && kind === 'quadratic') {
    next[commandIndex] = { ...command, x1: x, y1: y }
  }
  return next
}

export function splitPathSegmentAt(commands: PathCommand[], segmentIndex: number, t: number): PathCommand[] | null {
  const command = commands[segmentIndex]
  if (!command || !Number.isFinite(t) || t <= 0 || t >= 1)
    return null

  const state = createState()
  for (let i = 0; i < segmentIndex; i++)
    advanceState(state, commands[i]!)

  const before = commands.slice(0, segmentIndex)
  const after = commands.slice(segmentIndex + 1)
  const p0 = { x: state.x, y: state.y }

  switch (command.type) {
    case 'M':
      return null
    case 'Z': {
      const p1 = { x: state.startX, y: state.startY }
      if (samePoint(p0, p1))
        return null
      return [
        ...before,
        {
          type: 'L',
          ...lerpPoint(p0, p1, t),
        },
        command,
        ...after,
      ]
    }
    case 'L': {
      const p1 = { x: command.x, y: command.y }
      return [
        ...before,
        {
          type: 'L',
          ...lerpPoint(p0, p1, t),
        },
        { type: 'L', ...p1 },
        ...after,
      ]
    }
    case 'H': {
      const splitX = p0.x + (command.x - p0.x) * t
      return [
        ...before,
        { type: 'H', x: splitX },
        command,
        ...after,
      ]
    }
    case 'V': {
      const splitY = p0.y + (command.y - p0.y) * t
      return [
        ...before,
        { type: 'V', y: splitY },
        command,
        ...after,
      ]
    }
    case 'C': {
      const [first, second] = splitCubic(p0, { x: command.x1, y: command.y1 }, { x: command.x2, y: command.y2 }, { x: command.x, y: command.y }, t)
      return [
        ...before,
        first,
        second,
        ...after,
      ]
    }
    case 'S': {
      const control1 = state.lastCubic
        ? { x: 2 * p0.x - state.lastCubic.x, y: 2 * p0.y - state.lastCubic.y }
        : p0
      const [first, second] = splitCubic(p0, control1, { x: command.x2, y: command.y2 }, { x: command.x, y: command.y }, t)
      return [
        ...before,
        first,
        second,
        ...after,
      ]
    }
    case 'Q': {
      const [first, second] = splitQuadratic(p0, { x: command.x1, y: command.y1 }, { x: command.x, y: command.y }, t)
      return [
        ...before,
        first,
        second,
        ...after,
      ]
    }
    case 'T': {
      const control = state.lastQuadratic
        ? { x: 2 * p0.x - state.lastQuadratic.x, y: 2 * p0.y - state.lastQuadratic.y }
        : p0
      const [first, second] = splitQuadratic(p0, control, { x: command.x, y: command.y }, t)
      return [
        ...before,
        first,
        second,
        ...after,
      ]
    }
    case 'A': {
      const params = endpointToCenterParameters(p0.x, p0.y, command)
      if (!params) {
        const p1 = { x: command.x, y: command.y }
        return [
          ...before,
          {
            type: 'L',
            ...lerpPoint(p0, p1, t),
          },
          { type: 'L', ...p1 },
          ...after,
        ]
      }
      const angle = params.theta1 + params.deltaTheta * t
      const cosPhi = Math.cos(params.phi)
      const sinPhi = Math.sin(params.phi)
      const cosAngle = Math.cos(angle)
      const sinAngle = Math.sin(angle)
      const mid = {
        x: params.cx + params.rx * cosPhi * cosAngle - params.ry * sinPhi * sinAngle,
        y: params.cy + params.rx * sinPhi * cosAngle + params.ry * cosPhi * sinAngle,
      }
      const rotation = (params.phi * 180) / Math.PI
      const first: SvgArcCommand = {
        type: 'A',
        rx: params.rx,
        ry: params.ry,
        rotation,
        largeArc: Math.abs(params.deltaTheta * t) > Math.PI,
        sweep: command.sweep,
        x: mid.x,
        y: mid.y,
      }
      const second: SvgArcCommand = {
        type: 'A',
        rx: params.rx,
        ry: params.ry,
        rotation,
        largeArc: Math.abs(params.deltaTheta * (1 - t)) > Math.PI,
        sweep: command.sweep,
        x: command.x,
        y: command.y,
      }
      return [
        ...before,
        first,
        second,
        ...after,
      ]
    }
  }
}

export function deletePathNode(commands: PathCommand[], commandIndex: number): PathCommand[] | null {
  const nodes = getPathAnchorNodes(commands)
  const node = nodes.find(item => item.commandIndex === commandIndex)
  if (!node || node.kind === 'M' || nodes.length <= 2)
    return null
  return commands.filter((_, index) => index !== commandIndex)
}

export function findInsertableSegment(commands: PathCommand[], afterCommandIndex: number | null = null): number | null {
  const start = afterCommandIndex === null
    ? 0
    : afterCommandIndex + 1
  for (let i = start; i < commands.length; i++) {
    const command = commands[i]!
    if (command.type !== 'M' && command.type !== 'Z')
      return i
  }
  if (start > 0) {
    for (let i = 0; i < start && i < commands.length; i++) {
      const command = commands[i]!
      if (command.type !== 'M' && command.type !== 'Z')
        return i
    }
  }
  for (let i = 0; i < commands.length; i++) {
    if (commands[i]!.type === 'Z')
      return i
  }
  return null
}

export function simplifyPathCommands(
  commands: PathCommand[],
  tolerance: number = 0.5,
  options: SimplifyPathOptions = {},
): PathCommand[] {
  return simplifySvgPathCommands(commands, tolerance, options)
}

function createState(): TrackingState {
  return {
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    lastCubic: null,
    lastQuadratic: null,
  }
}

function resetControls(state: TrackingState): void {
  state.lastCubic = null
  state.lastQuadratic = null
}

function advanceState(state: TrackingState, command: PathCommand): void {
  switch (command.type) {
    case 'M':
      state.x = command.x
      state.y = command.y
      state.startX = command.x
      state.startY = command.y
      resetControls(state)
      break
    case 'L':
      state.x = command.x
      state.y = command.y
      resetControls(state)
      break
    case 'H':
      state.x = command.x
      resetControls(state)
      break
    case 'V':
      state.y = command.y
      resetControls(state)
      break
    case 'C':
      state.x = command.x
      state.y = command.y
      state.lastCubic = { x: command.x2, y: command.y2 }
      state.lastQuadratic = null
      break
    case 'S':
      state.x = command.x
      state.y = command.y
      state.lastCubic = { x: command.x2, y: command.y2 }
      state.lastQuadratic = null
      break
    case 'Q':
      state.x = command.x
      state.y = command.y
      state.lastQuadratic = { x: command.x1, y: command.y1 }
      state.lastCubic = null
      break
    case 'T': {
      const reflected = state.lastQuadratic
        ? { x: 2 * state.x - state.lastQuadratic.x, y: 2 * state.y - state.lastQuadratic.y }
        : { x: state.x, y: state.y }
      state.x = command.x
      state.y = command.y
      state.lastQuadratic = reflected
      state.lastCubic = null
      break
    }
    case 'A':
      state.x = command.x
      state.y = command.y
      resetControls(state)
      break
    case 'Z':
      state.x = state.startX
      state.y = state.startY
      resetControls(state)
      break
  }
}

function splitCubic(p0: Point, p1: Point, p2: Point, p3: Point, t: number): [PathCommand, PathCommand] {
  const q0 = lerpPoint(p0, p1, t)
  const q1 = lerpPoint(p1, p2, t)
  const q2 = lerpPoint(p2, p3, t)
  const r0 = lerpPoint(q0, q1, t)
  const r1 = lerpPoint(q1, q2, t)
  const split = lerpPoint(r0, r1, t)
  return [
    {
      type: 'C',
      x1: q0.x,
      y1: q0.y,
      x2: r0.x,
      y2: r0.y,
      x: split.x,
      y: split.y,
    },
    {
      type: 'C',
      x1: r1.x,
      y1: r1.y,
      x2: q2.x,
      y2: q2.y,
      x: p3.x,
      y: p3.y,
    },
  ]
}

function splitQuadratic(p0: Point, p1: Point, p2: Point, t: number): [PathCommand, PathCommand] {
  const q0 = lerpPoint(p0, p1, t)
  const q1 = lerpPoint(p1, p2, t)
  const split = lerpPoint(q0, q1, t)
  return [
    {
      type: 'Q',
      x1: q0.x,
      y1: q0.y,
      x: split.x,
      y: split.y,
    },
    {
      type: 'Q',
      x1: q1.x,
      y1: q1.y,
      x: p2.x,
      y: p2.y,
    },
  ]
}

function lerpPoint(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

function samePoint(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9
}
