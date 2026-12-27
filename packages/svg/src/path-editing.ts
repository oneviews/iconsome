import type { Point } from './matrix.ts'
import type { PathNode, PathPoint, PathSegment, PathStructure } from './path-structure.ts'
import type { PathCommand, SvgArcCommand } from './path.ts'
import { translateMatrix } from './matrix.ts'
import { parsePathStructure, samplePathSegmentPoint } from './path-structure.ts'
import { endpointToCenterParameters, parsePathData, transformPathCommands } from './path.ts'

export type NodeAlignMode = 'left' | 'center-x' | 'right' | 'top' | 'middle' | 'bottom'
export type SegmentControlSide = 'first' | 'second' | 'quadratic'

export interface ClosestPathSegment {
  commandIndex: number
  segmentIndex: number
  t: number
  distance: number
}

export interface ArcParametersUpdate {
  rx?: number
  ry?: number
  rotation?: number
  largeArc?: boolean
  sweep?: boolean
}

interface LocatedNode {
  node: PathNode
  nodeIndex: number
  subpathIndex: number
  subpath: PathStructure['subpaths'][number]
}

const EPSILON = 1e-6

/** Translates one or more anchor nodes, moving their attached explicit control handles with them. */
export function movePathNodes(
  commands: readonly PathCommand[],
  nodeCommandIndices: readonly number[],
  dx: number,
  dy: number,
): PathCommand[] {
  const next = commands.map(command => ({ ...command })) as PathCommand[]
  if (next.length === 0 || !Number.isFinite(dx) || !Number.isFinite(dy))
    return next
  const indices = new Set(nodeCommandIndices)
  const structure = parsePathStructure(commands)
  const handleShifts = new Map<string, { dx: number, dy: number, side: SegmentControlSide }>()
  const addHandle = (handle: PathNode['incoming']): void => {
    if (!handle || handle.implicit)
      return
    const key = `${handle.commandIndex}:${handle.side}`
    if (!handleShifts.has(key))
      handleShifts.set(key, { dx, dy, side: handle.side })
  }
  for (const node of structure.nodes) {
    if (!indices.has(node.commandIndex))
      continue
    addHandle(node.incoming)
    addHandle(node.outgoing)
  }

  for (const index of indices) {
    const command = next[index]
    const node = structure.nodes.find(item => item.commandIndex === index)
    if (!command || !node || command.type === 'Z')
      continue
    switch (command.type) {
      case 'H': {
        const nextX = command.x + dx
        const nextY = node.y + dy
        next[index] = dy === 0
          ? { type: 'H', x: nextX }
          : { type: 'L', x: nextX, y: nextY }
        break
      }
      case 'V': {
        const nextX = node.x + dx
        const nextY = command.y + dy
        next[index] = dx === 0
          ? { type: 'V', y: nextY }
          : { type: 'L', x: nextX, y: nextY }
        break
      }
      default:
        next[index] = { ...command, x: command.x + dx, y: command.y + dy } as PathCommand
        break
    }
  }

  for (const [key, shift] of handleShifts) {
    const separator = key.indexOf(':')
    const commandIndex = Number(key.slice(0, separator))
    const command = next[commandIndex]
    if (!command)
      continue
    if (command.type === 'C') {
      if (shift.side === 'first') {
        command.x1 += shift.dx
        command.y1 += shift.dy
      }
      else if (shift.side === 'second') {
        command.x2 += shift.dx
        command.y2 += shift.dy
      }
    }
    else if (command.type === 'S' && shift.side === 'second') {
      command.x2 += shift.dx
      command.y2 += shift.dy
    }
    else if (command.type === 'Q' && shift.side === 'quadratic') {
      command.x1 += shift.dx
      command.y1 += shift.dy
    }
  }
  return next
}

/** Aligns selected anchor nodes within their own selection bounds without changing control lengths. */
export function alignPathNodes(
  commands: readonly PathCommand[],
  nodeCommandIndices: readonly number[],
  mode: NodeAlignMode,
): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  const nodes: PathNode[] = []
  for (const index of new Set(nodeCommandIndices)) {
    const node = structure.nodes.find(item => item.commandIndex === index)
    if (node)
      nodes.push(node)
  }
  if (nodes.length === 0)
    return null
  const xs = nodes.map(node => node.x)
  const ys = nodes.map(node => node.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2
  let next: PathCommand[] = commands.map(command => ({ ...command })) as PathCommand[]
  for (const node of nodes) {
    let dx = 0
    let dy = 0
    switch (mode) {
      case 'left':
        dx = minX - node.x
        break
      case 'center-x':
        dx = centerX - node.x
        break
      case 'right':
        dx = maxX - node.x
        break
      case 'top':
        dy = minY - node.y
        break
      case 'middle':
        dy = centerY - node.y
        break
      case 'bottom':
        dy = maxY - node.y
        break
    }
    if (Math.abs(dx) < EPSILON && Math.abs(dy) < EPSILON)
      continue
    next = movePathNodes(next, [node.commandIndex], dx, dy)
  }
  return next
}

