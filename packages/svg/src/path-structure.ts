import type { PathCommand } from './path.ts'
import { endpointToCenterParameters, parsePathData } from './path.ts'

export type PathNodeKind = 'M' | 'L' | 'H' | 'V' | 'C' | 'S' | 'Q' | 'T' | 'A'
export type PathSegmentKind = 'L' | 'H' | 'V' | 'C' | 'S' | 'Q' | 'T' | 'A' | 'Z'
export type PathHandleSide = 'first' | 'second' | 'quadratic'

export interface PathPoint {
  x: number
  y: number
}

/** Control handle attached to a node or segment; `implicit` marks S/T reflected controls. */
export interface PathHandle extends PathPoint {
  commandIndex: number
  side: PathHandleSide
  implicit: boolean
}

export interface PathNode extends PathPoint {
  /** Command index that produces this node endpoint (`Z` never creates a node). */
  commandIndex: number
  kind: PathNodeKind
  subpathIndex: number
  nodeIndex: number
  /** Control handle attached to the incoming segment endpoint, if any. */
  incoming: PathHandle | null
  /** Control handle attached to the outgoing segment start, if any. */
  outgoing: PathHandle | null
}

export interface PathSegment {
  commandIndex: number
  kind: PathSegmentKind
  subpathIndex: number
  segmentIndex: number
  from: PathPoint
  to: PathPoint
  /** Controls along the segment from start to end (C/S: 2, Q/T: 1, L/H/V/A/Z: 0). */
  controls: PathHandle[]
  /** True for the closing segment produced by `Z`. */
  closing: boolean
}

export interface PathSubpath {
  index: number
  startCommandIndex: number
  closed: boolean
  nodes: PathNode[]
  segments: PathSegment[]
}

export interface PathStructure {
  subpaths: PathSubpath[]
  /** Flattened nodes in command order. */
  nodes: PathNode[]
  /** Flattened segments in command order. */
  segments: PathSegment[]
}

interface TrackingState {
  x: number
  y: number
  startX: number
  startY: number
  lastCubic: PathPoint | null
  lastQuadratic: PathPoint | null
}

/** Parses path commands into a read-only structure of subpaths, nodes, segments and controls. */
export function parsePathStructure(commands: readonly PathCommand[]): PathStructure {
  const subpaths: PathSubpath[] = []
  const state: TrackingState = {
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    lastCubic: null,
    lastQuadratic: null,
  }
  let current: PathSubpath | null = null

  const ensureCurrent = (commandIndex: number): PathSubpath => {
    if (current)
      return current
    current = {
      index: subpaths.length,
      startCommandIndex: commandIndex,
      closed: false,
      nodes: [
        {
          commandIndex,
          x: state.x,
          y: state.y,
          kind: 'M',
          subpathIndex: subpaths.length,
          nodeIndex: 0,
          incoming: null,
          outgoing: null,
        },
      ],
      segments: [],
    }
    subpaths.push(current)
    state.startX = state.x
    state.startY = state.y
    return current
  }

  commands.forEach((command, commandIndex) => {
    if (command.type === 'M') {
      current = {
        index: subpaths.length,
        startCommandIndex: commandIndex,
        closed: false,
        nodes: [
          {
            commandIndex,
            x: command.x,
            y: command.y,
            kind: 'M',
            subpathIndex: subpaths.length,
            nodeIndex: 0,
            incoming: null,
            outgoing: null,
          },
        ],
        segments: [],
      }
      subpaths.push(current)
      state.x = command.x
      state.y = command.y
      state.startX = command.x
      state.startY = command.y
      resetControls(state)
      return
    }

    if (command.type === 'Z') {
      const subpath = current ?? ensureCurrent(commandIndex)
      const closingFrom = { x: state.x, y: state.y }
      const closingTo = { x: state.startX, y: state.startY }
      subpath.segments.push({
        commandIndex,
        kind: 'Z',
        subpathIndex: subpath.index,
        segmentIndex: subpath.segments.length,
        from: closingFrom,
        to: closingTo,
        controls: [],
        closing: true,
      })
      subpath.closed = true
      current = null
      state.x = state.startX
      state.y = state.startY
      resetControls(state)
      return
    }

    const subpath = current ?? ensureCurrent(commandIndex)
    const from: PathPoint = { x: state.x, y: state.y }
    const controls: PathHandle[] = []
    let to: PathPoint
    let lastCubic: PathPoint | null = null
    let lastQuadratic: PathPoint | null = null

    switch (command.type) {
      case 'L':
        to = { x: command.x, y: command.y }
        break
      case 'H':
        to = { x: command.x, y: state.y }
        break
      case 'V':
        to = { x: state.x, y: command.y }
        break
      case 'C': {
        controls.push(
          {
            x: command.x1,
            y: command.y1,
            commandIndex,
            side: 'first',
            implicit: false,
          },
          {
            x: command.x2,
            y: command.y2,
            commandIndex,
            side: 'second',
            implicit: false,
          },
        )
        lastCubic = { x: command.x2, y: command.y2 }
        to = { x: command.x, y: command.y }
        break
      }
      case 'S': {
        const reflection = state.lastCubic
          ? reflectPoint(state.lastCubic, from)
          : from
        controls.push(
          {
            x: reflection.x,
            y: reflection.y,
            commandIndex,
            side: 'first',
            implicit: true,
          },
          {
            x: command.x2,
            y: command.y2,
            commandIndex,
            side: 'second',
            implicit: false,
          },
        )
        lastCubic = { x: command.x2, y: command.y2 }
        to = { x: command.x, y: command.y }
        break
      }
      case 'Q': {
        const control: PathPoint = { x: command.x1, y: command.y1 }
        controls.push({
          ...control,
          commandIndex,
          side: 'quadratic',
          implicit: false,
        })
        lastQuadratic = control
        to = { x: command.x, y: command.y }
        break
      }
      case 'T': {
        const control = state.lastQuadratic
          ? reflectPoint(state.lastQuadratic, from)
          : from
        controls.push({
          ...control,
          commandIndex,
          side: 'quadratic',
          implicit: true,
        })
        lastQuadratic = control
        to = { x: command.x, y: command.y }
        break
      }
      case 'A':
        to = { x: command.x, y: command.y }
        break
    }

    const segment: PathSegment = {
      commandIndex,
      kind: command.type,
      subpathIndex: subpath.index,
      segmentIndex: subpath.segments.length,
      from,
      to,
      controls,
      closing: false,
    }
    subpath.segments.push(segment)

    const previousNode = subpath.nodes[subpath.nodes.length - 1]
    if (previousNode && controls.length > 0)
      previousNode.outgoing = controls[0]!

    subpath.nodes.push({
      commandIndex,
      x: to.x,
      y: to.y,
      kind: command.type,
      subpathIndex: subpath.index,
      nodeIndex: subpath.nodes.length,
      incoming: controls.length > 0
        ? controls[controls.length - 1]!
        : null,
      outgoing: null,
    })

    state.x = to.x
    state.y = to.y
    state.lastCubic = lastCubic
    state.lastQuadratic = lastQuadratic
  })

  return {
    subpaths,
    nodes: subpaths.flatMap(subpath => subpath.nodes),
    segments: subpaths.flatMap(subpath => subpath.segments),
  }
}

