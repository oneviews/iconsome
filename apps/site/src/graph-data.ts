import type { RelationKind, RelationMode } from '@iconsome/iconify/relation-types'
import type { RelationEngine } from './relations.ts'

export interface GraphNode {
  name: string
  reference: string
  depth: number
  kind?: RelationKind
  score?: number
  semanticScore?: number
  visualScore?: number
  isRoot: boolean
  isSearchMatch: boolean
}

export interface GraphEdge {
  id: string
  source: string
  target: string
  kind: RelationKind
  score: number
  semanticScore: number
  visualScore: number
}

export interface GraphData {
  root: string | null
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export interface GraphBuildOptions {
  engine: RelationEngine
  rootName: string | null
  mode?: RelationMode
  levels?: number
  branchLimit?: number
  maxNodes?: number
  expansionLimit?: number
  searchMatches?: ReadonlySet<string>
  searchOnly?: boolean
}

export const GRAPH_MIN_LEVELS = 2
export const GRAPH_MAX_LEVELS = 5
export const GRAPH_DEFAULT_LEVELS = 2
export const GRAPH_DEFAULT_BRANCH_LIMIT = 6
export const GRAPH_DEFAULT_MAX_NODES = 96
export const GRAPH_DEFAULT_EXPANSION_LIMIT = 24

/** Builds a bounded multi-hop relation neighborhood around the root icon. */
export function buildGraphData(options: GraphBuildOptions): GraphData {
  const { engine } = options
  const root = options.rootName === null
    ? null
    : engine.resolveGlyphName(options.rootName)
  if (!root)
    return { root: null, nodes: [], edges: [] }
  const levels = Math.max(GRAPH_MIN_LEVELS, Math.min(GRAPH_MAX_LEVELS, Math.floor(options.levels ?? GRAPH_DEFAULT_LEVELS)))
  const branchLimit = Math.max(1, Math.floor(options.branchLimit ?? GRAPH_DEFAULT_BRANCH_LIMIT))
  const maxNodes = Math.max(1, Math.floor(options.maxNodes ?? GRAPH_DEFAULT_MAX_NODES))
  const expansionLimit = Math.max(1, Math.floor(options.expansionLimit ?? GRAPH_DEFAULT_EXPANSION_LIMIT))
  const mode: RelationMode = options.mode ?? 'all'
  const searchMatches = options.searchMatches && options.searchMatches.size > 0
    ? options.searchMatches
    : null
  const filterNames = options.searchOnly === true && searchMatches
    ? new Set<string>([
        ...searchMatches,
        root,
      ])
    : undefined

  const nodes = new Map<string, GraphNode>()
  const edges = new Map<string, GraphEdge>()
  const initial: GraphNode = {
    name: root,
    reference: `${engine.prefix}:${root}`,
    depth: 0,
    isRoot: true,
    isSearchMatch: searchMatches?.has(root) ?? false,
  }
  nodes.set(root, initial)
  const queue: Array<{ name: string, depth: number }> = [
    { name: root, depth: 0 },
  ]
  let expansions = 0
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index]!
    if (current.depth >= levels)
      continue
    if (expansions >= expansionLimit)
      break
    expansions++
    const related = engine.findRelated(current.name, {
      mode,
      limit: branchLimit,
      ...(filterNames
        ? { filterNames }
        : {}),
    })
    for (const item of related) {
      const targetName = item.name
      if (targetName === current.name)
        continue
      let target = nodes.get(targetName)
      if (!target) {
        if (nodes.size >= maxNodes)
          continue
        target = {
          name: targetName,
          reference: item.reference,
          depth: current.depth + 1,
          kind: item.kind,
          score: item.score,
          semanticScore: item.semanticScore,
          visualScore: item.visualScore,
          isRoot: false,
          isSearchMatch: searchMatches?.has(targetName) ?? false,
        }
        nodes.set(targetName, target)
        if (current.depth + 1 < levels)
          queue.push({ name: targetName, depth: current.depth + 1 })
      }
      const [source, targetNameSorted] = current.name < targetName
        ? [current.name, targetName]
        : [targetName, current.name]
      const id = `${source}~${targetNameSorted}`
      const existing = edges.get(id)
      if (!existing || item.score > existing.score) {
        edges.set(id, {
          id,
          source,
          target: targetNameSorted,
          kind: item.kind,
          score: item.score,
          semanticScore: item.semanticScore,
          visualScore: item.visualScore,
        })
      }
    }
  }
  return {
    root,
    nodes: [
      ...nodes.values(),
    ],
    edges: [
      ...edges.values(),
    ],
  }
}

export interface GraphLayoutPoint {
  x: number
  y: number
  depth: number
  angle: number
}

/** Deterministic radial layout: root at center, depth rings sized to fit the stage. */
export function layoutGraphNodes(
  graph: Pick<GraphData, 'root' | 'nodes'>,
  width: number,
  height: number,
): Map<string, GraphLayoutPoint> {
  const positions = new Map<string, GraphLayoutPoint>()
  if (!graph.root || graph.nodes.length === 0)
    return positions
  const maxDepth = Math.max(1, ...graph.nodes.map(node => node.depth))
  const maxRadius = Math.max(80, Math.min(width, height) / 2 - 70)
  const byDepth = new Map<number, GraphNode[]>()
  for (const node of graph.nodes) {
    const list = byDepth.get(node.depth) ?? []
    list.push(node)
    byDepth.set(node.depth, list)
  }
  for (const [depth, list] of byDepth) {
    if (depth === 0) {
      for (const node of list)
        positions.set(node.name, { x: 0, y: 0, depth: 0, angle: 0 })
      continue
    }
    const radius = (maxRadius * depth) / maxDepth
    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name))
    const offset = -Math.PI / 2 + depth * 0.35
    for (let index = 0; index < sorted.length; index++) {
      const node = sorted[index]!
      const angle = offset + (Math.PI * 2 * index) / sorted.length
      positions.set(node.name, {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        depth,
        angle,
      })
    }
  }
  return positions
}

/** Magnifies points near the center for a lightweight fisheye lens effect. */
export function applyFisheye(
  point: { x: number, y: number },
  strength: number,
  radius = 360,
): { x: number, y: number } {
  if (strength <= 0)
    return point
  const distance = Math.hypot(point.x, point.y)
  const falloff = Math.max(0, 1 - distance / radius)
  const factor = 1 + strength * falloff * falloff
  return {
    x: point.x * factor,
    y: point.y * factor,
  }
}

export function graphNodeRadiusScale(depth: number, isRoot: boolean, isSearchMatch: boolean): number {
  if (isRoot)
    return 1.35
  if (isSearchMatch)
    return 1.1
  return depth <= 1
    ? 1
    : depth === 2
      ? 0.9
      : 0.82
}