/** Removes one or more anchor nodes while keeping at least two nodes in total. */
export function deletePathNodes(commands: readonly PathCommand[], nodeCommandIndices: readonly number[]): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  const deletable = new Set<number>()
  for (const index of new Set(nodeCommandIndices)) {
    const node = structure.nodes.find(item => item.commandIndex === index)
    if (node && node.kind !== 'M')
      deletable.add(index)
  }
  if (deletable.size === 0)
    return null
  if (structure.nodes.length - deletable.size < 2)
    return null
  return commands
    .filter((_, index) => !deletable.has(index))
    .map(command => ({ ...command })) as PathCommand[]
}

/** Converts a line or curve segment into cubic bezier command(s), preserving endpoints and controls. */
export function convertSegmentToCubic(commands: readonly PathCommand[], commandIndex: number): PathCommand[] | null {
  const command = commands[commandIndex]
  if (!command || command.type === 'M' || command.type === 'Z')
    return null
  const structure = parsePathStructure(commands)
  const segment = structure.segments.find(item => item.commandIndex === commandIndex)
  if (!segment)
    return null
  if (command.type === 'A') {
    const cubics = arcCommandToCubics(segment.from, command)
    return replaceRange(commands, commandIndex, commandIndex + 1, cubics)
  }
  const cubic = segmentAsSingleCubic(segment, command)
  if (!cubic)
    return null
  return replaceRange(commands, commandIndex, commandIndex + 1, [cubic])
}

/** Replaces a curve/line segment with a straight line to the same endpoint. */
export function convertSegmentToLine(commands: readonly PathCommand[], commandIndex: number): PathCommand[] | null {
  const command = commands[commandIndex]
  if (!command || command.type === 'M' || command.type === 'Z')
    return null
  const structure = parsePathStructure(commands)
  const segment = structure.segments.find(item => item.commandIndex === commandIndex)
  if (!segment)
    return null
  return replaceRange(commands, commandIndex, commandIndex + 1, [
    {
      type: 'L',
      x: segment.to.x,
      y: segment.to.y,
    },
  ])
}

/** Replaces an arc command with one or more cubic bezier commands (<= 90° pieces). */
export function convertArcToCubics(commands: readonly PathCommand[], commandIndex: number): PathCommand[] | null {
  const command = commands[commandIndex]
  if (!command || command.type !== 'A')
    return null
  const structure = parsePathStructure(commands)
  const segment = structure.segments.find(item => item.commandIndex === commandIndex)
  if (!segment)
    return null
  return replaceRange(commands, commandIndex, commandIndex + 1, arcCommandToCubics(segment.from, command))
}

/** Updates arc parameters (radii, rotation, flags) of an existing arc command. */
export function updateArcParameters(
  commands: readonly PathCommand[],
  commandIndex: number,
  update: ArcParametersUpdate,
): PathCommand[] | null {
  const command = commands[commandIndex]
  if (!command || command.type !== 'A')
    return null
  const rx = update.rx ?? command.rx
  const ry = update.ry ?? command.ry
  const rotation = update.rotation ?? command.rotation
  if (![rx, ry, rotation].every(Number.isFinite) || rx < 0 || ry < 0)
    return null
  const next = commands.map(item => ({ ...item })) as PathCommand[]
  next[commandIndex] = {
    ...command,
    rx,
    ry,
    rotation,
    largeArc: update.largeArc ?? command.largeArc,
    sweep: update.sweep ?? command.sweep,
  }
  return next
}

/** Returns whether the node has two collinear opposite control handles (a smooth node). */
export function isNodeSmooth(commands: readonly PathCommand[], nodeCommandIndex: number): boolean {
  const located = locateNode(parsePathStructure(commands), nodeCommandIndex)
  if (!located)
    return false
  const { node } = located
  const incoming = node.incoming
  const outgoing = node.outgoing
  if (!incoming || !outgoing)
    return false
  const inX = incoming.x - node.x
  const inY = incoming.y - node.y
  const outX = outgoing.x - node.x
  const outY = outgoing.y - node.y
  const inLength = Math.hypot(inX, inY)
  const outLength = Math.hypot(outX, outY)
  if (inLength < EPSILON || outLength < EPSILON)
    return false
  const cross = inX * outY - inY * outX
  const dot = inX * outX + inY * outY
  return Math.abs(cross) <= EPSILON * inLength * outLength && dot < 0
}

