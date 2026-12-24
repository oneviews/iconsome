import type { SvgElement, SvgNode } from '@iconsome/svg'
import type { FileHandleLike } from './browser-files.ts'
import type { ElementPath } from './tree.ts'
import type { ViewSize, ViewState } from './view.ts'
import type { DrawWorkspaceState, ViewBox } from './workspace.ts'
import { getAttribute, getRootElement } from '@iconsome/svg'
import { openSvgFile, saveSvgFile } from './browser-files.ts'
import { elementPathId, getElementBBoxInRoot, toggleElementSelection } from './tree.ts'
import {
  createViewState,
  DEFAULT_GRID_SIZE,
  DEFAULT_MAJOR_GRID_FACTOR,
  DEFAULT_VIEW_PADDING,
  fitView,
  panView,
  resizeView,
  toggleGridView,
  viewBoxTransform,
  zoomViewAt,
} from './view.ts'
import {
  createNewWorkspaceState,
  loadWorkspaceSvg,
  markWorkspaceSaved,
  resolveDocumentViewBox,
  serializeWorkspace,
  summarizeDocument,
} from './workspace.ts'

type BannerKind = 'info' | 'error'

interface SelectedElement {
  element: SvgElement
  path: number[]
}

const SVG_NS = 'http://www.w3.org/2000/svg'

const SHELL_HTML = `
<div class="draw-app">
  <header class="toolbar">
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">◈</span>
      <span class="brand-name">iconsome <strong>draw</strong></span>
    </div>
    <div class="toolbar-actions" role="toolbar" aria-label="工具栏">
      <button type="button" class="tool-button" data-action="new" title="新建空白图标">新建</button>
      <button type="button" class="tool-button" data-action="open" title="打开本地 SVG（Ctrl/Cmd+O）">打开</button>
      <button type="button" class="tool-button primary" data-action="save" title="保存到本地（Ctrl/Cmd+S）">保存</button>
      <button type="button" class="tool-button" data-action="save-as" title="另存为（Ctrl/Cmd+Shift+S）">另存为</button>
    </div>
    <div class="doc-indicator">
      <span class="doc-name" data-role="doc-name"></span>
      <span class="doc-state" data-role="doc-state"></span>
    </div>
  </header>
  <div class="banner" data-role="banner" role="status" hidden></div>
  <main class="workspace">
    <section class="canvas-panel" aria-label="画布">
      <div class="panel-header">
        <div class="panel-heading">
          <h1 class="panel-title">画布</h1>
          <span class="panel-hint" data-role="canvas-hint"></span>
        </div>
        <div class="view-controls" role="group" aria-label="画布视图">
          <button type="button" class="icon-button" data-view-action="zoom-out" title="缩小（Ctrl/Cmd + -）" aria-label="缩小">−</button>
          <span class="zoom-value" data-role="zoom-value" title="当前缩放">100%</span>
          <button type="button" class="icon-button" data-view-action="zoom-in" title="放大（Ctrl/Cmd + +）" aria-label="放大">＋</button>
          <button type="button" class="tool-button compact" data-view-action="fit" title="适应画布（Ctrl/Cmd + 0）">适应</button>
          <button type="button" class="tool-button compact is-active" data-view-action="toggle-grid" title="显示/隐藏网格" aria-pressed="true">网格</button>
        </div>
      </div>
      <div class="canvas-stage" data-role="stage" tabindex="0">
        <svg class="viewport-svg" data-role="viewport" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="图标画布"></svg>
        <div class="canvas-help" aria-hidden="true">滚轮缩放 · 拖拽平移 · Space+拖拽平移 · Shift/Ctrl 点击多选</div>
      </div>
    </section>
    <aside class="properties-panel" aria-label="属性面板">
      <section class="panel-section">
        <h2 class="panel-title">文档</h2>
        <dl class="prop-list" data-role="doc-props"></dl>
      </section>
      <section class="panel-section">
        <h2 class="panel-title">元素属性</h2>
        <div data-role="element-props"></div>
      </section>
    </aside>
  </main>
  <div class="modal-backdrop" data-role="confirm" hidden>
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <h2 id="confirm-title" class="modal-title">放弃未保存的更改？</h2>
      <p class="modal-text">当前图标有未保存的更改，继续操作将丢失这些更改。</p>
      <div class="modal-actions">
        <button type="button" class="tool-button" data-confirm="cancel">取消</button>
        <button type="button" class="tool-button danger" data-confirm="discard">放弃更改</button>
      </div>
    </div>
  </div>
</div>
`

