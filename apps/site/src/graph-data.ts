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
  /** Tree parent name used for deterministic radial layout. */
  parent?: string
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
export const GRAPH_DEFAULT_LEVELS = 4
export const GRAPH_DEFAULT_BRANCH_LIMIT = 6
export const GRAPH_DEFAULT_MAX_NODES = 96
export const GRAPH_DEFAULT_EXPANSION_LIMIT = 24
export const GRAPH_DEFAULT_DOME = 0.85
export const GRAPH_MIN_ZOOM = 0.55
export const GRAPH_MAX_ZOOM = 1.85

export interface SpringConfig {
  omega: number
  zeta: number
  posEpsilon?: number
  velEpsilon?: number
}

export interface SpringState {
  value: number
  velocity: number
}

export const GRAPH_CAMERA_SPRING: SpringConfig = {
  omega: 9.2,
  zeta: 0.91,
  posEpsilon: 0.08,
  velEpsilon: 0.4,
}

export const GRAPH_NODE_SPRING: SpringConfig = {
  omega: 8.6,
  zeta: 1,
  posEpsilon: 0.08,
  velEpsilon: 0.4,
}

/** Advances a damped harmonic oscillator analytically, returning false once settled. */
export function stepSpring(
  state: SpringState,
  target: number,
  dtMs: number,
  config: SpringConfig = GRAPH_NODE_SPRING,
): boolean {
  const posEpsilon = config.posEpsilon ?? 0.08
  const velEpsilon = config.velEpsilon ?? 0.4
  const displacement = state.value - target
  const velocity = state.velocity
  if (Math.abs(displacement) <= posEpsilon && Math.abs(velocity) <= velEpsilon) {
    state.value = target
    state.velocity = 0
    return false
  }
  if (dtMs <= 0)
    return true
  const seconds = dtMs * 0.001
  const { omega, zeta } = config
  let nextDisplacement: number
  let nextVelocity: number
  if (Math.abs(zeta - 1) < 1e-4) {
    const decay = Math.exp(-omega * seconds)
    const c1 = displacement
    const c2 = velocity + omega * displacement
    nextDisplacement = (c1 + c2 * seconds) * decay
    nextVelocity = (c2 - omega * (c1 + c2 * seconds)) * decay
  }
  else if (zeta < 1) {
    const damped = omega * Math.sqrt(1 - zeta * zeta)
    const decay = Math.exp(-zeta * omega * seconds)
    const cos = Math.cos(damped * seconds)
    const sin = Math.sin(damped * seconds)
    const c1 = displacement
    const c2 = (velocity + zeta * omega * displacement) / damped
    nextDisplacement = decay * (c1 * cos + c2 * sin)
    nextVelocity = decay * ((c2 * damped - c1 * zeta * omega) * cos - (c1 * damped + c2 * zeta * omega) * sin)
  }
  else {
    const root = Math.sqrt(zeta * zeta - 1)
    const r1 = -zeta * omega + omega * root
    const r2 = -zeta * omega - omega * root
    const c2 = (velocity - r2 * displacement) / (r1 - r2)
    const c1 = displacement - c2
    const e1 = Math.exp(r1 * seconds)
    const e2 = Math.exp(r2 * seconds)
    nextDisplacement = c1 * e1 + c2 * e2
    nextVelocity = c1 * r1 * e1 + c2 * r2 * e2
  }
  if (Math.abs(nextDisplacement) <= posEpsilon && Math.abs(nextVelocity) <= velEpsilon) {
    state.value = target
    state.velocity = 0
    return false
  }
  state.value = target + nextDisplacement
  state.velocity = nextVelocity
  return true
}

export interface DomeProjectionOptions {
  width: number
  height: number
  cameraX: number
  cameraY: number
  zoom: number
  dome: number
}

export interface DomeProjection {
  x: number
  y: number
  scale: number
  tiltX: number
  tiltY: number
  radialDist: number
  opacity: number
  visible: boolean
}