/** Makes a node smooth by converting adjacent segments to cubics and aligning their handles. */
export function setNodeSmooth(commands: readonly PathCommand[], nodeCommandIndex: number): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  const located = locateNode(structure, nodeCommandIndex)
  if (!located)
    return null
  const { node, nodeIndex, subpath } = located
  if (nodeIndex <= 0 || nodeIndex >= subpath.nodes.length - 1)
    return null
  const incomingSegment = subpath.segments[nodeIndex - 1]
  const outgoingSegment = subpath.segments[nodeIndex]
  if (!incomingSegment || !outgoingSegment || incomingSegment.kind === 'Z' || outgoingSegment.kind === 'Z')
    return null
  if (incomingSegment.kind === 'A' || outgoingSegment.kind === 'A')
    return null
  const incomingCommand = commands[incomingSegment.commandIndex]
  const outgoingCommand = commands[outgoingSegment.commandIndex]
  if (!incomingCommand || !outgoingCommand)
    return null
  const incomingCubic = segmentAsSingleCubic(incomingSegment, incomingCommand)
  const outgoingCubic = segmentAsSingleCubic(outgoingSegment, outgoingCommand)
  if (!incomingCubic || !outgoingCubic)
    return null

  const previousAnchor = subpath.nodes[nodeIndex - 1]!
  const nextAnchor = subpath.nodes[nodeIndex + 1]!
  const existingInX = incomingCubic.x2 - node.x
  const existingInY = incomingCubic.y2 - node.y
  const existingOutX = outgoingCubic.x1 - node.x
  const existingOutY = outgoingCubic.y1 - node.y
  const incomingLength = Math.hypot(existingInX, existingInY)
  const outgoingLength = Math.hypot(existingOutX, existingOutY)
  const fallbackInLength = Math.hypot(node.x - previousAnchor.x, node.y - previousAnchor.y) / 3
  const fallbackOutLength = Math.hypot(nextAnchor.x - node.x, nextAnchor.y - node.y) / 3
  const inLength = incomingLength > EPSILON
    ? incomingLength
    : Math.max(fallbackInLength, 0.5)
  const outLength = outgoingLength > EPSILON
    ? outgoingLength
    : Math.max(fallbackOutLength, 0.5)

  let dirX = 0
  let dirY = 0
  if (incomingLength > EPSILON)
    dirX -= existingInX / incomingLength
  if (outgoingLength > EPSILON)
    dirX += existingOutX / outgoingLength
  if (incomingLength > EPSILON)
    dirY -= existingInY / incomingLength
  if (outgoingLength > EPSILON)
    dirY += existingOutY / outgoingLength
  let dirLength = Math.hypot(dirX, dirY)
  if (dirLength < EPSILON) {
    dirX = nextAnchor.x - previousAnchor.x
    dirY = nextAnchor.y - previousAnchor.y
    dirLength = Math.hypot(dirX, dirY)
  }
  if (dirLength < EPSILON) {
    dirX = nextAnchor.x - node.x
    dirY = nextAnchor.y - node.y
    dirLength = Math.hypot(dirX, dirY)
  }
  if (dirLength < EPSILON) {
    dirX = 1
    dirY = 0
    dirLength = 1
  }
  const unitX = dirX / dirLength
  const unitY = dirY / dirLength

  const next = commands.map(command => ({ ...command })) as PathCommand[]
  next[incomingSegment.commandIndex] = {
    ...incomingCubic,
    x2: node.x - unitX * inLength,
    y2: node.y - unitY * inLength,
  }
  next[outgoingSegment.commandIndex] = {
    ...outgoingCubic,
    x1: node.x + unitX * outLength,
    y1: node.y + unitY * outLength,
  }
  return next
}

/** Breaks node smoothness by collapsing its outgoing cubic handle onto the anchor. */
export function setNodeCorner(commands: readonly PathCommand[], nodeCommandIndex: number): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  const located = locateNode(structure, nodeCommandIndex)
  if (!located)
    return null
  const { node, nodeIndex, subpath } = located
  if (nodeIndex < 0 || nodeIndex >= subpath.segments.length)
    return null
  const outgoingSegment = subpath.segments[nodeIndex]
  if (!outgoingSegment || (outgoingSegment.kind !== 'C' && outgoingSegment.kind !== 'S'))
    return commands.map(command => ({ ...command })) as PathCommand[]
  const command = commands[outgoingSegment.commandIndex]
  if (!command)
    return null
  const cubic = segmentAsSingleCubic(outgoingSegment, command)
  if (!cubic)
    return null
  const next = commands.map(item => ({ ...item })) as PathCommand[]
  next[outgoingSegment.commandIndex] = {
    ...cubic,
    x1: node.x,
    y1: node.y,
  }
  return next
}

/**
 * Moves a control handle to an absolute point; when `mirror` is true and an opposite
 * cubic handle exists on the same node, it is rotated to stay collinear while keeping its length.
 */