export function mountDrawApp(root: HTMLElement): DrawApp {
  return new DrawApp(root)
}

export class DrawApp {
  private readonly root: HTMLElement
  private readonly docNameEl: HTMLElement
  private readonly docStateEl: HTMLElement
  private readonly bannerEl: HTMLElement
  private readonly canvasHintEl: HTMLElement
  private readonly docPropsEl: HTMLElement
  private readonly elementPropsEl: HTMLElement
  private readonly confirmEl: HTMLElement
  private readonly stageEl: HTMLElement
  private readonly viewportSvg: SVGSVGElement
  private readonly zoomValueEl: HTMLElement
  private readonly gridButtonEl: HTMLButtonElement

  private state: DrawWorkspaceState = createNewWorkspaceState()
  private rootElement: SvgElement
  private currentViewBox: ViewBox
  private view: ViewState = createViewState()
  private selection: string[] = []
  private elementByNodeId = new Map<string, SelectedElement>()
  private worldGroupEl: SVGGElement | null = null
  private selectionLayerEl: SVGGElement | null = null
  private stageSize: ViewSize | null = null
  private fileHandle: FileHandleLike | null = null
  private bannerTimer: number | null = null
  private panState: { pointerId: number, lastX: number, lastY: number, moved: boolean } | null = null
  private suppressNextClick = false
  private spacePressed = false
  private readonly resizeObserver: ResizeObserver | null = null