/** Convenience wrapper that parses path data before building the structure. */
export function parsePathStructureData(d: string): PathStructure {
  return parsePathStructure(parsePathData(d))
}

function reflectPoint(point: PathPoint, around: PathPoint): PathPoint {
  return {
    x: 2 * around.x - point.x,
    y: 2 * around.y - point.y,
  }
}

function resetControls(state: TrackingState): void {
  state.lastCubic = null
  state.lastQuadratic = null
}

/** Evaluates a point along one structured segment at parameter `t` in [0, 1]. */
export function samplePathSegmentPoint(
  segment: PathSegment,
  command: PathCommand | undefined,
  t: number,
): PathPoint {
  const clamped = Math.max(0, Math.min(1, t))
  switch (segment.kind) {
    case 'L':
    case 'H':
    case 'V':
    case 'Z':
      return lerpPoint(segment.from, segment.to, clamped)
    case 'C':
    case 'S': {
      const first = segment.controls[0] ?? segment.from
      const second = segment.controls[1] ?? segment.to
      return cubicPoint(segment.from, first, second, segment.to, clamped)
    }
    case 'Q':
    case 'T': {
      const control = segment.controls[0] ?? segment.from
      return quadraticPoint(segment.from, control, segment.to, clamped)
    }
    case 'A': {
      if (!command || command.type !== 'A')
        return lerpPoint(segment.from, segment.to, clamped)
      const params = endpointToCenterParameters(segment.from.x, segment.from.y, command)
      if (!params)
        return lerpPoint(segment.from, segment.to, clamped)
      const angle = params.theta1 + params.deltaTheta * clamped
      const cosPhi = Math.cos(params.phi)
      const sinPhi = Math.sin(params.phi)
      const cosAngle = Math.cos(angle)
      const sinAngle = Math.sin(angle)
      return {
        x: params.cx + params.rx * cosPhi * cosAngle - params.ry * sinPhi * sinAngle,
        y: params.cy + params.rx * sinPhi * cosAngle + params.ry * cosPhi * sinAngle,
      }
    }
  }
}

function cubicPoint(p0: PathPoint, p1: PathPoint, p2: PathPoint, p3: PathPoint, t: number): PathPoint {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  }
}

function quadraticPoint(p0: PathPoint, p1: PathPoint, p2: PathPoint, t: number): PathPoint {
  const u = 1 - t
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  }
}

function lerpPoint(a: PathPoint, b: PathPoint, t: number): PathPoint {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  }
}