export function moveControlHandle(
  commands: readonly PathCommand[],
  commandIndex: number,
  side: SegmentControlSide,
  x: number,
  y: number,
  options: { mirror?: boolean } = {},
): PathCommand[] {
  const next = commands.map(command => ({ ...command })) as PathCommand[]
  const command = next[commandIndex]
  if (!command || !Number.isFinite(x) || !Number.isFinite(y))
    return next
  if (command.type === 'C') {
    if (side === 'first') {
      command.x1 = x
      command.y1 = y
    }
    else if (side === 'second') {
      command.x2 = x
      command.y2 = y
    }
  }
  else if (command.type === 'S' && side === 'second') {
    command.x2 = x
    command.y2 = y
  }
  else if (command.type === 'Q' && side === 'quadratic') {
    command.x1 = x
    command.y1 = y
  }
  else {
    return next
  }
  if (!options.mirror || side === 'quadratic')
    return next

  const structure = parsePathStructure(commands)
  const owner = structure.nodes.find((node) => {
    const handle = side === 'first'
      ? node.outgoing
      : node.incoming
    return handle !== null
      && !handle.implicit
      && handle.commandIndex === commandIndex
      && handle.side === side
  })
  if (!owner)
    return next
  const opposite = side === 'first'
    ? owner.incoming
    : owner.outgoing
  if (!opposite || opposite.implicit || opposite.side === 'quadratic')
    return next
  const oppositeLength = Math.hypot(opposite.x - owner.x, opposite.y - owner.y)
  const vectorX = x - owner.x
  const vectorY = y - owner.y
  const newLength = Math.hypot(vectorX, vectorY)
  if (oppositeLength < EPSILON || newLength < EPSILON)
    return next
  const targetX = owner.x - (vectorX / newLength) * oppositeLength
  const targetY = owner.y - (vectorY / newLength) * oppositeLength
  const oppositeCommand = next[opposite.commandIndex]
  if (!oppositeCommand)
    return next
  if (oppositeCommand.type === 'C') {
    if (opposite.side === 'first') {
      oppositeCommand.x1 = targetX
      oppositeCommand.y1 = targetY
    }
    else if (opposite.side === 'second') {
      oppositeCommand.x2 = targetX
      oppositeCommand.y2 = targetY
    }
  }
  else if (oppositeCommand.type === 'S' && opposite.side === 'second') {
    oppositeCommand.x2 = targetX
    oppositeCommand.y2 = targetY
  }
  return next
}

/** Finds the closest point on any path segment to a world point. */
export function closestPathSegment(commands: readonly PathCommand[], point: Point): ClosestPathSegment | null {
  const structure = parsePathStructure(commands)
  if (structure.segments.length === 0)
    return null
  let best: ClosestPathSegment | null = null
  const samples = 24
  for (const segment of structure.segments) {
    if (segment.kind === 'Z')
      continue
    const command = commands[segment.commandIndex]
    for (let step = 0; step <= samples; step++) {
      const t = step / samples
      const sample = samplePathSegmentPoint(segment, command, t)
      const distance = Math.hypot(sample.x - point.x, sample.y - point.y)
      if (!best || distance < best.distance) {
        best = {
          commandIndex: segment.commandIndex,
          segmentIndex: segment.segmentIndex,
          t,
          distance,
        }
      }
    }
  }
  if (!best)
    return null
  const segment = structure.segments.find(item => item.commandIndex === best!.commandIndex)
  const command = commands[best.commandIndex]
  if (!segment)
    return best
  let low = Math.max(0, best.t - 1 / samples)
  let high = Math.min(1, best.t + 1 / samples)
  for (let iteration = 0; iteration < 12; iteration++) {
    const left = low + (high - low) / 3
    const right = high - (high - low) / 3
    const leftPoint = samplePathSegmentPoint(segment, command, left)
    const rightPoint = samplePathSegmentPoint(segment, command, right)
    const leftDistance = Math.hypot(leftPoint.x - point.x, leftPoint.y - point.y)
    const rightDistance = Math.hypot(rightPoint.x - point.x, rightPoint.y - point.y)
    if (leftDistance < rightDistance)
      high = right
    else
      low = left
  }
  const t = (low + high) / 2
  const sampled = samplePathSegmentPoint(segment, command, t)
  const distance = Math.hypot(sampled.x - point.x, sampled.y - point.y)
  return {
    commandIndex: best.commandIndex,
    segmentIndex: segment.segmentIndex,
    t,
    distance,
  }
}

