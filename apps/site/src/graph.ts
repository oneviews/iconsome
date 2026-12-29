import type { RelationKind, RelationMode } from '@iconsome/iconify/relation-types'
import type { GraphData, GraphEdge, GraphNode } from './graph-data.ts'
import type { RelationEngine } from './relations.ts'
import type { SiteIcon } from './site-data.ts'
import {
  buildGraphData,
  GRAPH_CAMERA_SPRING,
  GRAPH_DEFAULT_DOME,
  GRAPH_DEFAULT_LEVELS,
  GRAPH_MAX_LEVELS,
  GRAPH_MAX_ZOOM,
  GRAPH_MIN_LEVELS,
  GRAPH_MIN_ZOOM,
  GRAPH_NODE_SPRING,
  layoutDomeGrid,
  layoutGraphNodes,
  projectDomePoint,
  stepSpring,
} from './graph-data.ts'

export interface GraphViewOptions {
  prefix: string
  namespaceName: string
  iconsByName: ReadonlyMap<string, SiteIcon>
  engine: RelationEngine
  rootName: string
  searchQuery: string
  searchMatches: ReadonlySet<string>
  onOpenIcon: (icon: SiteIcon) => void
  onFocusChange: (name: string) => void
}

export interface GraphViewState {
  root: string | null
  nodeCount: number
  edgeCount: number
  mode: RelationMode
  levels: number
}

export interface GraphViewHandle {
  destroy: () => void
  focus: (name: string) => void
  updateSearch: (query: string, matches: ReadonlySet<string>) => void
  getState: () => GraphViewState
}

interface NodeMotion {
  x: number
  y: number
  vx: number
  vy: number
  tx: number
  ty: number
  alpha: number
  targetAlpha: number
  moveAt: number
  alphaAt: number
  leaving: boolean
}

interface EdgeMotion {
  edge: GraphEdge
  alpha: number
  targetAlpha: number
  alphaAt: number
  leaving: boolean
}

interface CameraAxis {
  value: number
  velocity: number
}

const HISTORY_LIMIT = 30
const PAN_LIMIT = 1600
const DRAG_THRESHOLD = 5
const DOME_MERIDIAN_COUNT = 8
const DOME_RING_COUNT = 5

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function kindLabel(kind: RelationKind): string {
  if (kind === 'both')
    return 'Semantic + Visual'
  return kind === 'visual'
    ? 'Visual'
    : 'Semantic'
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function hashUnit(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) / 4294967295
}

