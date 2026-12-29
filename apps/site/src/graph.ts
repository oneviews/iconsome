import type { RelationKind, RelationMode } from '@iconsome/iconify/relation-types'
import type { GraphData, GraphEdge } from './graph-data.ts'
import type { RelationEngine } from './relations.ts'
import type { SiteIcon } from './site-data.ts'
import {
  applyFisheye,
  buildGraphData,
  GRAPH_DEFAULT_LEVELS,
  GRAPH_MAX_LEVELS,
  GRAPH_MIN_LEVELS,
  graphNodeRadiusScale,
  layoutGraphNodes,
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

const HISTORY_LIMIT = 30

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

export function mountGraphView(container: HTMLElement, options: GraphViewOptions): GraphViewHandle {
  container.innerHTML = `<div class="graph-view">
    <div class="graph-stage" data-role="graph-stage" tabindex="0" aria-label="Interactive fisheye icon relation graph">
      <div class="graph-hud graph-hud-top">
        <span class="graph-badge">Experimental</span>
        <span class="graph-stats" data-role="graph-stats"></span>
        <div class="graph-history" role="group" aria-label="Graph navigation history">
          <button type="button" class="graph-icon-button" data-graph-history="back" aria-label="Previous icon" title="Back (Backspace)">←</button>
          <button type="button" class="graph-icon-button" data-graph-history="forward" aria-label="Next icon" title="Forward (Alt+→)">→</button>
        </div>
      </div>
      <svg class="graph-edges" data-role="graph-edges" aria-hidden="true"></svg>
      <div class="graph-nodes" data-role="graph-nodes"></div>
      <div class="graph-hud graph-hud-bottom">
        <div class="graph-group" role="group" aria-label="Relation mode">
          <button type="button" class="graph-seg" data-graph-mode="all" aria-pressed="true">All</button>
          <button type="button" class="graph-seg" data-graph-mode="semantic" aria-pressed="false">Semantic</button>
          <button type="button" class="graph-seg" data-graph-mode="visual" aria-pressed="false">Visual</button>
        </div>
        <label class="graph-control">
          <span>Levels</span>
          <select data-role="graph-levels" aria-label="Graph depth levels">
            ${[2, 3, 4, 5].map(level => `<option value="${level}"${level === GRAPH_DEFAULT_LEVELS
              ? ' selected'
              : ''}>${level}</option>`).join('')}
          </select>
        </label>
        <label class="graph-control graph-range-control">
          <span>Fisheye</span>
          <input type="range" data-role="graph-fisheye" min="0" max="1.4" step="0.05" value="0.55" aria-label="Fisheye lens distortion strength" />
        </label>
        <label class="graph-control graph-search-only">
          <input type="checkbox" data-role="graph-search-only" />
          <span>Search only</span>
        </label>
        <div class="graph-group graph-zoom" role="group" aria-label="Graph zoom">
          <button type="button" class="graph-icon-button" data-graph-zoom="out" aria-label="Zoom out">−</button>
          <span class="graph-zoom-value" data-role="graph-zoom-level">100%</span>
          <button type="button" class="graph-icon-button" data-graph-zoom="in" aria-label="Zoom in">+</button>
          <button type="button" class="graph-seg" data-graph-zoom="reset">复位</button>
        </div>
      </div>
      <div class="graph-hud graph-inspector" data-role="graph-inspector" aria-live="polite"></div>
    </div>
  </div>`

  const stage = container.querySelector<HTMLElement>('[data-role="graph-stage"]')!
  const edgesSvg = container.querySelector<SVGSVGElement>('[data-role="graph-edges"]')!
  const nodesLayer = container.querySelector<HTMLElement>('[data-role="graph-nodes"]')!
  const stats = container.querySelector<HTMLElement>('[data-role="graph-stats"]')!
  const inspector = container.querySelector<HTMLElement>('[data-role="graph-inspector"]')!
  const levelsSelect = container.querySelector<HTMLSelectElement>('[data-role="graph-levels"]')!
  const fisheyeInput = container.querySelector<HTMLInputElement>('[data-role="graph-fisheye"]')!
  const searchOnlyInput = container.querySelector<HTMLInputElement>('[data-role="graph-search-only"]')!
  const zoomLevel = container.querySelector<HTMLElement>('[data-role="graph-zoom-level"]')!
  const historyBack = container.querySelector<HTMLButtonElement>('[data-graph-history="back"]')!
  const historyForward = container.querySelector<HTMLButtonElement>('[data-graph-history="forward"]')!

  let destroyed = false
  let mode: RelationMode = 'all'
  let levels = GRAPH_DEFAULT_LEVELS
  let fisheye = 0.55
  let searchQuery = options.searchQuery
  let searchMatches = new Set(options.searchMatches)
  let searchOnly = false
  let hovered: string | null = null
  let panX = 0
  let panY = 0
  let zoom = 1
  let rootName = options.rootName
  let graph: GraphData = { root: null, nodes: [], edges: [] }
  let layout = new Map<string, { x: number, y: number, depth: number, angle: number }>()
  let layoutWidth = 0
  let layoutHeight = 0
  let history: string[] = []
  let historyIndex = -1
  let drag: { pointerId: number, startX: number, startY: number, panX: number, panY: number } | null = null

  const nodeElements = new Map<string, HTMLButtonElement>()
  const edgeElements = new Map<string, SVGPathElement>()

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

  function updateStats(): void {
    const matchNote = searchQuery.trim() !== '' && searchMatches.size > 0
      ? ` · ${searchMatches.size} matches`
      : ''
    stats.textContent = `${graph.nodes.length} icons · ${graph.edges.length} links${matchNote}`
  }

  function rebuild(options2: { resetHistory?: boolean } = {}): void {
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
      nodeElements.clear()
      edgeElements.clear()
      nodesLayer.innerHTML = ''
      edgesSvg.innerHTML = ''
      layout = new Map()
      layoutWidth = 0
      layoutHeight = 0
      updateStats()
      inspector.innerHTML = '<span class="graph-inspector-hint">没有可展示的关联图标</span>'
      return
    }
    rootName = graph.root
    updateModeButtons()
    updateStats()
    setSearchOnlyEnabled()
    layout = new Map()
    layoutWidth = 0
    layoutHeight = 0
    renderElements()
    if (options2.resetHistory === true) {
      history = [rootName]
      historyIndex = 0
      updateHistoryButtons()
    }
    renderGraph()
    updateHighlight()
  }

  function renderElements(): void {
    edgeElements.clear()
    edgesSvg.innerHTML = ''
    for (const edge of graph.edges) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      path.setAttribute('class', `graph-edge edge-${edge.kind}`)
      path.dataset.graphEdge = edge.id
      edgesSvg.append(path)
      edgeElements.set(edge.id, path)
    }
    nodeElements.clear()
    nodesLayer.innerHTML = ''
    const ordered = [...graph.nodes].sort((a, b) => {
      if (a.isRoot !== b.isRoot) {
        return a.isRoot
          ? 1
          : -1
      }
      return a.depth - b.depth
    })
    for (const node of ordered) {
      const icon = iconFor(node.name)
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'graph-node'
      button.dataset.graphNode = node.name
      button.title = `${node.reference}（深度 ${node.depth}）`
      button.setAttribute('aria-label', `${node.reference}${node.isRoot ? '（当前焦点）' : ''}`)
      const classes = ['graph-node']
      if (node.isRoot)
        classes.push('is-root')
      if (searchMatches.has(node.name))
        classes.push('is-search')
      if (node.kind)
        classes.push(`kind-${node.kind}`)
      button.className = classes.join(' ')
      button.innerHTML = `<span class="graph-node-icon" aria-hidden="true">${icon?.svg ?? ''}</span><span class="graph-node-label">${escapeHtml(node.name)}</span>`
      button.addEventListener('click', () => {
        setRoot(node.name, true)
      })
      button.addEventListener('dblclick', (event) => {
        event.preventDefault()
        if (icon)
          options.onOpenIcon(icon)
      })
      button.addEventListener('pointerenter', () => {
        hovered = node.name
        updateHighlight()
      })
      button.addEventListener('pointerleave', () => {
        if (hovered === node.name) {
          hovered = null
          updateHighlight()
        }
      })
      button.addEventListener('focus', () => {
        hovered = node.name
        updateHighlight()
      })
      button.addEventListener('blur', () => {
        if (hovered === node.name) {
          hovered = null
          updateHighlight()
        }
      })
      nodesLayer.append(button)
      nodeElements.set(node.name, button)
    }
  }

  function graphPoint(name: string, centerX: number, centerY: number, radius: number): { x: number, y: number } | null {
    const point = layout.get(name)
    if (!point)
      return null
    const warped = applyFisheye(point, fisheye, radius)
    return {
      x: centerX + warped.x * zoom,
      y: centerY + warped.y * zoom,
    }
  }

  function renderGraph(): void {
    if (destroyed)
      return
    const { width, height } = stageSize()
    ensureLayout(width, height)
    edgesSvg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    edgesSvg.setAttribute('width', String(width))
    edgesSvg.setAttribute('height', String(height))
    const centerX = width / 2 + panX
    const centerY = height / 2 + panY
    const radius = Math.min(width, height) * 0.56
    for (const node of graph.nodes) {
      const element = nodeElements.get(node.name)
      if (!element)
        continue
      const point = graphPoint(node.name, centerX, centerY, radius)
      if (!point)
        continue
      const scale = graphNodeRadiusScale(node.depth, node.isRoot, searchMatches.has(node.name)) * zoom
      element.style.left = `${point.x.toFixed(1)}px`
      element.style.top = `${point.y.toFixed(1)}px`
      element.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`
      element.style.zIndex = String(node.isRoot
        ? 6
        : node.depth <= 1
          ? 4
          : 2)
    }
    for (const edge of graph.edges) {
      const path = edgeElements.get(edge.id)
      if (!path)
        continue
      const source = graphPoint(edge.source, centerX, centerY, radius)
      const target = graphPoint(edge.target, centerX, centerY, radius)
      if (!source || !target)
        continue
      const dx = target.x - source.x
      const dy = target.y - source.y
      const length = Math.hypot(dx, dy)
      const curve = Math.min(42, length * 0.12)
      const nx = length === 0
        ? 0
        : -dy / length
      const ny = length === 0
        ? 0
        : dx / length
      const mx = (source.x + target.x) / 2 + nx * curve
      const my = (source.y + target.y) / 2 + ny * curve
      path.setAttribute('d', `M ${source.x.toFixed(1)} ${source.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${target.x.toFixed(1)} ${target.y.toFixed(1)}`)
    }
    zoomLevel.textContent = `${Math.round(zoom * 100)}%`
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
    const highlightedEdges = new Set<string>()
    const neighborNames = new Set<string>()
    if (focusName) {
      for (const edge of graph.edges) {
        const neighbor = edgeNeighbors(edge, focusName)
        if (!neighbor)
          continue
        highlightedEdges.add(edge.id)
        neighborNames.add(neighbor)
      }
    }
    for (const [id, element] of edgeElements) {
      const highlighted = highlightedEdges.has(id)
      element.classList.toggle('is-highlighted', highlighted)
      element.classList.toggle('is-dimmed', Boolean(focusName) && !highlighted)
    }
    for (const node of graph.nodes) {
      const element = nodeElements.get(node.name)
      if (!element)
        continue
      const isFocus = focusName === node.name
      const isNeighbor = neighborNames.has(node.name)
      element.classList.toggle('is-hovered', isFocus)
      element.classList.toggle('is-neighbor', isNeighbor)
      element.classList.toggle('is-dimmed', Boolean(focusName) && !isFocus && !isNeighbor)
    }
    updateInspector(focusName)
  }

  function updateInspector(focusName: string | null): void {
    const nodeName = focusName ?? rootName
    const node = graph.nodes.find(item => item.name === nodeName)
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
    </div>
    <div class="graph-inspector-meta">
      <span>深度 ${node.depth}</span>
      ${node.kind && node.semanticScore !== undefined && node.visualScore !== undefined
        ? `<span>语义 ${Math.round(node.semanticScore * 100)}%</span><span>视觉 ${Math.round(node.visualScore * 100)}%</span>`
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
    rebuild()
    options.onFocusChange(rootName)
  }

  function updateZoom(delta: number): void {
    zoom = Math.max(0.35, Math.min(2.6, zoom + delta))
    renderGraph()
    updateInspector(hovered)
  }

  function resetView(): void {
    panX = 0
    panY = 0
    zoom = 1
    renderGraph()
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
        updateHistoryButtons()
        rebuild()
        options.onFocusChange(rootName)
      }
      else if (direction === 'forward' && historyIndex < history.length - 1) {
        historyIndex++
        rootName = history[historyIndex]!
        hovered = null
        updateHistoryButtons()
        rebuild()
        options.onFocusChange(rootName)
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
    if (target === levelsSelect) {
      const parsed = Number(levelsSelect.value)
      if (Number.isFinite(parsed)) {
        levels = Math.max(GRAPH_MIN_LEVELS, Math.min(GRAPH_MAX_LEVELS, parsed))
        rebuild()
      }
    }
    else if (target === searchOnlyInput) {
      searchOnly = searchOnlyInput.checked
      rebuild()
    }
  })

  fisheyeInput.addEventListener('input', () => {
    fisheye = Number(fisheyeInput.value)
    if (!Number.isFinite(fisheye))
      fisheye = 0
    renderGraph()
  })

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
      panX,
      panY,
    }
    stage.classList.add('is-dragging')
    if (typeof stage.setPointerCapture === 'function')
      stage.setPointerCapture(event.pointerId)
  })

  function handlePointerMove(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId)
      return
    panX = drag.panX + event.clientX - drag.startX
    panY = drag.panY + event.clientY - drag.startY
    renderGraph()
  }

  function endDrag(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId)
      return
    drag = null
    stage.classList.remove('is-dragging')
    if (typeof stage.releasePointerCapture === 'function' && stage.hasPointerCapture(event.pointerId))
      stage.releasePointerCapture(event.pointerId)
  }

  stage.addEventListener('pointermove', handlePointerMove)
  stage.addEventListener('pointerup', endDrag)
  stage.addEventListener('pointercancel', endDrag)

  stage.addEventListener('wheel', (event) => {
    event.preventDefault()
    const factor = event.deltaY < 0
      ? 1.12
      : 1 / 1.12
    zoom = Math.max(0.35, Math.min(2.6, zoom * factor))
    renderGraph()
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
    else if (event.key === '0') {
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
        layout = new Map()
        layoutWidth = 0
        renderGraph()
      })
    : null
  resizeObserver?.observe(stage)

  history = [rootName]
  historyIndex = 0
  rebuild({ resetHistory: true })

  return {
    destroy(): void {
      destroyed = true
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