/** Adds a closing Z command to a subpath if it is currently open. */
export function closeSubpath(commands: readonly PathCommand[], subpathIndex: number): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  const range = subpathRange(structure, commands.length, subpathIndex)
  if (!range)
    return null
  const subpath = structure.subpaths[subpathIndex]!
  if (subpath.closed)
    return commands.map(command => ({ ...command })) as PathCommand[]
  return [
    ...commands.slice(0, range.end + 1).map(command => ({ ...command })),
    { type: 'Z' },
    ...commands.slice(range.end + 1).map(command => ({ ...command })),
  ] as PathCommand[]
}

/** Removes the closing Z command from a subpath if it is closed. */
export function openSubpath(commands: readonly PathCommand[], subpathIndex: number): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  const range = subpathRange(structure, commands.length, subpathIndex)
  if (!range)
    return null
  const subpath = structure.subpaths[subpathIndex]!
  if (!subpath.closed)
    return commands.map(command => ({ ...command })) as PathCommand[]
  const next: PathCommand[] = []
  for (let index = 0; index < commands.length; index++) {
    if (index >= range.start && index <= range.end && commands[index]!.type === 'Z')
      continue
    next.push({ ...commands[index]! })
  }
  return next
}

/** Reverses drawing direction of one subpath while preserving geometry. */
export function reverseSubpath(commands: readonly PathCommand[], subpathIndex: number): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  const range = subpathRange(structure, commands.length, subpathIndex)
  if (!range)
    return null
  const slice = commands.slice(range.start, range.end + 1)
  const reversed = reverseSubpathSlice(slice)
  if (!reversed)
    return null
  return [
    ...commands.slice(0, range.start).map(command => ({ ...command })),
    ...reversed,
    ...commands.slice(range.end + 1).map(command => ({ ...command })),
  ]
}

/** Removes one subpath; returns null when it is the only subpath. */
export function deleteSubpath(commands: readonly PathCommand[], subpathIndex: number): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  if (structure.subpaths.length <= 1)
    return null
  const range = subpathRange(structure, commands.length, subpathIndex)
  if (!range)
    return null
  return [
    ...commands.slice(0, range.start).map(command => ({ ...command })),
    ...commands.slice(range.end + 1).map(command => ({ ...command })),
  ]
}

/** Appends a translated copy of a subpath at the end of the path. */
export function duplicateSubpath(
  commands: readonly PathCommand[],
  subpathIndex: number,
  offset: Point = { x: 0, y: 0 },
): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  const range = subpathRange(structure, commands.length, subpathIndex)
  if (!range)
    return null
  const slice = commands.slice(range.start, range.end + 1).map(command => ({ ...command })) as PathCommand[]
  const translated = Number.isFinite(offset.x) && Number.isFinite(offset.y) && (offset.x !== 0 || offset.y !== 0)
    ? transformPathCommands(slice, translateMatrix(offset.x, offset.y))
    : slice
  return [
    ...commands.map(command => ({ ...command })),
    ...translated,
  ]
}

/**
 * Splits an open subpath at an interior node into two subpaths (sharing the node point).
 * Splitting a closed subpath at a node rotates its start to that node and opens it.
 */
export function splitSubpathAtNode(commands: readonly PathCommand[], nodeCommandIndex: number): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  const located = locateNode(structure, nodeCommandIndex)
  if (!located)
    return null
  const { nodeIndex, subpath } = located
  const subpathIndex = structure.subpaths.indexOf(subpath)
  const range = subpathRange(structure, commands.length, subpathIndex)
  if (!range)
    return null
  if (!subpath.closed) {
    if (nodeIndex <= 0 || nodeIndex >= subpath.nodes.length - 1)
      return null
    const outgoing = subpath.segments[nodeIndex]
    if (!outgoing)
      return null
    const explicit = explicitizeSubpath(subpath, commands)
    const splitCommandOffset = outgoing.commandIndex - range.start
    const before = explicit.slice(0, splitCommandOffset)
    const after = explicit.slice(splitCommandOffset)
    const nextSlice: PathCommand[] = [
      ...before,
      {
        type: 'M',
        x: located.node.x,
        y: located.node.y,
      },
      ...after,
    ]
    return [
      ...commands.slice(0, range.start).map(command => ({ ...command })),
      ...nextSlice,
      ...commands.slice(range.end + 1).map(command => ({ ...command })),
    ]
  }
  // Closed subpath: rotate start to the split node and open the loop.
  const nodes = subpath.nodes
  if (nodeIndex < 0 || nodeIndex >= nodes.length)
    return null
  const explicit = explicitizeSubpath(subpath, commands)
  const edges = explicit.slice(1)
  const start = explicit[0]!
  if (start.type !== 'M')
    return null
  const zIndex = edges.findIndex(command => command.type === 'Z')
  const edgeCommands = zIndex >= 0
    ? edges.slice(0, zIndex)
    : edges
  // edgeCommands[edgeIndex] runs from node[edgeIndex] to node[edgeIndex + 1].
  const rotated: PathCommand[] = []
  for (let step = 0; step < nodes.length; step++) {
    const edgeIndex = (nodeIndex + step) % nodes.length
    if (edgeIndex < edgeCommands.length) {
      rotated.push({ ...edgeCommands[edgeIndex]! })
    }
    else {
      const from = nodes[nodes.length - 1]!
      const to = nodes[0]!
      if (Math.hypot(from.x - to.x, from.y - to.y) > EPSILON)
        rotated.push({ type: 'L', x: to.x, y: to.y })
    }
  }
  const node = nodes[nodeIndex]!
  const nextSlice: PathCommand[] = [
    { type: 'M', x: node.x, y: node.y },
    ...rotated,
  ]
  return [
    ...commands.slice(0, range.start).map(command => ({ ...command })),
    ...nextSlice,
    ...commands.slice(range.end + 1).map(command => ({ ...command })),
  ]
}