/** Projects a world-space graph point onto a 3D dome, matching the icones fisheye model. */
export function projectDomePoint(
  point: { x: number, y: number },
  options: DomeProjectionOptions,
): DomeProjection {
  const centerX = options.width * 0.5
  const centerY = options.height * 0.5
  const zoom = Math.max(0.05, options.zoom)
  const sx = (point.x - options.cameraX) * zoom
  const sy = (point.y - options.cameraY) * zoom
  const dome = Math.max(0, options.dome)
  const radiusX = Math.max(options.width * 0.56, 220)
  const radiusY = Math.max(options.height * 0.56, 180)
  if (dome <= 0.01) {
    const x = centerX + sx
    const y = centerY + sy
    return {
      x,
      y,
      scale: Math.max(0.45, Math.min(1.6, zoom)),
      tiltX: 0,
      tiltY: 0,
      radialDist: Math.hypot(sx / radiusX, sy / radiusY),
      opacity: 1,
      visible: x > -96 && x < options.width + 96 && y > -96 && y < options.height + 96,
    }
  }
  const extendedX = radiusX * 1.08
  const extendedY = radiusY * 1.08
  const nx = sx / extendedX
  const ny = sy / extendedY
  const distance = Math.hypot(nx, ny)
  const zoomScale = zoom ** 0.42
  if (distance < 1e-6) {
    return {
      x: centerX,
      y: centerY,
      scale: Math.min(1.45, (1 + dome * 0.1) * zoomScale),
      tiltX: 0,
      tiltY: 0,
      radialDist: 0,
      opacity: 1,
      visible: true,
    }
  }
  const radialDist = ((dome + 1) * distance) / (dome * distance + 1)
  const inverse = 1 / distance
  const dx = nx * inverse
  const dy = ny * inverse
  const x = centerX + dx * radialDist * radiusX
  const y = centerY + dy * radialDist * radiusY
  const scaleBoost = 1 + dome * 0.1
  const falloff = (1 / (dome * distance * 0.62 + 1)) ** 0.62
  const scale = Math.max(0.42, Math.min(1.45, scaleBoost * falloff * zoomScale))
  const tiltBase = distance > 0.24
    ? distance - 0.24
    : 0
  const tilt = Math.min(18, tiltBase * dome * 8.5)
  const tiltX = dy * tilt
  const tiltY = -dx * tilt
  const opacity = distance <= 1.55
    ? 1
    : Math.max(0, 1 - (distance - 1.55) / 0.9)
  return {
    x,
    y,
    scale,
    tiltX,
    tiltY,
    radialDist,
    opacity,
    visible: opacity > 0.03 && x > -72 && x < options.width + 72 && y > -72 && y < options.height + 72,
  }
}

/** Generates projected dome latitude rings and longitude meridian paths in SVG path syntax. */
export function layoutDomeGrid(
  camera: { x: number, y: number, zoom: number },
  size: { width: number, height: number },
  dome: number,
): { rings: string[], meridians: string[] } {
  const rings: string[] = []
  const meridians: string[] = []
  for (const radius of [
    146,
    282,
    418,
    554,
    690,
  ]) {
    let path = ''
    for (let step = 0; step <= 28; step++) {
      const angle = (step / 28) * Math.PI * 2
      const projected = projectDomePoint(
        { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius },
        {
          width: size.width,
          height: size.height,
          cameraX: camera.x,
          cameraY: camera.y,
          zoom: camera.zoom,
          dome,
        },
      )
      path += step === 0
        ? `M ${projected.x.toFixed(1)} ${projected.y.toFixed(1)}`
        : ` L ${projected.x.toFixed(1)} ${projected.y.toFixed(1)}`
    }
    rings.push(`${path} Z`)
  }
  for (let index = 0; index < 8; index++) {
    const angle = (index / 8) * Math.PI
    let path = ''
    for (let step = -6; step <= 6; step++) {
      const distance = (step / 6) * 720
      const projected = projectDomePoint(
        { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance },
        {
          width: size.width,
          height: size.height,
          cameraX: camera.x,
          cameraY: camera.y,
          zoom: camera.zoom,
          dome,
        },
      )
      path += step === -6
        ? `M ${projected.x.toFixed(1)} ${projected.y.toFixed(1)}`
        : ` L ${projected.x.toFixed(1)} ${projected.y.toFixed(1)}`
    }
    meridians.push(path)
  }
  return { rings, meridians }
}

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
          parent: current.name,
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
const GRAPH_DEPTH_RADII: readonly number[] = [
  0,
  146,
  282,
  418,
  554,
  690,
]
const KIND_ORDER: Record<string, number> = {
  both: 0,
  semantic: 1,
  visual: 2,
}

