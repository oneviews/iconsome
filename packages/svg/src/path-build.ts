import type { Point } from './matrix.ts'
import type { PathCommand } from './path.ts'
import { fitPointCurves } from './path-fit.ts'
import { parsePathStructure } from './path-structure.ts'

export interface PenAnchor extends Point {
  /** Outgoing cubic control point (absolute coordinate). */
  out?: Point | null
  /** Incoming cubic control point (absolute coordinate). */
  in?: Point | null
}

export interface PenPathOptions {
  closed?: boolean
}

/** Builds path commands from pen anchors (corner anchors emit L, handle anchors emit C). */
export function penPathCommands(anchors: readonly PenAnchor[], options: PenPathOptions = {}): PathCommand[] {
  const valid = anchors.filter(anchor => Number.isFinite(anchor.x) && Number.isFinite(anchor.y))
  if (valid.length === 0)
    return []
  const commands: PathCommand[] = [
    { type: 'M', x: valid[0]!.x, y: valid[0]!.y },
  ]
  for (let index = 1; index < valid.length; index++)
    commands.push(penSegment(valid[index - 1]!, valid[index]!))
  if (options.closed && valid.length >= 2) {
    commands.push(penSegment(valid[valid.length - 1]!, valid[0]!))
    commands.push({ type: 'Z' })
  }
  return commands
}

/** Appends pen anchors to an existing open path, optionally closing back to its subpath start. */
export function appendPenCommands(
  baseCommands: readonly PathCommand[],
  anchors: readonly PenAnchor[],
  options: PenPathOptions = {},
): PathCommand[] {
  const base = baseCommands.map(command => ({ ...command })) as PathCommand[]
  while (base.length > 0 && base[base.length - 1]!.type === 'Z')
    base.pop()
  const structure = parsePathStructure(base)
  const subpath = structure.subpaths[0]
  const lastNode = subpath?.nodes[subpath.nodes.length - 1]
  if (!subpath || !lastNode)
    return penPathCommands(anchors, options)
  const startNode = subpath.nodes[0]!
  const valid = anchors.filter(anchor => Number.isFinite(anchor.x) && Number.isFinite(anchor.y))
  let previous: PenAnchor = {
    x: lastNode.x,
    y: lastNode.y,
  }
  for (const anchor of valid) {
    base.push(penSegment(previous, anchor))
    previous = anchor
  }
  if (options.closed) {
    base.push(penSegment(previous, {
      x: startNode.x,
      y: startNode.y,
    }))
    base.push({ type: 'Z' })
  }
  return base
}

/** Builds straight polyline/polygon commands from points. */
export function polylinePathCommands(points: readonly Point[], options: PenPathOptions = {}): PathCommand[] {
  const valid = points.filter(point => Number.isFinite(point.x) && Number.isFinite(point.y))
  if (valid.length === 0)
    return []
  const commands: PathCommand[] = [
    { type: 'M', x: valid[0]!.x, y: valid[0]!.y },
  ]
  for (let index = 1; index < valid.length; index++)
    commands.push({ type: 'L', x: valid[index]!.x, y: valid[index]!.y })
  if (options.closed && valid.length >= 2)
    commands.push({ type: 'Z' })
  return commands
}

/** Fits a freehand stroke into smoothed cubic bezier commands. */
export function freehandPathCommands(
  points: readonly Point[],
  options: { tolerance?: number, closed?: boolean } = {},
): PathCommand[] {
  return fitPointCurves(points, options.tolerance ?? 0.5, {
    closed: options.closed ?? false,
  })
}

function penSegment(from: PenAnchor, to: PenAnchor): PathCommand {
  const hasOutgoing = Boolean(from.out)
  const hasIncoming = Boolean(to.in)
  if (!hasOutgoing && !hasIncoming)
    return { type: 'L', x: to.x, y: to.y }
  return {
    type: 'C',
    x1: from.out?.x ?? from.x,
    y1: from.out?.y ?? from.y,
    x2: to.in?.x ?? to.x,
    y2: to.in?.y ?? to.y,
    x: to.x,
    y: to.y,
  }
}