/**
 * Joins two nodes: closes an open subpath when both are its endpoints, or merges two open
 * subpaths by connecting the selected endpoints (inserting a line when points differ).
 */
export function joinPathNodes(commands: readonly PathCommand[], nodeCommandIndices: readonly [number, number]): PathCommand[] | null {
  const structure = parsePathStructure(commands)
  const first = locateNode(structure, nodeCommandIndices[0])
  const second = locateNode(structure, nodeCommandIndices[1])
  if (!first || !second || first.node.commandIndex === second.node.commandIndex)
    return null
  if (first.subpath.closed || second.subpath.closed)
    return null
  const firstSubpathIndex = structure.subpaths.indexOf(first.subpath)
  const secondSubpathIndex = structure.subpaths.indexOf(second.subpath)
  if (firstSubpathIndex < 0 || secondSubpathIndex < 0)
    return null

  const firstIsEndpoint = first.nodeIndex === 0 || first.nodeIndex === first.subpath.nodes.length - 1
  const secondIsEndpoint = second.nodeIndex === 0 || second.nodeIndex === second.subpath.nodes.length - 1
  if (!firstIsEndpoint || !secondIsEndpoint)
    return null

  if (firstSubpathIndex === secondSubpathIndex) {
    if (first.nodeIndex === second.nodeIndex)
      return null
    const endpoints = new Set([first.nodeIndex, second.nodeIndex])
    if (!endpoints.has(0) || !endpoints.has(first.subpath.nodes.length - 1))
      return null
    const range = subpathRange(structure, commands.length, firstSubpathIndex)
    if (!range)
      return null
    return closeSubpath(commands, firstSubpathIndex)
  }

  const ranges = structure.subpaths.map((_, index) => subpathRange(structure, commands.length, index))
  if (ranges.includes(null))
    return null
  const firstRange = ranges[firstSubpathIndex]!
  const secondRange = ranges[secondSubpathIndex]!
  let firstSlice = commands.slice(firstRange.start, firstRange.end + 1).map(command => ({ ...command })) as PathCommand[]
  let secondSlice = commands.slice(secondRange.start, secondRange.end + 1).map(command => ({ ...command })) as PathCommand[]
  if (first.nodeIndex === 0)
    firstSlice = reversePathSlice(firstSlice)
  if (second.nodeIndex === second.subpath.nodes.length - 1)
    secondSlice = reversePathSlice(secondSlice)
  if (secondSlice.length === 0 || secondSlice[0]!.type !== 'M')
    return null
  const mergeStart = secondSlice[0] as Extract<PathCommand, { type: 'M' }>
  const firstEnd = first.subpath.nodes[first.subpath.nodes.length - 1]!
  const connecting = Math.hypot(mergeStart.x - firstEnd.x, mergeStart.y - firstEnd.y) > EPSILON
    ? [
        { type: 'L', x: mergeStart.x, y: mergeStart.y } as PathCommand,
      ]
    : []
  const merged: PathCommand[] = [
    ...firstSlice,
    ...connecting,
    ...secondSlice.slice(1),
  ]
  const parts: PathCommand[] = []
  for (let index = 0; index < structure.subpaths.length; index++) {
    if (index === secondSubpathIndex)
      continue
    const range = ranges[index]!
    if (index === firstSubpathIndex)
      parts.push(...merged)
    else
      parts.push(...commands.slice(range.start, range.end + 1).map(command => ({ ...command })) as PathCommand[])
  }
  return parts
}

/** Parses path data into structure helper, exported for UI tooling. */
export function parseCommandsStructure(commands: readonly PathCommand[]): PathStructure {
  return parsePathStructure(commands)
}

/** Parses path data string into structure, exported for UI tooling. */
export function parsePathStructureFromData(d: string): PathStructure {
  return parsePathStructure(parsePathData(d))
}