  constructor(root: HTMLElement) {
    this.root = root
    root.innerHTML = SHELL_HTML
    this.docNameEl = this.query('[data-role="doc-name"]')
    this.docStateEl = this.query('[data-role="doc-state"]')
    this.bannerEl = this.query('[data-role="banner"]')
    this.canvasHintEl = this.query('[data-role="canvas-hint"]')
    this.docPropsEl = this.query('[data-role="doc-props"]')
    this.elementPropsEl = this.query('[data-role="element-props"]')
    this.confirmEl = this.query('[data-role="confirm"]')
    this.stageEl = this.query('[data-role="stage"]')
    this.viewportSvg = this.query<SVGSVGElement>('[data-role="viewport"]')
    this.zoomValueEl = this.query('[data-role="zoom-value"]')
    this.gridButtonEl = this.query<HTMLButtonElement>('[data-view-action="toggle-grid"]')

    this.rootElement = getRootElement(this.state.document)
    this.currentViewBox = resolveDocumentViewBox(this.state.document)

    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-action]'))
      button.addEventListener('click', () => void this.handleAction(button.dataset.action ?? ''))
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-view-action]'))
      button.addEventListener('click', () => this.handleViewAction(button.dataset.viewAction ?? ''))

    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('keyup', this.handleKeyUp)
    window.addEventListener('blur', this.handleWindowBlur)
    window.addEventListener('beforeunload', this.handleBeforeUnload)
    window.addEventListener('resize', this.handleResize)
    this.stageEl.addEventListener('wheel', this.handleWheel, { passive: false })
    this.stageEl.addEventListener('pointerdown', this.handlePointerDown)
    this.stageEl.addEventListener('pointermove', this.handlePointerMove)
    this.stageEl.addEventListener('pointerup', this.handlePointerUp)
    this.stageEl.addEventListener('pointercancel', this.handlePointerUp)
    this.stageEl.addEventListener('click', this.handleCanvasClick)

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize())
      this.resizeObserver.observe(this.stageEl)
    }

    this.measureStageAndFit()
    this.renderDocument()
  }

  async handleNew(): Promise<void> {
    if (!(await this.confirmDiscard()))
      return
    this.fileHandle = null
    this.loadDocumentState(createNewWorkspaceState())
    this.showBanner('已新建空白图标', 'info')
  }

  async handleOpen(): Promise<void> {
    if (!(await this.confirmDiscard()))
      return
    try {
      const opened = await openSvgFile()
      if (!opened)
        return
      const next = loadWorkspaceSvg(opened.text, opened.name)
      this.fileHandle = opened.handle
      this.loadDocumentState(next)
      this.showBanner(`已打开 ${next.fileName}`, 'info')
    }
    catch (error) {
      this.showBanner(`打开失败：${errorMessage(error)}`, 'error')
    }
  }

  async handleSave(saveAs: boolean): Promise<void> {
    try {
      const saved = await saveSvgFile({
        text: serializeWorkspace(this.state),
        suggestedName: this.state.fileName,
        handle: saveAs ? null : this.fileHandle,
      })
      if (!saved)
        return
      this.fileHandle = saved.handle
      this.state = markWorkspaceSaved(this.state, saved.name)
      this.renderChrome()
      this.showBanner(`已保存 ${this.state.fileName}`, 'info')
    }
    catch (error) {
      this.showBanner(`保存失败：${errorMessage(error)}`, 'error')
    }
  }

  private loadDocumentState(next: DrawWorkspaceState): void {
    this.state = next
    this.rootElement = getRootElement(next.document)
    this.currentViewBox = resolveDocumentViewBox(next.document)
    this.selection = []
    this.measureStageAndFit()
    this.renderDocument()
  }

  private async handleAction(action: string): Promise<void> {
    switch (action) {
      case 'new':
        await this.handleNew()
        break
      case 'open':
        await this.handleOpen()
        break
      case 'save':
        await this.handleSave(false)
        break
      case 'save-as':
        await this.handleSave(true)
        break
    }
  }

  private handleViewAction(action: string): void {
    switch (action) {
      case 'zoom-in':
        this.zoomAtCenter(1.25)
        break
      case 'zoom-out':
        this.zoomAtCenter(1 / 1.25)
        break
      case 'fit':
        this.resetViewToFit()
        this.applyViewTransform()
        break
      case 'toggle-grid':
        this.view = toggleGridView(this.view)
        this.applyViewTransform()
        break
    }
  }

  private zoomAtCenter(factor: number): void {
    if (!this.stageSize)
      return
    this.view = zoomViewAt(this.view, factor, this.stageSize.width / 2, this.stageSize.height / 2)
    this.applyViewTransform()
  }

  private readonly handleWheel = (event: WheelEvent): void => {
    event.preventDefault()
    if (!this.stageSize)
      return
    const rect = this.stageEl.getBoundingClientRect()
    const anchorX = event.clientX - rect.left
    const anchorY = event.clientY - rect.top
    const delta = event.deltaMode === 1
      ? event.deltaY * 16
      : event.deltaY
    const factor = Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.0015))
    this.view = zoomViewAt(this.view, factor, anchorX, anchorY)
    this.applyViewTransform()
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.button !== 1)
      return
    const target = event.target instanceof Element
      ? event.target
      : null
    const onElement = target?.closest('[data-node-id]') != null
    const shouldPan = event.button === 1 || this.spacePressed || !onElement
    if (!shouldPan)
      return
    event.preventDefault()
    this.panState = {
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: false,
    }
    this.stageEl.setPointerCapture(event.pointerId)
    this.stageEl.classList.add('is-panning')
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    const pan = this.panState
    if (!pan || pan.pointerId !== event.pointerId)
      return
    const dx = event.clientX - pan.lastX
    const dy = event.clientY - pan.lastY
    if (dx === 0 && dy === 0)
      return
    pan.lastX = event.clientX
    pan.lastY = event.clientY
    pan.moved = true
    this.view = panView(this.view, dx, dy)
    this.applyViewTransform()
  }

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const pan = this.panState
    if (!pan || pan.pointerId !== event.pointerId)
      return
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    this.panState = null
    this.stageEl.classList.remove('is-panning')
    if (pan.moved)
      this.suppressNextClick = true
  }

  private readonly handleCanvasClick = (event: MouseEvent): void => {
    if (this.suppressNextClick) {
      this.suppressNextClick = false
      return
    }
    const target = event.target instanceof Element
      ? event.target.closest('[data-node-id]')
      : null
    const id = target?.getAttribute('data-node-id') ?? null
    const additive = event.shiftKey || event.ctrlKey || event.metaKey
    if (!id) {
      if (this.selection.length > 0) {
        this.selection = []
        this.updateSelectionUi()
      }
      return
    }
    this.selection = toggleElementSelection(this.selection, id, additive)
    this.updateSelectionUi()
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.confirmEl.hidden && event.key !== 'Escape')
      return

    const target = event.target instanceof HTMLElement
      ? event.target
      : null
    const typing = target !== null && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    if (event.key === ' ' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (this.confirmEl.hidden) {
        event.preventDefault()
        this.spacePressed = true
        this.stageEl.classList.add('is-space-pan')
      }
      return
    }
    if (event.key === 'Escape') {
      if (this.confirmEl.hidden && this.selection.length > 0) {
        this.selection = []
        this.updateSelectionUi()
      }
      return
    }
    if (!(event.metaKey || event.ctrlKey))
      return

    const key = event.key.toLowerCase()
    if (key === 's') {
      event.preventDefault()
      void this.handleSave(event.shiftKey)
    }
    else if (key === 'o') {
      event.preventDefault()
      void this.handleOpen()
    }
    else if (key === '=' || key === '+') {
      event.preventDefault()
      this.zoomAtCenter(1.25)
    }
    else if (key === '-') {
      event.preventDefault()
      this.zoomAtCenter(1 / 1.25)
    }
    else if (key === '0') {
      event.preventDefault()
      this.resetViewToFit()
      this.applyViewTransform()
    }
  }

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (event.key === ' ' || event.code === 'Space') {
      this.spacePressed = false
      this.stageEl.classList.remove('is-space-pan')
    }
  }

  private readonly handleWindowBlur = (): void => {
    this.spacePressed = false
    this.stageEl.classList.remove('is-space-pan')
  }

  private readonly handleBeforeUnload = (event: BeforeUnloadEvent): void => {
    if (!this.state.dirty)
      return
    event.preventDefault()
    event.returnValue = ''
  }

  private readonly handleResize = (): void => {
    const width = this.stageEl.clientWidth
    const height = this.stageEl.clientHeight
    if (width <= 0 || height <= 0)
      return
    const next = { width, height }
    if (!this.stageSize) {
      this.stageSize = next
      this.view = fitView(this.currentViewBox, next, DEFAULT_VIEW_PADDING, this.view.showGrid)
    }
    else if (next.width !== this.stageSize.width || next.height !== this.stageSize.height) {
      this.view = resizeView(this.view, this.stageSize, next, this.currentViewBox)
      this.stageSize = next
    }
    this.applyViewTransform()
  }

  private measureStageAndFit(): void {
    const width = this.stageEl.clientWidth
    const height = this.stageEl.clientHeight
    if (width > 0 && height > 0) {
      this.stageSize = { width, height }
      this.view = fitView(this.currentViewBox, this.stageSize, DEFAULT_VIEW_PADDING, this.view.showGrid)
    }
    else {
      this.view = { ...this.view, fitted: true }
    }
  }

  private resetViewToFit(): void {
    const width = this.stageEl.clientWidth
    const height = this.stageEl.clientHeight
    if (width > 0 && height > 0) {
      this.stageSize = { width, height }
      this.view = fitView(this.currentViewBox, this.stageSize, DEFAULT_VIEW_PADDING, this.view.showGrid)
    }
    else {
      this.view = { ...this.view, fitted: true }
    }
  }

  private renderDocument(): void {
    this.renderChrome()
    this.renderCanvas()
    this.updateSelectionUi()
    this.applyViewTransform()
  }

  private renderChrome(): void {
    this.docNameEl.textContent = this.state.fileName
    this.docStateEl.textContent = this.state.dirty ? '未保存更改' : '无未保存更改'
    this.docStateEl.dataset.dirty = String(this.state.dirty)

    const summary = summarizeDocument(this.state.document)
    this.canvasHintEl.textContent = summary.viewBox
      ? `viewBox ${summary.viewBox}`
      : '未设置 viewBox'

    const rows: Array<[string, string]> = [
      ['文件名', this.state.fileName],
      ['viewBox', summary.viewBox ?? '未设置'],
      [
        '尺寸',
        summary.width !== null && summary.height !== null
          ? `${summary.width} × ${summary.height}`
          : '—',
      ],
      [
        '元素数量',
        String(summary.elementCount),
      ],
    ]
    this.docPropsEl.replaceChildren(...rows.flatMap(([label, value]) => {
      const dt = document.createElement('dt')
      dt.textContent = label
      const dd = document.createElement('dd')
      dd.textContent = value
      return [dt, dd]
    }))
  }

  private renderCanvas(): void {
    const svg = this.viewportSvg
    svg.replaceChildren()
    this.elementByNodeId = new Map()

    const viewBox = this.currentViewBox
    const defs = createSvgElement('defs')
    defs.append(
      createGridPattern('draw-grid-minor', DEFAULT_GRID_SIZE, 'grid-minor-line'),
      createGridPattern('draw-grid-major', DEFAULT_GRID_SIZE * DEFAULT_MAJOR_GRID_FACTOR, 'grid-major-line'),
    )
    svg.append(defs)

    const world = createSvgElement('g')
    world.setAttribute('data-role', 'world')
    this.worldGroupEl = world

    const background = createSvgElement('rect')
    background.setAttribute('class', 'artboard-bg')
    background.setAttribute('x', String(viewBox.minX))
    background.setAttribute('y', String(viewBox.minY))
    background.setAttribute('width', String(viewBox.width))
    background.setAttribute('height', String(viewBox.height))
    world.append(background)

    const gridLayer = createSvgElement('g')
    gridLayer.setAttribute('class', 'grid-layer')
    const minorRect = createSvgElement('rect')
    setRectGeometry(minorRect, viewBox.minX, viewBox.minY, viewBox.width, viewBox.height)
    minorRect.setAttribute('fill', 'url(#draw-grid-minor)')
    const majorRect = createSvgElement('rect')
    setRectGeometry(majorRect, viewBox.minX, viewBox.minY, viewBox.width, viewBox.height)
    majorRect.setAttribute('fill', 'url(#draw-grid-major)')
    gridLayer.append(minorRect, majorRect)
    world.append(gridLayer)

    const content = createSvgElement('g')
    content.setAttribute('class', 'icon-content')
    const rootTransform = getAttribute(this.rootElement, 'transform')
    if (rootTransform)
      content.setAttribute('transform', rootTransform)
    this.rootElement.children.forEach((child, index) => this.appendNode(content, child, [index]))
    world.append(content)

    const selectionLayer = createSvgElement('g')
    selectionLayer.setAttribute('class', 'selection-layer')
    this.selectionLayerEl = selectionLayer
    world.append(selectionLayer)

    svg.append(world)
  }

  private appendNode(parent: Element, node: SvgNode, path: ElementPath): void {
    if (node.type === 'text' || node.type === 'cdata') {
      parent.append(document.createTextNode(node.value))
      return
    }
    if (node.type !== 'element')
      return

    const lowerName = node.name.toLowerCase()
    if (lowerName === 'script' || lowerName === 'foreignobject')
      return
    const element = document.createElementNS(SVG_NS, node.name)
    for (const attr of node.attributes) {
      const lowerAttr = attr.name.toLowerCase()
      if (lowerAttr.startsWith('on'))
        continue
      if (lowerAttr === 'href' && attr.value.trim().toLowerCase().startsWith('javascript:'))
        continue
      element.setAttribute(attr.name, attr.value)
    }
    const id = elementPathId(path)
    element.setAttribute('data-node-id', id)
    this.elementByNodeId.set(id, {
      element: node,
      path: [...path],
    })
    parent.append(element)
    node.children.forEach((child, index) => this.appendNode(element, child, [...path, index]))
  }

  private updateSelectionUi(): void {
    this.renderSelectionOverlay()
    this.renderSelectionPanel()
  }

  private renderSelectionOverlay(): void {
    const layer = this.selectionLayerEl
    if (!layer)
      return
    layer.replaceChildren()
    for (const id of this.selection) {
      const selected = this.elementByNodeId.get(id)
      if (!selected)
        continue
      const bbox = getElementBBoxInRoot(this.rootElement, selected.element, selected.path, this.state.document)
      if (!bbox)
        continue
      const rect = createSvgElement('rect')
      rect.setAttribute('class', 'selection-box')
      setRectGeometry(rect, bbox.x, bbox.y, bbox.width, bbox.height)
      layer.append(rect)
    }
  }

  private renderSelectionPanel(): void {
    const container = this.elementPropsEl
    container.replaceChildren()
    if (this.selection.length === 0) {
      const empty = document.createElement('div')
      empty.className = 'empty-state'
      const title = document.createElement('p')
      title.textContent = '未选中元素'
      const hint = document.createElement('p')
      hint.className = 'empty-hint'
      hint.textContent = '点击画布中的元素选中；Shift/Ctrl/Cmd 点击可多选，Esc 取消选中。'
      empty.append(title, hint)
      container.append(empty)
      return
    }

    const summary = document.createElement('div')
    summary.className = 'selection-summary'
    summary.textContent = `已选中 ${this.selection.length} 个元素`
    container.append(summary)

    const list = document.createElement('div')
    list.className = 'selection-list'
    for (const id of this.selection) {
      const selected = this.elementByNodeId.get(id)
      if (!selected)
        continue
      const item = document.createElement('div')
      item.className = 'selection-item'
      const header = document.createElement('div')
      header.className = 'selection-item-header'
      const tag = document.createElement('code')
      tag.textContent = `<${selected.element.name}>`
      header.append(tag)
      const attrId = getAttribute(selected.element, 'id')
      if (attrId) {
        const idLabel = document.createElement('span')
        idLabel.className = 'selection-id'
        idLabel.textContent = `#${attrId}`
        header.append(idLabel)
      }
      item.append(header)

      const meta = document.createElement('div')
      meta.className = 'selection-meta'
      const bbox = getElementBBoxInRoot(this.rootElement, selected.element, selected.path, this.state.document)
      meta.textContent = bbox
        ? `x ${round2(bbox.x)} · y ${round2(bbox.y)} · ${round2(bbox.width)} × ${round2(bbox.height)}`
        : '无可见几何'
      item.append(meta)
      list.append(item)
    }
    container.append(list)
  }

  private applyViewTransform(): void {
    if (this.worldGroupEl)
      this.worldGroupEl.setAttribute('transform', viewBoxTransform(this.view, this.currentViewBox))
    this.zoomValueEl.textContent = `${Math.round(this.view.zoom * 100)}%`
    this.gridButtonEl.classList.toggle('is-active', this.view.showGrid)
    this.gridButtonEl.setAttribute('aria-pressed', String(this.view.showGrid))
    this.viewportSvg.classList.toggle('is-grid-hidden', !this.view.showGrid)
    const gridStrokeWidth = 1 / this.view.zoom
    for (const line of this.viewportSvg.querySelectorAll('.grid-minor-line, .grid-major-line'))
      line.setAttribute('stroke-width', String(gridStrokeWidth))
  }

  private showBanner(message: string, kind: BannerKind): void {
    if (this.bannerTimer !== null)
      window.clearTimeout(this.bannerTimer)
    this.bannerEl.hidden = false
    this.bannerEl.dataset.kind = kind
    this.bannerEl.setAttribute('role', kind === 'error'
      ? 'alert'
      : 'status')
    this.bannerEl.textContent = message
    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl.hidden = true
      this.bannerTimer = null
    }, kind === 'error'
      ? 8000
      : 4000)
  }

  private confirmDiscard(): Promise<boolean> {
    if (!this.state.dirty)
      return Promise.resolve(true)

    const modal = this.confirmEl
    modal.hidden = false
    return new Promise((resolve) => {
      const controller = new AbortController()
      const finish = (result: boolean): void => {
        modal.hidden = true
        controller.abort()
        resolve(result)
      }
      modal.addEventListener('click', (event) => {
        const target = event.target instanceof HTMLElement
          ? event.target.closest<HTMLElement>('[data-confirm]')
          : null
        if (target)
          finish(target.dataset.confirm === 'discard')
      }, { signal: controller.signal })
      window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape')
          finish(false)
      }, { signal: controller.signal })
      this.root.querySelector<HTMLElement>('[data-confirm="cancel"]')?.focus()
    })
  }

  private query<T extends Element = HTMLElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector)
    if (!element)
      throw new Error(`Missing UI element: ${selector}`)
    return element
  }
}

function createSvgElement<K extends keyof SVGElementTagNameMap>(name: K): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NS, name)
}

function createGridPattern(id: string, size: number, lineClass: string): SVGPatternElement {
  const pattern = createSvgElement('pattern')
  pattern.setAttribute('id', id)
  pattern.setAttribute('width', String(size))
  pattern.setAttribute('height', String(size))
  pattern.setAttribute('patternUnits', 'userSpaceOnUse')
  const path = createSvgElement('path')
  path.setAttribute('class', lineClass)
  path.setAttribute('d', `M ${size} 0 H 0 V ${size}`)
  pattern.append(path)
  return pattern
}

function setRectGeometry(rect: SVGRectElement, x: number, y: number, width: number, height: number): void {
  rect.setAttribute('x', String(x))
  rect.setAttribute('y', String(y))
  rect.setAttribute('width', String(width))
  rect.setAttribute('height', String(height))
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