function graphDepthRadius(depth: number): number {
  return GRAPH_DEPTH_RADII[depth] ?? 146 * depth
}

interface MutableGraphPoint {
  x: number
  y: number
  depth: number
  angle: number
}

/**
 * Deterministic icones-style radial tree layout with subtree-weighted angular
 * sectors, score-based radius jitter, force relaxation and collision cleanup.
 */
export function layoutGraphNodes(
  graph: Pick<GraphData, 'root' | 'nodes' | 'edges'>,
  _width: number,
  _height: number,
): Map<string, GraphLayoutPoint> {
  const positions = new Map<string, GraphLayoutPoint>()
  if (!graph.root || graph.nodes.length === 0)
    return positions
  const nodes = graph.nodes
  const byName = new Map(nodes.map(node => [node.name, node]))
  const root = byName.get(graph.root) ?? nodes.find(node => node.isRoot) ?? nodes[0]!
  const children = new Map<string, GraphNode[]>()
  for (const node of nodes) {
    if (node.name === root.name)
      continue
    let parentName = node.parent && byName.has(node.parent)
      ? node.parent
      : root.name
    const parentNode = byName.get(parentName)
    if (!parentNode || parentNode.depth >= node.depth)
      parentName = root.name
    const list = children.get(parentName) ?? []
    list.push(node)
    children.set(parentName, list)
  }

  const weights = new Map<string, number>()
  const visiting = new Set<string>()
  const measureSubtree = (name: string): number => {
    const cached = weights.get(name)
    if (cached !== undefined)
      return cached
    if (visiting.has(name))
      return 1
    visiting.add(name)
    const kids = children.get(name) ?? []
    let total = kids.length === 0
      ? 1
      : 0.35
    for (const child of kids)
      total += measureSubtree(child.name)
    visiting.delete(name)
    weights.set(name, total)
    return total
  }
  measureSubtree(root.name)

  const hasSearchMix = nodes.some(node => node.isSearchMatch) && nodes.some(node => !node.isSearchMatch)
  const sortRootChildren = (list: readonly GraphNode[]): GraphNode[] => [...list].sort((a, b) => {
    if (a.isSearchMatch !== b.isSearchMatch) {
      return a.isSearchMatch
        ? -1
        : 1
    }
    const kindDiff = (KIND_ORDER[a.kind ?? 'semantic'] ?? 1) - (KIND_ORDER[b.kind ?? 'semantic'] ?? 1)
    if (kindDiff !== 0)
      return kindDiff
    return (b.score ?? 0) - (a.score ?? 0) || a.name.localeCompare(b.name)
  })

  const coords = new Map<string, MutableGraphPoint>()
  coords.set(root.name, {
    x: 0,
    y: 0,
    depth: 0,
    angle: 0,
  })

  const place = (node: GraphNode, startAngle: number, endAngle: number): void => {
    const rawKids = children.get(node.name)
    if (!rawKids || rawKids.length === 0)
      return
    const span = endAngle - startAngle
    if (Math.abs(span) < 1e-6)
      return
    const kids = node.name === root.name
      ? sortRootChildren(rawKids)
      : rawKids
    let totalWeight = 0
    for (const child of kids)
      totalWeight += weights.get(child.name) ?? 1
    let cursor = startAngle
    for (const child of kids) {
      const childWeight = weights.get(child.name) ?? 1
      const slice = (childWeight / totalWeight) * span
      const angle = cursor + slice / 2
      const scoreJitter = (1 - Math.min(1, child.score ?? 0)) * 18
      const searchDelta = hasSearchMix
        ? child.isSearchMatch
          ? -8
          : 14
        : 0
      const radius = graphDepthRadius(child.depth) + scoreJitter + searchDelta
      coords.set(child.name, {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        depth: child.depth,
        angle,
      })
      const sector = Math.min(slice * 1.12, Math.PI * 0.72)
      place(child, angle - sector / 2, angle + sector / 2)
      cursor += slice
    }
  }
  place(root, -Math.PI * 0.62, Math.PI * 1.38)

  const list = nodes.map(node => coords.get(node.name) ?? {
    x: 0,
    y: 0,
    depth: node.depth,
    angle: 0,
  })
  const indexByName = new Map(nodes.map((node, index) => [node.name, index]))
  const forceX = new Float64Array(nodes.length)
  const forceY = new Float64Array(nodes.length)

  for (let iteration = 0; iteration < 12; iteration++) {
    forceX.fill(0)
    forceY.fill(0)
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = list[i]!
        const b = list[j]!
        const minDistance = nodes[i]!.depth === 0 || nodes[j]!.depth === 0
          ? 106
          : nodes[i]!.depth === 1 && nodes[j]!.depth === 1
            ? 86
            : 74
        let dx = b.x - a.x
        let dy = b.y - a.y
        const distanceSquared = dx * dx + dy * dy
        if (distanceSquared >= minDistance * minDistance)
          continue
        let distance = Math.sqrt(distanceSquared)
        if (distance < 0.01) {
          const angle = (i + j) * 2.39996
          dx = Math.cos(angle) * 0.5
          dy = Math.sin(angle) * 0.5
          distance = 0.5
        }
        const push = ((minDistance - distance) / distance) * 0.85
        const px = dx * push
        const py = dy * push
        forceX[i]! -= px
        forceY[i]! -= py
        forceX[j]! += px
        forceY[j]! += py
      }
    }
    for (const edge of graph.edges) {
      const sourceIndex = indexByName.get(edge.source)
      const targetIndex = indexByName.get(edge.target)
      if (sourceIndex === undefined || targetIndex === undefined || sourceIndex === targetIndex)
        continue
      const source = list[sourceIndex]!
      const target = list[targetIndex]!
      const dx = target.x - source.x
      const dy = target.y - source.y
      const distance = Math.hypot(dx, dy) || 1
      const pull = ((distance - 134) / distance) * 0.075
      forceX[sourceIndex]! += dx * pull
      forceY[sourceIndex]! += dy * pull
      forceX[targetIndex]! -= dx * pull
      forceY[targetIndex]! -= dy * pull
    }
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i]!.depth === 0)
        continue
      const point = list[i]!
      const distance = Math.hypot(point.x, point.y) || 1
      const targetRadius = graphDepthRadius(point.depth)
      const pull = (targetRadius - distance) * 0.12
      forceX[i]! += (point.x / distance) * pull
      forceY[i]! += (point.y / distance) * pull
    }
    const strength = 0.34 * (1 - iteration / (12 * 1.3))
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i]!.depth === 0)
        continue
      list[i]!.x += forceX[i]! * strength
      list[i]!.y += forceY[i]! * strength
    }
  }

  for (let iteration = 0; iteration < 4; iteration++) {
    let moved = false
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (nodes[i]!.depth === 0 && nodes[j]!.depth === 0)
          continue
        const a = list[i]!
        const b = list[j]!
        const minDistance = nodes[i]!.depth === 0 || nodes[j]!.depth === 0
          ? 100
          : 72
        let dx = b.x - a.x
        let dy = b.y - a.y
        const distanceSquared = dx * dx + dy * dy
        if (distanceSquared >= minDistance * minDistance)
          continue
        moved = true
        let distance = Math.sqrt(distanceSquared)
        if (distance < 0.01) {
          const angle = i + j
          dx = Math.cos(angle)
          dy = Math.sin(angle)
          distance = 1
        }
        const push = minDistance - distance + 0.5
        const ux = dx / distance
        const uy = dy / distance
        if (nodes[i]!.depth === 0) {
          b.x += ux * push
          b.y += uy * push
        }
        else if (nodes[j]!.depth === 0) {
          a.x -= ux * push
          a.y -= uy * push
        }
        else {
          a.x -= ux * push * 0.5
          a.y -= uy * push * 0.5
          b.x += ux * push * 0.5
          b.y += uy * push * 0.5
        }
      }
    }
    if (!moved)
      break
  }

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!
    const point = list[i]!
    const angle = node.depth === 0
      ? 0
      : Math.atan2(point.y, point.x)
    positions.set(node.name, {
      x: point.x,
      y: point.y,
      depth: node.depth,
      angle,
    })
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