function locateNode(structure: PathStructure, nodeCommandIndex: number): LocatedNode | null {
  for (const subpath of structure.subpaths) {
    const nodeIndex = subpath.nodes.findIndex(node => node.commandIndex === nodeCommandIndex)
    if (nodeIndex < 0)
      continue
    return {
      node: subpath.nodes[nodeIndex]!,
      nodeIndex,
      subpathIndex: structure.subpaths.indexOf(subpath),
      subpath,
    }
  }
  return null
}

function subpathRange(structure: PathStructure, commandCount: number, subpathIndex: number): { start: number, end: number } | null {
  const subpath = structure.subpaths[subpathIndex]
  if (!subpath)
    return null
  const nextSubpath = structure.subpaths[subpathIndex + 1]
  return {
    start: subpath.startCommandIndex,
    end: nextSubpath
      ? nextSubpath.startCommandIndex - 1
      : commandCount - 1,
  }
}

function replaceRange(
  commands: readonly PathCommand[],
  start: number,
  end: number,
  replacement: readonly PathCommand[],
): PathCommand[] {
  return [
    ...commands.slice(0, start).map(command => ({ ...command })),
    ...replacement.map(command => ({ ...command })),
    ...commands.slice(end).map(command => ({ ...command })),
  ] as PathCommand[]
}

function segmentAsSingleCubic(segment: PathSegment, command: PathCommand): Extract<PathCommand, { type: 'C' }> | null {
  const from = segment.from
  const to = segment.to
  switch (command.type) {
    case 'L':
    case 'H':
    case 'V':
      return {
        type: 'C',
        x1: from.x + (to.x - from.x) / 3,
        y1: from.y + (to.y - from.y) / 3,
        x2: from.x + ((to.x - from.x) * 2) / 3,
        y2: from.y + ((to.y - from.y) * 2) / 3,
        x: to.x,
        y: to.y,
      }
    case 'C':
      return { ...command }
    case 'S': {
      const first = segment.controls[0] ?? from
      const second = segment.controls[1] ?? to
      return {
        type: 'C',
        x1: first.x,
        y1: first.y,
        x2: second.x,
        y2: second.y,
        x: to.x,
        y: to.y,
      }
    }
    case 'Q':
    case 'T': {
      const control = segment.controls[0] ?? from
      return {
        type: 'C',
        x1: control.x,
        y1: control.y,
        x2: control.x,
        y2: control.y,
        x: to.x,
        y: to.y,
      }
    }
    default:
      return null
  }
}

function arcCommandToCubics(from: PathPoint, arc: SvgArcCommand): PathCommand[] {
  const params = endpointToCenterParameters(from.x, from.y, arc)
  if (!params) {
    return [
      { type: 'L', x: arc.x, y: arc.y },
    ]
  }
  const pieces = Math.max(1, Math.ceil(Math.abs(params.deltaTheta) / (Math.PI / 2)))
  const delta = params.deltaTheta / pieces
  const alpha = (4 / 3) * Math.tan(delta / 4)
  const cosPhi = Math.cos(params.phi)
  const sinPhi = Math.sin(params.phi)
  const pointAt = (angle: number): PathPoint => {
    const cosAngle = Math.cos(angle)
    const sinAngle = Math.sin(angle)
    return {
      x: params.cx + params.rx * cosPhi * cosAngle - params.ry * sinPhi * sinAngle,
      y: params.cy + params.rx * sinPhi * cosAngle + params.ry * cosPhi * sinAngle,
    }
  }
  const derivativeAt = (angle: number): PathPoint => {
    const cosAngle = Math.cos(angle)
    const sinAngle = Math.sin(angle)
    return {
      x: -params.rx * sinAngle * cosPhi - params.ry * cosAngle * sinPhi,
      y: -params.rx * sinAngle * sinPhi + params.ry * cosAngle * cosPhi,
    }
  }
  const commands: PathCommand[] = []
  let startPoint: PathPoint = { x: from.x, y: from.y }
  for (let piece = 0; piece < pieces; piece++) {
    const startAngle = params.theta1 + delta * piece
    const endAngle = startAngle + delta
    const endPoint = piece === pieces - 1
      ? { x: arc.x, y: arc.y }
      : pointAt(endAngle)
    const startDerivative = derivativeAt(startAngle)
    const endDerivative = derivativeAt(endAngle)
    commands.push({
      type: 'C',
      x1: startPoint.x + alpha * startDerivative.x,
      y1: startPoint.y + alpha * startDerivative.y,
      x2: endPoint.x - alpha * endDerivative.x,
      y2: endPoint.y - alpha * endDerivative.y,
      x: endPoint.x,
      y: endPoint.y,
    })
    startPoint = endPoint
  }
  return commands
}

