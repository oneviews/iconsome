import type { Point } from './matrix.ts'
import type { PathCommand } from './path.ts'
import { parsePathStructure, samplePathSegmentPoint } from './path-structure.ts'

export type SnapTargetKind = 'endpoint' | 'midpoint' | 'alignment' | 'guide' | 'grid'

export interface SnapAxisTarget {
  value: number
  kind: SnapTargetKind
}

export interface SnapTargets {
  xs: SnapAxisTarget[]
  ys: SnapAxisTarget[]
}

export interface SnapPointResult {
  x: number
  y: number
  snappedX: SnapAxisTarget | null
  snappedY: SnapAxisTarget | null
}

export interface BuildPathSnapOptions {
  /** Node command indices to omit (typically the nodes being dragged). */
  excludeCommandIndices?: readonly number[]
  includeEndpoints?: boolean
  includeMidpoints?: boolean
  includeAlignment?: boolean
}

const KIND_PRIORITY: Readonly<Record<SnapTargetKind, number>> = {
  endpoint: 0,
  midpoint: 1,
  alignment: 2,
  guide: 3,
  grid: 4,
}

/** Builds axis snap targets from path anchors (endpoints, midpoints and alignment coordinates). */
export function buildPathSnapTargets(
  commands: readonly PathCommand[],
  options: BuildPathSnapOptions = {},
): SnapTargets {
  const structure = parsePathStructure(commands)
  const excluded = new Set(options.excludeCommandIndices ?? [])
  const includeEndpoints = options.includeEndpoints ?? true
  const includeMidpoints = options.includeMidpoints ?? true
  const includeAlignment = options.includeAlignment ?? true
  const xs: SnapAxisTarget[] = []
  const ys: SnapAxisTarget[] = []
  const push = (point: Point, kind: SnapTargetKind): void => {
    xs.push({ value: point.x, kind })
    ys.push({ value: point.y, kind })
  }
  for (const node of structure.nodes) {
    if (excluded.has(node.commandIndex))
      continue
    if (includeEndpoints)
      push(node, 'endpoint')
    if (includeAlignment)
      push(node, 'alignment')
  }
  if (includeMidpoints) {
    for (const segment of structure.segments) {
      const command = commands[segment.commandIndex]
      const midpoint = samplePathSegmentPoint(segment, command, 0.5)
      push(midpoint, 'midpoint')
    }
  }
  return { xs, ys }
}

/** Snaps x and y independently to the closest axis target within the threshold. */
export function snapPointToTargets(
  point: Point,
  targets: SnapTargets,
  threshold: number,
): SnapPointResult {
  if (!Number.isFinite(threshold) || threshold < 0) {
    return {
      x: point.x,
      y: point.y,
      snappedX: null,
      snappedY: null,
    }
  }
  const snappedX = nearestTarget(point.x, targets.xs, threshold)
  const snappedY = nearestTarget(point.y, targets.ys, threshold)
  return {
    x: snappedX?.value ?? point.x,
    y: snappedY?.value ?? point.y,
    snappedX,
    snappedY,
  }
}

function nearestTarget(value: number, candidates: readonly SnapAxisTarget[], threshold: number): SnapAxisTarget | null {
  let best: SnapAxisTarget | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const candidate of candidates) {
    if (!Number.isFinite(candidate.value))
      continue
    const distance = Math.abs(candidate.value - value)
    if (distance > threshold)
      continue
    if (distance < bestDistance - 1e-9
      || (Math.abs(distance - bestDistance) <= 1e-9 && best && KIND_PRIORITY[candidate.kind] < KIND_PRIORITY[best.kind])) {
      best = candidate
      bestDistance = distance
    }
  }
  return best
}