export function mountGraphView(container: HTMLElement, options: GraphViewOptions): GraphViewHandle {
  const initialLevels = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 680px)').matches
    ? 2
    : GRAPH_DEFAULT_LEVELS
  container.innerHTML = `<div class="graph-view">
    <div class="graph-stage" data-role="graph-stage" tabindex="0" aria-label="Interactive fisheye icon relation graph">
      <div class="graph-hud graph-hud-top">
        <div class="graph-pill graph-meta">
          <span class="graph-badge">Experimental</span>
          <span class="graph-stats" data-role="graph-stats"></span>
        </div>
        <div class="graph-hud-top-right">
          <div class="graph-pill graph-search-pill">
            <label class="graph-search-only">
              <input type="checkbox" data-role="graph-search-only" />
              <span>Search only</span>
            </label>
          </div>
          <div class="graph-pill graph-history" role="group" aria-label="Graph navigation history">
            <button type="button" class="graph-icon-button" data-graph-history="back" aria-label="Previous icon" title="Back (Backspace)">←</button>
            <button type="button" class="graph-icon-button" data-graph-history="forward" aria-label="Next icon" title="Forward (Alt+→)">→</button>
          </div>
        </div>
      </div>
      <svg class="graph-edges" data-role="graph-edges" aria-hidden="true">
        <g class="dome-meridians" data-role="dome-meridians">${Array.from({ length: DOME_MERIDIAN_COUNT }, (_, index) => `<path class="dome-line" data-dome-meridian="${index}"></path>`).join('')}</g>
        <g class="dome-rings" data-role="dome-rings">${Array.from({ length: DOME_RING_COUNT }, (_, index) => `<path class="dome-ring" data-dome-ring="${index}"></path>`).join('')}</g>
        <g class="graph-edge-layer" data-role="graph-edge-layer"></g>
        <g class="graph-arrows" data-role="graph-arrows"></g>
      </svg>
      <div class="graph-nodes" data-role="graph-nodes"></div>
      <div class="graph-hud graph-hud-bottom">
        <div class="graph-pill graph-controls">
          <div class="graph-group" role="group" aria-label="Relation type">
            <button type="button" class="graph-seg" data-graph-mode="all" aria-pressed="true">All</button>
            <button type="button" class="graph-seg" data-graph-mode="semantic" aria-pressed="false"><span class="graph-legend-dot dot-semantic" aria-hidden="true"></span>Semantic</button>
            <button type="button" class="graph-seg" data-graph-mode="visual" aria-pressed="false"><span class="graph-legend-dot dot-visual" aria-hidden="true"></span>Visual</button>
          </div>
          <span class="graph-divider" aria-hidden="true"></span>
          <div class="graph-group graph-levels" role="group" aria-label="Network depth">
            <span class="graph-field-label">Levels</span>
            ${[2, 3, 4, 5].map(level => `<button type="button" class="graph-seg graph-seg-num" data-graph-level="${level}" aria-pressed="${level === initialLevels}">${level}</button>`).join('')}
          </div>
          <span class="graph-divider" aria-hidden="true"></span>
          <label class="graph-slider-wrap">
            <span class="graph-field-label">Fisheye</span>
            <input type="range" class="graph-slider" data-role="graph-fisheye" min="0" max="2.6" step="0.05" value="${GRAPH_DEFAULT_DOME}" aria-label="Fisheye lens distortion strength" />
          </label>
        </div>
        <div class="graph-pill graph-inspector" data-role="graph-inspector" aria-live="polite"></div>
        <div class="graph-pill graph-zoom" role="group" aria-label="Graph zoom">
          <button type="button" class="graph-icon-button" data-graph-zoom="out" aria-label="Zoom out" title="Zoom out">−</button>
          <button type="button" class="graph-zoom-value" data-role="graph-zoom-level" data-graph-zoom="reset" aria-label="Reset zoom and center graph" title="Recenter canvas (0)">100%</button>
          <button type="button" class="graph-icon-button" data-graph-zoom="in" aria-label="Zoom in" title="Zoom in">+</button>
        </div>
      </div>
    </div>
  </div>`

  const stage = container.querySelector<HTMLElement>('[data-role="graph-stage"]')!
  const edgesSvg = container.querySelector<SVGSVGElement>('[data-role="graph-edges"]')!
  const edgeLayer = container.querySelector<SVGGElement>('[data-role="graph-edge-layer"]')!
  const arrowsLayer = container.querySelector<SVGGElement>('[data-role="graph-arrows"]')!
  const domeRingPaths = Array.from(container.querySelectorAll<SVGPathElement>('[data-dome-ring]'))
  const domeMeridianPaths = Array.from(container.querySelectorAll<SVGPathElement>('[data-dome-meridian]'))
  const nodesLayer = container.querySelector<HTMLElement>('[data-role="graph-nodes"]')!
  const stats = container.querySelector<HTMLElement>('[data-role="graph-stats"]')!
  const inspector = container.querySelector<HTMLElement>('[data-role="graph-inspector"]')!
  const fisheyeInput = container.querySelector<HTMLInputElement>('[data-role="graph-fisheye"]')!
  const searchOnlyInput = container.querySelector<HTMLInputElement>('[data-role="graph-search-only"]')!
  const zoomLevel = container.querySelector<HTMLElement>('[data-role="graph-zoom-level"]')!
  const historyBack = container.querySelector<HTMLButtonElement>('[data-graph-history="back"]')!
  const historyForward = container.querySelector<HTMLButtonElement>('[data-graph-history="forward"]')!

  const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  let destroyed = false
  let mode: RelationMode = 'all'
  let levels = initialLevels
  let fisheyeTarget = GRAPH_DEFAULT_DOME
  let fisheye = GRAPH_DEFAULT_DOME
  let searchQuery = options.searchQuery
  let searchMatches = new Set(options.searchMatches)
  let searchOnly = false
  let hovered: string | null = null
  let rootName = options.rootName
  let graph: GraphData = { root: null, nodes: [], edges: [] }
  let layout = new Map<string, { x: number, y: number, depth: number, angle: number }>()
  let layoutWidth = 0
  let layoutHeight = 0
  let history: string[] = []
  let historyIndex = -1
  let drag: { pointerId: number, startX: number, startY: number, lastX: number, lastY: number, lastTime: number, moved: boolean } | null = null
  let momentumX = 0
  let momentumY = 0
  let animationFrame: number | undefined
  let lastFrameTime = 0
  let lastDomeKey = ''

  const cameraX: CameraAxis = { value: 0, velocity: 0 }
  const cameraY: CameraAxis = { value: 0, velocity: 0 }
  const cameraZoom: CameraAxis = { value: 1, velocity: 0 }
  const cameraTarget = { x: 0, y: 0, zoom: 1 }
  const nodeMotions = new Map<string, NodeMotion>()
  const edgeMotions = new Map<string, EdgeMotion>()
  const nodeMeta = new Map<string, GraphNode>()
  const nodeElements = new Map<string, HTMLButtonElement>()
  const edgeElements = new Map<string, SVGPathElement>()
  const arrowElements = new Map<string, SVGPathElement>()

  let highlightFocus: string | null = null
  let highlightNeighbors = new Set<string>()
  let highlightEdges = new Set<string>()

  function iconFor(name: string): SiteIcon | undefined {
    return options.iconsByName.get(name)
  }

  function ensureLayout(width: number, height: number): void {
    if (layoutWidth === Math.round(width) && layoutHeight === Math.round(height) && layout.size > 0)
      return
    layoutWidth = Math.round(width)
    layoutHeight = Math.round(height)
    layout = layoutGraphNodes(graph, width, height)
  }

  function stageSize(): { width: number, height: number } {
    const rect = stage.getBoundingClientRect()
    return {
      width: Math.max(320, Math.round(rect.width || stage.clientWidth || 900)),
      height: Math.max(360, Math.round(rect.height || stage.clientHeight || 560)),
    }
  }

  function setSearchOnlyEnabled(): void {
    const enabled = searchQuery.trim() !== '' && searchMatches.size > 0
    searchOnlyInput.disabled = !enabled
    if (!enabled && searchOnly) {
      searchOnly = false
      searchOnlyInput.checked = false
    }
    searchOnlyInput.checked = searchOnly
  }

  function updateHistoryButtons(): void {
    historyBack.disabled = historyIndex <= 0
    historyForward.disabled = historyIndex < 0 || historyIndex >= history.length - 1
  }

  function updateModeButtons(): void {
    for (const button of container.querySelectorAll<HTMLButtonElement>('[data-graph-mode]'))
      button.setAttribute('aria-pressed', String(button.getAttribute('data-graph-mode') === mode))
  }

  function updateLevelButtons(): void {
    for (const button of container.querySelectorAll<HTMLButtonElement>('[data-graph-level]'))
      button.setAttribute('aria-pressed', String(Number(button.getAttribute('data-graph-level')) === levels))
  }

  function nodeTooltip(meta: GraphNode): string {
    const parts: string[] = [meta.reference]
    if (meta.kind)
      parts.push(kindLabel(meta.kind))
    else if (meta.isRoot)
      parts.push('当前焦点')
    else if (meta.isSearchMatch)
      parts.push('匹配')
    parts.push(`深度 ${meta.depth}`)
    if (meta.score !== undefined)
      parts.push(`${Math.round(meta.score * 100)}%`)
    return parts.join(' · ')
  }

  function updateStats(): void {
    const matchNote = searchQuery.trim() !== '' && searchMatches.size > 0
      ? ` · ${searchMatches.size} matches`
      : ''
    stats.textContent = `${graph.nodes.length} icons · ${graph.edges.length} links${matchNote}`
  }

  function createNodeElement(name: string, meta: GraphNode): HTMLButtonElement {
    const icon = iconFor(name)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'graph-node'
    button.dataset.graphNode = name
    button.dataset.tooltip = nodeTooltip(meta)
    button.dataset.depth = String(meta.depth)
    button.style.left = '0'
    button.style.top = '0'
    button.addEventListener('click', () => {
      setRoot(name, true)
    })
    button.addEventListener('dblclick', (event) => {
      event.preventDefault()
      if (icon)
        options.onOpenIcon(icon)
    })
    button.addEventListener('pointerenter', () => {
      hovered = name
      updateHighlight()
    })
    button.addEventListener('pointerleave', () => {
      if (hovered === name) {
        hovered = null
        updateHighlight()
      }
    })
    button.addEventListener('focus', () => {
      hovered = name
      updateHighlight()
    })
    button.addEventListener('blur', () => {
      if (hovered === name) {
        hovered = null
        updateHighlight()
      }
    })
    button.innerHTML = `<span class="graph-node-icon" aria-hidden="true">${icon?.svg ?? ''}</span>`
    return button
  }

  function syncNodeElement(name: string, meta: GraphNode): void {
    let element = nodeElements.get(name)
    if (!element) {
      element = createNodeElement(name, meta)
      nodeElements.set(name, element)
      nodesLayer.append(element)
    }
    element.dataset.tooltip = nodeTooltip(meta)
    element.dataset.depth = String(meta.depth)
    element.setAttribute('aria-label', `${meta.reference}${meta.isRoot ? '（当前焦点）' : ''}`)
    element.classList.toggle('is-root', meta.isRoot)
    element.classList.toggle('is-search', searchMatches.has(name))
    if (meta.kind) {
      element.classList.remove('kind-semantic', 'kind-visual', 'kind-both')
      element.classList.add(`kind-${meta.kind}`)
    }
  }

  function syncElements(): void {
    for (const [name, meta] of nodeMeta) {
      if (!nodeMotions.has(name))
        continue
      syncNodeElement(name, meta)
    }
    for (const [name, element] of nodeElements) {
      if (!nodeMotions.has(name)) {
        element.remove()
        nodeElements.delete(name)
      }
    }
    for (const [id, motion] of edgeMotions) {
      let path = edgeElements.get(id)
      if (!path) {
        path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        path.setAttribute('class', `graph-edge edge-${motion.edge.kind}`)
        path.dataset.graphEdge = id
        edgeLayer.append(path)
        edgeElements.set(id, path)
      }
      else {
        path.setAttribute('class', `graph-edge edge-${motion.edge.kind}`)
      }
    }
    for (const [id, path] of edgeElements) {
      if (!edgeMotions.has(id)) {
        path.remove()
        edgeElements.delete(id)
      }
    }
    for (const [id, motion] of edgeMotions) {
      let arrow = arrowElements.get(id)
      if (!arrow) {
        arrow = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        arrow.setAttribute('d', 'M -4.5 -2.4 L 0 0 L -4.5 2.4 Z')
        arrow.classList.add('graph-arrow', `arrow-${motion.edge.kind}`)
        arrowsLayer.append(arrow)
        arrowElements.set(id, arrow)
      }
      else {
        arrow.setAttribute('class', `graph-arrow arrow-${motion.edge.kind}`)
      }
      arrow.style.opacity = '0'
    }
    for (const [id, arrow] of arrowElements) {
      if (!edgeMotions.has(id)) {
        arrow.remove()
        arrowElements.delete(id)
      }
    }
  }

  function nodeMotionFor(name: string): NodeMotion | undefined {
    return nodeMotions.get(name)
  }

  function enterDelay(depth: number, name: string): number {
    return Math.round(Math.min(4, Math.max(0, depth)) * 34 + hashUnit(name) * 28)
  }

  function moveDelay(depth: number): number {
    return Math.round(25 + Math.min(4, Math.max(0, depth)) * 16)
  }

  function advanceAxis(axis: CameraAxis, target: number, dt: number): boolean {
    return stepSpring(axis, target, dt, GRAPH_CAMERA_SPRING)
  }

  function advanceNodeMotion(motion: NodeMotion, dt: number): boolean {
    const xAxis: CameraAxis = { value: motion.x, velocity: motion.vx }
    const yAxis: CameraAxis = { value: motion.y, velocity: motion.vy }
    const activeX = stepSpring(xAxis, motion.tx, dt, GRAPH_NODE_SPRING)
    const activeY = stepSpring(yAxis, motion.ty, dt, GRAPH_NODE_SPRING)
    motion.x = xAxis.value
    motion.vx = xAxis.velocity
    motion.y = yAxis.value
    motion.vy = yAxis.velocity
    return activeX || activeY
  }

  function rebuild(options2: { resetHistory?: boolean } = {}): void {
    const now = performance.now()
    graph = buildGraphData({
      engine: options.engine,
      rootName,
      mode,
      levels,
      searchMatches,
      searchOnly,
    })
    if (!graph.root) {
      rootName = options.rootName
      nodeMotions.clear()
      edgeMotions.clear()
      nodeMeta.clear()
      nodeElements.clear()
      edgeElements.clear()
      arrowElements.clear()
      nodesLayer.innerHTML = ''
      edgeLayer.innerHTML = ''
      arrowsLayer.innerHTML = ''
      layout = new Map()
      layoutWidth = 0
      layoutHeight = 0
      updateStats()
      inspector.innerHTML = '<span class="graph-inspector-hint">没有可展示的关联图标</span>'
      return
    }
    rootName = graph.root
    updateModeButtons()
    updateLevelButtons()
    updateStats()
    setSearchOnlyEnabled()
    layout = new Map()
    layoutWidth = 0
    layoutHeight = 0
    const { width, height } = stageSize()
    ensureLayout(width, height)

    const newNodeNames = new Set(graph.nodes.map(node => node.name))
    for (const [name, meta] of nodeMeta) {
      if (newNodeNames.has(name))
        continue
      const motion = nodeMotions.get(name)
      if (!motion || motion.leaving)
        continue
      motion.leaving = true
      motion.targetAlpha = 0
      motion.alphaAt = now + 18 + Math.round(hashUnit(name) * 22)
      motion.moveAt = now
      motion.vx = 0
      motion.vy = 0
      const distance = Math.hypot(motion.x, motion.y)
      const angle = distance > 0.01
        ? Math.atan2(motion.y, motion.x)
        : hashUnit(name) * Math.PI * 2
      motion.tx = motion.x + Math.cos(angle) * 24
      motion.ty = motion.y + Math.sin(angle) * 24
      void meta
    }

    for (const node of graph.nodes) {
      const target = layout.get(node.name) ?? {
        x: 0,
        y: 0,
        depth: node.depth,
        angle: 0,
      }
      nodeMeta.set(node.name, node)
      const existing = nodeMotions.get(node.name)
      if (existing) {
        const wasLeaving = existing.leaving
        existing.leaving = false
        existing.targetAlpha = 1
        existing.tx = target.x
        existing.ty = target.y
        existing.alphaAt = now
        existing.moveAt = now + (node.isRoot
          ? 0
          : moveDelay(node.depth))
        existing.vx = 0
        existing.vy = 0
        if (node.isRoot) {
          existing.x = target.x
          existing.y = target.y
          existing.alpha = 1
        }
        else if (wasLeaving) {
          existing.alphaAt = now + 40
        }
      }
      else {
        const initialX = node.isRoot
          ? target.x
          : target.x * 0.62
        const initialY = node.isRoot
          ? target.y
          : target.y * 0.62
        const delay = node.isRoot
          ? 0
          : enterDelay(node.depth, node.name)
        nodeMotions.set(node.name, {
          x: initialX,
          y: initialY,
          vx: 0,
          vy: 0,
          tx: target.x,
          ty: target.y,
          alpha: node.isRoot
            ? 1
            : 0,
          targetAlpha: 1,
          moveAt: now + (node.isRoot
            ? 0
            : moveDelay(node.depth)),
          alphaAt: now + delay,
          leaving: false,
        })
      }
    }

    const newEdgeIds = new Set(graph.edges.map(edge => edge.id))
    for (const [id, motion] of edgeMotions) {
      if (!newEdgeIds.has(id) && !motion.leaving) {
        motion.leaving = true
        motion.targetAlpha = 0
        motion.alphaAt = now + 12
      }
    }
    for (const edge of graph.edges) {
      const existing = edgeMotions.get(edge.id)
      if (existing) {
        existing.edge = edge
        existing.leaving = false
        existing.targetAlpha = 1
        existing.alphaAt = now
      }
      else {
        edgeMotions.set(edge.id, {
          edge,
          alpha: 0,
          targetAlpha: 1,
          alphaAt: now + 24 + Math.min(60, (layout.get(edge.source)?.depth ?? 1) * 18),
          leaving: false,
        })
      }
    }

    syncElements()
    if (options2.resetHistory === true) {
      history = [rootName]
      historyIndex = 0
      updateHistoryButtons()
    }
    updateHighlight()
    requestFrame()
  }

  function advanceFrame(now: number, dt: number, snap: boolean): boolean {
    let active = false
    if (snap) {
      cameraX.value = cameraTarget.x
      cameraX.velocity = 0
      cameraY.value = cameraTarget.y
      cameraY.velocity = 0
      cameraZoom.value = cameraTarget.zoom
      cameraZoom.velocity = 0
      momentumX = 0
      momentumY = 0
      fisheye = fisheyeTarget
    }
    else {
      if (!drag && (Math.abs(momentumX) > 0.05 || Math.abs(momentumY) > 0.05)) {
        cameraTarget.x = clamp(cameraTarget.x + (momentumX * dt) / 16, -PAN_LIMIT, PAN_LIMIT)
        cameraTarget.y = clamp(cameraTarget.y + (momentumY * dt) / 16, -PAN_LIMIT, PAN_LIMIT)
        const decay = 0.88 ** (dt / 16)
        momentumX *= decay
        momentumY *= decay
        if (Math.abs(momentumX) <= 0.05)
          momentumX = 0
        if (Math.abs(momentumY) <= 0.05)
          momentumY = 0
        active = true
      }
      active = advanceAxis(cameraX, cameraTarget.x, dt) || active
      active = advanceAxis(cameraY, cameraTarget.y, dt) || active
      active = advanceAxis(cameraZoom, cameraTarget.zoom, dt) || active
      const domeDiff = fisheyeTarget - fisheye
      if (Math.abs(domeDiff) > 0.002) {
        fisheye += domeDiff * (1 - Math.exp(-dt / 80))
        active = true
      }
      else {
        fisheye = fisheyeTarget
      }
    }

    for (const motion of nodeMotions.values()) {
      if (snap) {
        motion.x = motion.tx
        motion.y = motion.ty
        motion.vx = 0
        motion.vy = 0
        motion.alpha = motion.targetAlpha
        continue
      }
      if (now >= motion.moveAt) {
        if (advanceNodeMotion(motion, dt))
          active = true
      }
      else {
        active = true
      }
      if (motion.leaving) {
        if (now < motion.alphaAt) {
          active = true
        }
        else if (motion.alpha > 0.012) {
          motion.alpha += (0 - motion.alpha) * (1 - Math.exp(-dt / 105))
          if (motion.alpha <= 0.012)
            motion.alpha = 0
          else
            active = true
        }
      }
      else if (now < motion.alphaAt) {
        active = true
      }
      else if (Math.abs(motion.targetAlpha - motion.alpha) > 0.012) {
        motion.alpha += (motion.targetAlpha - motion.alpha) * (1 - Math.exp(-dt / 88))
        if (Math.abs(motion.targetAlpha - motion.alpha) <= 0.012)
          motion.alpha = motion.targetAlpha
        else
          active = true
      }
      else {
        motion.alpha = motion.targetAlpha
      }
    }

    for (const [id, motion] of edgeMotions) {
      if (snap) {
        motion.alpha = motion.targetAlpha
      }
      else if (now < motion.alphaAt) {
        active = true
      }
      else if (Math.abs(motion.targetAlpha - motion.alpha) > 0.012) {
        const speed = motion.leaving
          ? 82
          : 105
        motion.alpha += (motion.targetAlpha - motion.alpha) * (1 - Math.exp(-dt / speed))
        if (Math.abs(motion.targetAlpha - motion.alpha) <= 0.012)
          motion.alpha = motion.targetAlpha
        else
          active = true
      }
      else {
        motion.alpha = motion.targetAlpha
      }
      if (motion.leaving && motion.alpha <= 0.012 && (snap || now >= motion.alphaAt)) {
        edgeMotions.delete(id)
        const path = edgeElements.get(id)
        if (path) {
          path.remove()
          edgeElements.delete(id)
        }
        const arrow = arrowElements.get(id)
        if (arrow) {
          arrow.remove()
          arrowElements.delete(id)
        }
      }
    }

    for (const [name, motion] of nodeMotions) {
      if (motion.leaving && motion.alpha <= 0.012 && (snap || now >= motion.alphaAt)) {
        nodeMotions.delete(name)
        nodeMeta.delete(name)
        const element = nodeElements.get(name)
        if (element) {
          element.remove()
          nodeElements.delete(name)
        }
      }
    }
    return active
  }

  function renderFrame(): void {
    if (destroyed)
      return
    const { width, height } = stageSize()
    ensureLayout(width, height)
    edgesSvg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    edgesSvg.setAttribute('width', String(width))
    edgesSvg.setAttribute('height', String(height))
    const projectionOptions = {
      width,
      height,
      cameraX: cameraX.value,
      cameraY: cameraY.value,
      zoom: cameraZoom.value,
      dome: fisheye,
    }
    const domeKey = `${Math.round(cameraX.value)}:${Math.round(cameraY.value)}:${Math.round(cameraZoom.value * 200)}:${Math.round(fisheye * 100)}:${width}:${height}`
    if (domeKey !== lastDomeKey) {
      lastDomeKey = domeKey
      const grid = layoutDomeGrid(
        { x: cameraX.value, y: cameraY.value, zoom: cameraZoom.value },
        { width, height },
        fisheye,
      )
      for (let index = 0; index < domeRingPaths.length; index++)
        domeRingPaths[index]!.setAttribute('d', grid.rings[index] ?? '')
      for (let index = 0; index < domeMeridianPaths.length; index++)
        domeMeridianPaths[index]!.setAttribute('d', grid.meridians[index] ?? '')
    }

    const focusName = highlightFocus
    const projections = new Map<string, ReturnType<typeof projectDomePoint>>()
    for (const [name, motion] of nodeMotions) {
      const meta = nodeMeta.get(name)
      const element = nodeElements.get(name)
      if (!meta || !element)
        continue
      const projected = projectDomePoint({ x: motion.x, y: motion.y }, projectionOptions)
      projections.set(name, projected)
      const isFocus = focusName === name
      const isNeighbor = highlightNeighbors.has(name)
      const highlightFactor = focusName && !isFocus && !isNeighbor
        ? 0.34
        : 1
      const opacity = Math.min(1, projected.opacity * motion.alpha * highlightFactor)
      const visible = projected.visible && opacity > 0.01 && !motion.leaving
      const scale = projected.scale
      const tiltFactor = isFocus
        ? 0.15
        : 1
      const tiltX = projected.tiltX * tiltFactor
      const tiltY = projected.tiltY * tiltFactor
      const tilted = Math.abs(tiltX) > 0.35 || Math.abs(tiltY) > 0.35
      element.style.transform = tilted
        ? `translate3d(${projected.x.toFixed(2)}px,${projected.y.toFixed(2)}px,0) translate(-50%,-50%) perspective(1100px) rotateX(${tiltX.toFixed(1)}deg) rotateY(${tiltY.toFixed(1)}deg) scale(${scale.toFixed(3)})`
        : `translate3d(${projected.x.toFixed(2)}px,${projected.y.toFixed(2)}px,0) translate(-50%,-50%) scale(${scale.toFixed(3)})`
      element.style.opacity = opacity.toFixed(2)
      element.style.zIndex = String(isFocus
        ? 500
        : meta.isRoot
          ? 310
          : Math.max(10, Math.round(200 - projected.radialDist * 120 - meta.depth * 14)))
      element.style.pointerEvents = visible ? 'auto' : 'none'
      element.classList.toggle('is-hovered', isFocus)
      element.classList.toggle('is-neighbor', isNeighbor)
      element.classList.toggle('is-dimmed', Boolean(focusName) && !isFocus && !isNeighbor)
      element.classList.toggle('is-leaving', motion.leaving)
    }

    for (const [id, motion] of edgeMotions) {
      const path = edgeElements.get(id)
      if (!path)
        continue
      const edge = motion.edge
      const sourceMotion = nodeMotionFor(edge.source)
      const targetMotion = nodeMotionFor(edge.target)
      if (!sourceMotion || !targetMotion) {
        path.style.opacity = '0'
        continue
      }
      const sourceProjected = projections.get(edge.source)
        ?? projectDomePoint({ x: sourceMotion.x, y: sourceMotion.y }, projectionOptions)
      const targetProjected = projections.get(edge.target)
        ?? projectDomePoint({ x: targetMotion.x, y: targetMotion.y }, projectionOptions)
      const midpoint = projectDomePoint({
        x: (sourceMotion.x + targetMotion.x) * 0.5,
        y: (sourceMotion.y + targetMotion.y) * 0.5,
      }, projectionOptions)
      const controlX = midpoint.x * 2 - (sourceProjected.x + targetProjected.x) * 0.5
      const controlY = midpoint.y * 2 - (sourceProjected.y + targetProjected.y) * 0.5
      path.setAttribute('d', `M ${sourceProjected.x.toFixed(1)} ${sourceProjected.y.toFixed(1)} Q ${controlX.toFixed(1)} ${controlY.toFixed(1)} ${targetProjected.x.toFixed(1)} ${targetProjected.y.toFixed(1)}`)
      const highlighted = highlightEdges.has(edge.id)
      const endpointOpacity = Math.min(sourceProjected.opacity, targetProjected.opacity)
      const baseOpacity = endpointOpacity * Math.min(sourceMotion.alpha, targetMotion.alpha) * motion.alpha
      const sourceMeta = nodeMeta.get(edge.source)
      const targetMeta = nodeMeta.get(edge.target)
      const edgeDepth = Math.min(sourceMeta?.depth ?? 1, targetMeta?.depth ?? 1)
      const depthWeight = edgeDepth <= 1
        ? 0.18
        : edgeDepth === 2
          ? 0.12
          : edgeDepth === 3
            ? 0.08
            : 0.05
      const opacity = focusName
        ? highlighted
          ? Math.min(0.72, baseOpacity * 0.68)
          : Math.min(0.08, baseOpacity * depthWeight * 0.22)
        : Math.min(0.24, baseOpacity * depthWeight)
      path.style.opacity = opacity.toFixed(2)
      path.classList.toggle('is-highlighted', highlighted)
      path.classList.toggle('is-dimmed', Boolean(focusName) && !highlighted)
      const arrow = arrowElements.get(id)
      if (arrow) {
        const arrowVisible = Boolean(focusName) && highlighted && opacity > 0.03
        arrow.style.opacity = arrowVisible
          ? Math.min(0.72, opacity * 1.05).toFixed(2)
          : '0'
        if (arrowVisible) {
          const dx = targetProjected.x - controlX
          const dy = targetProjected.y - controlY
          const length = Math.hypot(dx, dy) || 1
          const ux = dx / length
          const uy = dy / length
          const nodeDepth = targetMeta?.depth ?? 1
          const offset = targetMeta?.isRoot
            ? 25
            : nodeDepth <= 1
              ? 20
              : nodeDepth === 2
                ? 16
                : 12
          const tipX = targetProjected.x - ux * offset
          const tipY = targetProjected.y - uy * offset
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI
          arrow.setAttribute('transform', `translate(${tipX.toFixed(1)} ${tipY.toFixed(1)}) rotate(${angle.toFixed(1)})`)
        }
        arrow.classList.toggle('is-highlighted', arrowVisible)
      }
    }
    zoomLevel.textContent = `${Math.round(cameraZoom.value * 100)}%`
  }

  function requestFrame(immediate = false): void {
    if (destroyed)
      return
    if (reduceMotion) {
      const now = performance.now()
      advanceFrame(now, 0, true)
      renderFrame()
      stage.classList.add('is-settled')
      if (immediate)
        lastFrameTime = 0
      return
    }
    if (animationFrame !== undefined)
      return
    stage.classList.remove('is-settled')
    animationFrame = requestAnimationFrame(stepAnimation)
  }

  function stepAnimation(now: number): void {
    animationFrame = undefined
    if (destroyed)
      return
    const dt = lastFrameTime > 0
      ? Math.min(48, Math.max(4, now - lastFrameTime))
      : 16
    lastFrameTime = now
    const active = advanceFrame(now, dt, false)
    renderFrame()
    if (active) {
      animationFrame = requestAnimationFrame(stepAnimation)
    }
    else {
      lastFrameTime = 0
      stage.classList.add('is-settled')
    }
  }

  function edgeNeighbors(edge: GraphEdge, name: string): string | null {
    if (edge.source === name)
      return edge.target
    if (edge.target === name)
      return edge.source
    return null
  }

  function updateHighlight(): void {
    const focusName = hovered
    highlightFocus = focusName
    highlightEdges = new Set<string>()
    highlightNeighbors = new Set<string>()
    if (focusName) {
      for (const edge of graph.edges) {
        const neighbor = edgeNeighbors(edge, focusName)
        if (!neighbor)
          continue
        highlightEdges.add(edge.id)
        highlightNeighbors.add(neighbor)
      }
    }
    updateInspector(focusName)
    requestFrame()
  }

  function updateInspector(focusName: string | null): void {
    const nodeName = focusName ?? rootName
    const node = graph.nodes.find(item => item.name === nodeName) ?? nodeMeta.get(nodeName)
    if (!node) {
      inspector.hidden = true
      inspector.innerHTML = ''
      return
    }
    inspector.hidden = false
    const icon = iconFor(node.name)
    const kinds = node.kind
      ? kindLabel(node.kind)
      : ''
    const score = node.score === undefined
      ? ''
      : `${Math.round(node.score * 100)}%`
    const detail = node.isRoot
      ? 'Selected'
      : node.isSearchMatch
        ? 'Match'
        : 'Related'
    const openLabel = icon
      ? `打开 ${node.reference}`
      : node.reference
    inspector.innerHTML = `<div class="graph-inspector-main">
      <code class="graph-inspector-ref">${escapeHtml(node.reference)}</code>
      <span class="graph-inspector-kind">${escapeHtml(kinds || detail)}</span>
      ${score
        ? `<span class="graph-inspector-score">${escapeHtml(score)}</span>`
        : ''}
      ${icon
        ? `<button type="button" class="graph-seg" data-graph-open="${escapeHtml(node.name)}" aria-label="${escapeHtml(openLabel)}">详情</button>`
        : ''}
    </div>`
  }

  function setRoot(name: string, pushHistory: boolean): void {
    const resolved = options.engine.resolveGlyphName(name)
    if (!resolved || resolved === rootName)
      return
    rootName = resolved
    if (pushHistory) {
      const next = history.slice(0, historyIndex + 1)
      if (next[next.length - 1] !== rootName) {
        next.push(rootName)
        while (next.length > HISTORY_LIMIT)
          next.shift()
      }
      history = next
      historyIndex = next.length - 1
      updateHistoryButtons()
    }
    hovered = null
    cameraTarget.x = 0
    cameraTarget.y = 0
    momentumX = 0
    momentumY = 0
    rebuild()
    options.onFocusChange(rootName)
  }

  function updateZoom(delta: number): void {
    cameraTarget.zoom = clamp(cameraTarget.zoom + delta, GRAPH_MIN_ZOOM, GRAPH_MAX_ZOOM)
    requestFrame()
  }

  function resetView(): void {
    cameraTarget.x = 0
    cameraTarget.y = 0
    cameraTarget.zoom = 1
    momentumX = 0
    momentumY = 0
    requestFrame()
  }

  function updateSearchState(query: string, matches: ReadonlySet<string>): void {
    searchQuery = query
    searchMatches = new Set(matches)
    if (searchOnly) {
      rebuild()
      return
    }
    setSearchOnlyEnabled()
    for (const node of graph.nodes) {
      const element = nodeElements.get(node.name)
      if (element)
        element.classList.toggle('is-search', searchMatches.has(node.name))
    }
    updateStats()
    updateHighlight()
  }

  function retargetLayout(): void {
    const { width, height } = stageSize()
    layout = new Map()
    layoutWidth = 0
    ensureLayout(width, height)
    const now = performance.now()
    for (const node of graph.nodes) {
      const motion = nodeMotions.get(node.name)
      const target = layout.get(node.name)
      if (!motion || !target)
        continue
      motion.tx = target.x
      motion.ty = target.y
      motion.moveAt = now + (node.isRoot
        ? 0
        : moveDelay(node.depth))
    }
    requestFrame()
  }

  container.addEventListener('click', (event) => {
    const target = event.target as Element | null
    const openButton = target?.closest<HTMLElement>('[data-graph-open]')
    if (openButton) {
      const icon = iconFor(openButton.getAttribute('data-graph-open') ?? '')
      if (icon)
        options.onOpenIcon(icon)
      return
    }
    const modeButton = target?.closest<HTMLButtonElement>('[data-graph-mode]')
    if (modeButton) {
      const nextMode = modeButton.getAttribute('data-graph-mode')
      if (nextMode === 'all' || nextMode === 'semantic' || nextMode === 'visual') {
        if (mode !== nextMode) {
          mode = nextMode
          rebuild()
        }
      }
      return
    }
    const historyButton = target?.closest<HTMLButtonElement>('[data-graph-history]')
    if (historyButton) {
      const direction = historyButton.getAttribute('data-graph-history')
      if (direction === 'back' && historyIndex > 0) {
        historyIndex--
        rootName = history[historyIndex]!
        hovered = null
        cameraTarget.x = 0
        cameraTarget.y = 0
        updateHistoryButtons()
        rebuild()
        options.onFocusChange(rootName)
      }
      else if (direction === 'forward' && historyIndex < history.length - 1) {
        historyIndex++
        rootName = history[historyIndex]!
        hovered = null
        cameraTarget.x = 0
        cameraTarget.y = 0
        updateHistoryButtons()
        rebuild()
        options.onFocusChange(rootName)
      }
      return
    }
    const levelButton = target?.closest<HTMLButtonElement>('[data-graph-level]')
    if (levelButton) {
      const parsed = Number(levelButton.getAttribute('data-graph-level'))
      if (Number.isFinite(parsed)) {
        levels = Math.max(GRAPH_MIN_LEVELS, Math.min(GRAPH_MAX_LEVELS, parsed))
        updateLevelButtons()
        rebuild()
      }
      return
    }
    const zoomButton = target?.closest<HTMLButtonElement>('[data-graph-zoom]')
    if (zoomButton) {
      const action = zoomButton.getAttribute('data-graph-zoom')
      if (action === 'in')
        updateZoom(0.12)
      else if (action === 'out')
        updateZoom(-0.12)
      else
        resetView()
    }
  })

  stage.addEventListener('change', (event) => {
    const target = event.target as HTMLElement | null
    if (target === searchOnlyInput) {
      searchOnly = searchOnlyInput.checked
      rebuild()
    }
  })

  fisheyeInput.addEventListener('input', () => {
    const parsed = Number(fisheyeInput.value)
    fisheyeTarget = Number.isFinite(parsed)
      ? clamp(parsed, 0, 2.6)
      : 0
    requestFrame()
  })

  function clampPan(value: number): number {
    return clamp(value, -PAN_LIMIT, PAN_LIMIT)
  }

  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0)
      return
    const target = event.target as Element | null
    if (target?.closest('.graph-node, button, input, select, label, .graph-inspector'))
      return
    drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: performance.now(),
      moved: false,
    }
    momentumX = 0
    momentumY = 0
    if (typeof stage.setPointerCapture === 'function')
      stage.setPointerCapture(event.pointerId)
  })

  function handlePointerMove(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId)
      return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD)
        return
      drag.moved = true
      stage.classList.add('is-dragging')
    }
    const now = performance.now()
    const elapsed = Math.max(8, now - drag.lastTime)
    const stepX = event.clientX - drag.lastX
    const stepY = event.clientY - drag.lastY
    const zoom = Math.max(0.4, cameraZoom.value)
    const panX = -stepX / zoom
    const panY = -stepY / zoom
    cameraTarget.x = clampPan(cameraTarget.x + panX)
    cameraTarget.y = clampPan(cameraTarget.y + panY)
    const scale = 16 / elapsed
    momentumX = momentumX * 0.45 + panX * scale * 0.55
    momentumY = momentumY * 0.45 + panY * scale * 0.55
    drag.lastX = event.clientX
    drag.lastY = event.clientY
    drag.lastTime = now
    requestFrame()
  }

  function endDrag(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId)
      return
    const moved = drag.moved
    drag = null
    stage.classList.remove('is-dragging')
    if (typeof stage.releasePointerCapture === 'function' && stage.hasPointerCapture(event.pointerId))
      stage.releasePointerCapture(event.pointerId)
    if (moved) {
      const speed = Math.hypot(momentumX, momentumY)
      if (speed > 26) {
        momentumX = (momentumX / speed) * 26
        momentumY = (momentumY / speed) * 26
      }
      requestFrame()
    }
    else {
      momentumX = 0
      momentumY = 0
    }
  }

  stage.addEventListener('pointermove', handlePointerMove)
  stage.addEventListener('pointerup', endDrag)
  stage.addEventListener('pointercancel', endDrag)

  stage.addEventListener('wheel', (event) => {
    event.preventDefault()
    if (event.ctrlKey || event.metaKey) {
      cameraTarget.zoom = clamp(cameraTarget.zoom * Math.exp(-event.deltaY * 0.0045), GRAPH_MIN_ZOOM, GRAPH_MAX_ZOOM)
      requestFrame()
      return
    }
    momentumX = 0
    momentumY = 0
    const scale = 1 / Math.max(0.5, cameraZoom.value)
    cameraTarget.x = clampPan(cameraTarget.x + event.deltaX * scale)
    cameraTarget.y = clampPan(cameraTarget.y + event.deltaY * scale)
    requestFrame()
  }, { passive: false })

  stage.addEventListener('keydown', (event) => {
    if (event.key === 'Backspace' && historyIndex > 0) {
      event.preventDefault()
      historyBack.click()
    }
    else if (event.key === 'ArrowRight' && event.altKey) {
      event.preventDefault()
      historyForward.click()
    }
    else if (event.key === '0' || event.key === 'Home') {
      event.preventDefault()
      resetView()
    }
    else if (event.key === 'Escape') {
      event.preventDefault()
      hovered = null
      updateHighlight()
    }
  })

  const resizeObserver = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => {
        if (destroyed)
          return
        retargetLayout()
      })
    : null
  resizeObserver?.observe(stage)

  history = [rootName]
  historyIndex = 0
  rebuild({ resetHistory: true })

  return {
    destroy(): void {
      destroyed = true
      if (animationFrame !== undefined) {
        cancelAnimationFrame(animationFrame)
        animationFrame = undefined
      }
      resizeObserver?.disconnect()
      container.innerHTML = ''
    },
    focus(name: string): void {
      setRoot(name, true)
    },
    updateSearch(query: string, matches: ReadonlySet<string>): void {
      updateSearchState(query, matches)
    },
    getState(): GraphViewState {
      return {
        root: graph.root,
        nodeCount: graph.nodes.length,
        edgeCount: graph.edges.length,
        mode,
        levels,
      }
    },
  }
}