function reverseSubpathSlice(slice: readonly PathCommand[]): PathCommand[] | null {
  const structure = parsePathStructure(slice)
  const subpath = structure.subpaths[0]
  if (!subpath)
    return null
  return reversePathSlice(slice)
}

function reversePathSlice(slice: readonly PathCommand[]): PathCommand[] {
  const structure = parsePathStructure(slice)
  const subpath = structure.subpaths[0]
  if (!subpath)
    return slice.map(command => ({ ...command })) as PathCommand[]
  const nodes = subpath.nodes
  const segments = subpath.segments
  if (nodes.length === 0)
    return slice.map(command => ({ ...command })) as PathCommand[]
  const result: PathCommand[] = []
  const closingSegment = segments.find(segment => segment.closing)
  const openSegments = segments.filter(segment => !segment.closing)
  if (subpath.closed) {
    const startNode = nodes[0]!
    result.push({ type: 'M', x: startNode.x, y: startNode.y })
    if (closingSegment) {
      const closingEnd = nodes[nodes.length - 1]!
      if (Math.hypot(closingEnd.x - startNode.x, closingEnd.y - startNode.y) > EPSILON)
        result.push({ type: 'L', x: closingEnd.x, y: closingEnd.y })
    }
    for (let index = openSegments.length - 1; index >= 0; index--)
      result.push(reverseSegmentCommand(openSegments[index]!, slice))
    result.push({ type: 'Z' })
    return result
  }
  const endNode = nodes[nodes.length - 1]!
  result.push({ type: 'M', x: endNode.x, y: endNode.y })
  for (let index = openSegments.length - 1; index >= 0; index--)
    result.push(reverseSegmentCommand(openSegments[index]!, slice))
  return result
}

function reverseSegmentCommand(segment: PathSegment, slice: readonly PathCommand[]): PathCommand {
  const from = segment.from
  const to = segment.to
  const controls = segment.controls
  const original = slice[segment.commandIndex]
  switch (segment.kind) {
    case 'L':
    case 'H':
    case 'V':
      return { type: 'L', x: from.x, y: from.y }
    case 'C':
      return {
        type: 'C',
        x1: controls[1]?.x ?? to.x,
        y1: controls[1]?.y ?? to.y,
        x2: controls[0]?.x ?? from.x,
        y2: controls[0]?.y ?? from.y,
        x: from.x,
        y: from.y,
      }
    case 'S':
      return {
        type: 'C',
        x1: controls[1]?.x ?? to.x,
        y1: controls[1]?.y ?? to.y,
        x2: controls[0]?.x ?? from.x,
        y2: controls[0]?.y ?? from.y,
        x: from.x,
        y: from.y,
      }
    case 'Q':
    case 'T':
      return {
        type: 'Q',
        x1: controls[0]?.x ?? from.x,
        y1: controls[0]?.y ?? from.y,
        x: from.x,
        y: from.y,
      }
    case 'A': {
      if (original && original.type === 'A') {
        return {
          type: 'A',
          rx: original.rx,
          ry: original.ry,
          rotation: original.rotation,
          largeArc: original.largeArc,
          sweep: !original.sweep,
          x: from.x,
          y: from.y,
        }
      }
      return { type: 'L', x: from.x, y: from.y }
    }
    case 'Z':
      return { type: 'L', x: from.x, y: from.y }
  }
}

function explicitizeSubpath(subpath: PathStructure['subpaths'][number], commands: readonly PathCommand[]): PathCommand[] {
  const result: PathCommand[] = []
  const start = subpath.nodes[0]
  if (!start)
    return result
  result.push({ type: 'M', x: start.x, y: start.y })
  for (const segment of subpath.segments) {
    if (segment.closing) {
      result.push({ type: 'Z' })
      continue
    }
    const original = commands[segment.commandIndex]
    switch (segment.kind) {
      case 'L':
      case 'H':
      case 'V':
        result.push({ type: 'L', x: segment.to.x, y: segment.to.y })
        break
      case 'C':
      case 'S':
        result.push({
          type: 'C',
          x1: segment.controls[0]?.x ?? segment.from.x,
          y1: segment.controls[0]?.y ?? segment.from.y,
          x2: segment.controls[1]?.x ?? segment.to.x,
          y2: segment.controls[1]?.y ?? segment.to.y,
          x: segment.to.x,
          y: segment.to.y,
        })
        break
      case 'Q':
      case 'T':
        result.push({
          type: 'Q',
          x1: segment.controls[0]?.x ?? segment.from.x,
          y1: segment.controls[0]?.y ?? segment.from.y,
          x: segment.to.x,
          y: segment.to.y,
        })
        break
      case 'A':
        if (original && original.type === 'A')
          result.push({ ...original, x: segment.to.x, y: segment.to.y })
        else
          result.push({ type: 'L', x: segment.to.x, y: segment.to.y })
        break
    }
  }
  return result
}
