import type { PathCommand } from './path.ts'
import type { FlattenPathOptions, PolygonRing, PolygonShape } from './polygon.ts'
import { reverseSubpath } from './path-editing.ts'
import { parsePathStructure } from './path-structure.ts'
import { parsePathData, serializePathData } from './path.ts'
import { flattenPathToPolygonShape, pointInPolygonShape, ringSignedArea } from './polygon.ts'

export type ContourOrientation = 'clockwise' | 'counter-clockwise'

export interface ContourRingInfo {
  subpathIndex: number
  ring: PolygonRing
  /** Signed area (positive = clockwise in SVG's y-down coordinate system). */
  area: number
  orientation: ContourOrientation
  /** Number of enclosing rings (0 = outermost). */
  depth: number
  isHole: boolean
  /** Whether the source subpath was explicitly closed with `Z`. */
  closed: boolean
}

export interface PathContourInfo {
  rings: ContourRingInfo[]
  subpathCount: number
  openSubpaths: number
  closed: boolean
}

export interface RewindContourOptions extends FlattenPathOptions {
  /** Desired winding direction for outermost contours (default `clockwise`). */
  outerOrientation?: ContourOrientation
}

interface SubpathRing {
  subpathIndex: number
  ring: PolygonRing
  area: number
  closed: boolean
}

const AREA_EPSILON = 1e-9

export function orientationFromArea(area: number): ContourOrientation {
  return area >= 0
    ? 'clockwise'
    : 'counter-clockwise'
}

function oppositeOrientation(orientation: ContourOrientation): ContourOrientation {
  return orientation === 'clockwise'
    ? 'counter-clockwise'
    : 'clockwise'
}

function collectSubpathRings(
  commands: readonly PathCommand[],
  options: FlattenPathOptions = {},
): { subpaths: number, openSubpaths: number, entries: SubpathRing[] } {
  const structure = parsePathStructure(commands)
  const subpaths = structure.subpaths
  const openSubpaths = subpaths.filter(subpath => !subpath.closed).length
  const entries: SubpathRing[] = []
  for (let index = 0; index < subpaths.length; index++) {
    const subpath = subpaths[index]!
    const start = subpath.startCommandIndex
    const end = index + 1 < subpaths.length
      ? subpaths[index + 1]!.startCommandIndex
      : commands.length
    const slice = commands.slice(start, end)
    if (slice.length === 0)
      continue
    const shape = flattenPathToPolygonShape(slice, { curveSteps: options.curveSteps })
    for (const ring of shape) {
      const area = ringSignedArea(ring)
      if (Math.abs(area) <= AREA_EPSILON)
        continue
      entries.push({
        subpathIndex: index,
        ring,
        area,
        closed: subpath.closed,
      })
    }
  }
  return { subpaths: subpaths.length, openSubpaths, entries }
}

function ringDepth(ring: PolygonRing, rings: readonly PolygonRing[]): number {
  const probe = ring[0]
  if (!probe)
    return 0
  let depth = 0
  for (const other of rings) {
    if (other === ring)
      continue
    if (pointInPolygonShape([other], probe))
      depth += 1
  }
  return depth
}

/** Analyzes subpath closure, winding direction, nesting depth and holes of a path. */
export function inspectPathContours(
  input: string | readonly PathCommand[],
  options: FlattenPathOptions = {},
): PathContourInfo {
  const commands = typeof input === 'string'
    ? parsePathData(input)
    : [...input]
  const collected = collectSubpathRings(commands, options)
  const rings = collected.entries.map(entry => ({
    ring: entry.ring,
    area: entry.area,
    orientation: orientationFromArea(entry.area),
  }))
  return {
    rings: collected.entries.map((entry) => {
      const depth = ringDepth(entry.ring, rings.map(item => item.ring))
      return {
        subpathIndex: entry.subpathIndex,
        ring: entry.ring,
        area: entry.area,
        orientation: orientationFromArea(entry.area),
        depth,
        isHole: depth % 2 === 1,
        closed: entry.closed,
      }
    }),
    subpathCount: collected.subpaths,
    openSubpaths: collected.openSubpaths,
    closed: collected.subpaths > 0 && collected.openSubpaths === 0,
  }
}

export function hasClosedSubpaths(input: string | readonly PathCommand[]): boolean {
  const commands = typeof input === 'string'
    ? parsePathData(input)
    : input
  const structure = parsePathStructure(commands)
  return structure.subpaths.length > 0 && structure.subpaths.every(subpath => subpath.closed)
}

/** Rewinds polygon rings so outer contours and holes wind in opposite directions under `nonzero`. */
export function rewindContourShape(
  shape: PolygonShape,
  options: Pick<RewindContourOptions, 'outerOrientation'> = {},
): PolygonShape {
  const outerOrientation = options.outerOrientation ?? 'clockwise'
  const rings = shape
    .map(ring => ({
      ring,
      area: ringSignedArea(ring),
    }))
    .filter(entry => Math.abs(entry.area) > AREA_EPSILON)
  const allRings = rings.map(entry => entry.ring)
  return rings.map((entry) => {
    const depth = ringDepth(entry.ring, allRings)
    const desired = depth % 2 === 0
      ? outerOrientation
      : oppositeOrientation(outerOrientation)
    const actual = orientationFromArea(entry.area)
    const points = actual === desired
      ? entry.ring
      : [
          ...entry.ring,
        ].reverse()
    return points.map(point => ({ x: point.x, y: point.y }))
  })
}

/** Rewinds path subpaths (preserving curve commands) for `fill-rule="nonzero"` contours. */
export function rewindPathToNonzero(
  input: string | readonly PathCommand[],
  options: RewindContourOptions = {},
): string {
  let commands: PathCommand[] = typeof input === 'string'
    ? parsePathData(input)
    : input.map(command => ({ ...command }) as PathCommand)
  const outerOrientation = options.outerOrientation ?? 'clockwise'
  const collected = collectSubpathRings(commands, options)
  const rings = collected.entries.map(entry => entry.ring)
  const reverseSubpathIndexes = new Set<number>()
  for (const entry of collected.entries) {
    const depth = ringDepth(entry.ring, rings)
    const desired = depth % 2 === 0
      ? outerOrientation
      : oppositeOrientation(outerOrientation)
    if (orientationFromArea(entry.area) !== desired)
      reverseSubpathIndexes.add(entry.subpathIndex)
  }
  const indexes = [
    ...reverseSubpathIndexes,
  ].sort((a, b) => b - a)
  for (const index of indexes) {
    const reversed = reverseSubpath(commands, index)
    if (reversed)
      commands = reversed
  }
  return serializePathData(commands)
}
