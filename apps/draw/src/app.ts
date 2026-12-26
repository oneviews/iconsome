import type { PathCommand, Point, SvgDocument, SvgElement, SvgNode } from '@iconsome/svg'
import type { SiteThemePreference, ThemeStorageLike } from '@iconsome/ui'
import type { FileHandleLike } from './browser-files.ts'
import type { DrawTool, ElementReorderDirection } from './elements.ts'
import type { ExportSizePreset, SvgExportOptions } from './export.ts'
import type { HistoryState } from './history.ts'
import type { PathControlKind } from './path-edit.ts'
import type { PropertyDefinition } from './properties.ts'
import type { DrawAlignMode, DrawTransformOperation } from './transform.ts'
import type { ElementPath } from './tree.ts'
import type { ViewSize, ViewState } from './view.ts'
import type { DrawWorkspaceState, ViewBox } from './workspace.ts'
import { getAttribute, getRootElement, parsePathData, serializePathData } from '@iconsome/svg'
import {
  applySiteThemeToDocument,
  loadSiteThemePreference,
  mountWorkbenchNav,
  nextSiteThemePreference,
  resolveSiteTheme,
  saveSiteThemePreference,
  siteThemeLabel,
} from '@iconsome/ui'
import { copyTextToClipboard, openSvgFile, saveSvgFile } from './browser-files.ts'
import { parseDrawLaunch } from './deeplink.ts'
import {
  appendElement,
  constrainShapeDrag,
  createShapeElement,
  deleteElements,
  duplicateElements,
  reorderElementsWithPaths,
  SHAPE_TOOLS,
} from './elements.ts'
import { buildSvgExport, EXPORT_SIZE_PRESETS } from './export.ts'
import {
  canRedo,
  canUndo,
  createHistory,
  DEFAULT_HISTORY_LIMIT,
  pushHistory,
  redoHistory,
  replaceHistoryPresent,
  undoHistory,
} from './history.ts'
import {
  deletePathNode,
  findInsertableSegment,
  getPathAnchorNodes,
  getPathControlHandles,
  movePathAnchor,
  movePathControl,
  simplifyPathCommands,
  splitPathSegmentAt,
} from './path-edit.ts'
import { EDITABLE_PROPERTIES, getCommonPropertyValue, validatePropertyValue } from './properties.ts'
import { alignSelection, transformSelection } from './transform.ts'
import { elementPathId, findElementByPath, getElementBBoxInRoot, pruneSelection, toggleElementSelection, updateElementsAttributes } from './tree.ts'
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
  updateWorkspaceDocument,
} from './workspace.ts'

type BannerKind = 'info' | 'error'

interface SelectedElement {
  element: SvgElement
  path: number[]
}

interface PathContext {
  id: string
  selected: SelectedElement
  commands: PathCommand[]
}

interface ShapeDragState {
  pointerId: number
  tool: Exclude<DrawTool, 'select'>
  start: Point
  end: Point
  preview: SVGElement
}

interface ElementDragState {
  pointerId: number
  clickedId: string
  paths: ElementPath[]
  startWorld: Point
  baseDocument: SvgDocument
  previewDocument: SvgDocument | null
  moved: boolean
}

interface NodeDragState {
  pointerId: number
  id: string
  path: number[]
  kind: 'anchor' | 'control'
  commandIndex: number
  controlKind: PathControlKind | null
  startCommands: PathCommand[]
  offsetX: number
  offsetY: number
  previewCommands: PathCommand[]
  moved: boolean
}

const SVG_NS = 'http://www.w3.org/2000/svg'

const SHELL_HTML = `
<div class="draw-app">
  <header class="toolbar">
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">◈</span>
      <span class="brand-name">iconsome <strong>draw</strong></span>
    </div>
    <span class="app-switcher-slot" data-role="app-switcher"></span>
    <div class="toolbar-actions" role="toolbar" aria-label="工具栏">
      <button type="button" class="tool-button" data-action="new" title="新建空白图标">新建</button>
      <button type="button" class="tool-button" data-action="open" title="打开本地 SVG（Ctrl/Cmd+O）">打开</button>
      <button type="button" class="tool-button primary" data-action="save" title="保存到本地（Ctrl/Cmd+S）">保存</button>
      <button type="button" class="tool-button" data-action="save-as" title="另存为（Ctrl/Cmd+Shift+S）">另存为</button>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <button type="button" class="tool-button" data-action="undo" title="撤销（Ctrl/Cmd+Z）" disabled>撤销</button>
      <button type="button" class="tool-button" data-action="redo" title="重做（Ctrl/Cmd+Shift+Z）" disabled>重做</button>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <div class="tool-group" role="group" aria-label="绘制工具">
        <button type="button" class="tool-button tool-select" data-tool="select" title="选择/移动（V）" aria-pressed="true">选择</button>
        <button type="button" class="tool-button" data-tool="rect" title="矩形（R）" aria-pressed="false">矩形</button>
        <button type="button" class="tool-button" data-tool="ellipse" title="圆形/椭圆（E）" aria-pressed="false">椭圆</button>
        <button type="button" class="tool-button" data-tool="line" title="线段（L）" aria-pressed="false">线段</button>
      </div>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <button type="button" class="tool-button" data-action="export" title="导出为 SVG 文件">导出 SVG</button>
      <button type="button" class="tool-button" data-action="copy" title="复制 SVG 源码">复制源码</button>
    </div>
    <div class="doc-indicator">
      <span class="doc-name" data-role="doc-name"></span>
      <span class="doc-state" data-role="doc-state"></span>
    </div>
    <button type="button" class="tool-button compact theme-toggle" data-role="theme-toggle" aria-label="切换主题">主题：跟随系统</button>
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
      <div class="canvas-stage" data-role="stage" tabindex="0" aria-label="图标画布">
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
        <h2 class="panel-title">导出预设</h2>
        <div class="export-options" data-role="export-options">
          <label class="prop-field">
            <span class="prop-field-label">尺寸</span>
            <div class="prop-field-control">
              <select class="prop-input" data-role="export-size" aria-label="导出尺寸预设">
                <option value="original">原始尺寸</option>
                <option value="16">16 × 16</option>
                <option value="24">24 × 24</option>
                <option value="32">32 × 32</option>
                <option value="48">48 × 48</option>
                <option value="64">64 × 64</option>
              </select>
            </div>
          </label>
          <label class="export-check"><input type="checkbox" data-role="export-fit" /> 裁剪 viewBox 到内容</label>
          <label class="export-check"><input type="checkbox" data-role="export-optimize" checked /> 优化（移除注释/空白并排序属性）</label>
        </div>
      </section>
      <section class="panel-section">
        <h2 class="panel-title">元素属性</h2>
        <div data-role="element-props"></div>
      </section>
      <section class="panel-section" data-role="path-section" hidden>
        <h2 class="panel-title">路径节点</h2>
        <div data-role="path-editor"></div>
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
  private readonly pathSectionEl: HTMLElement
  private readonly pathEditorEl: HTMLElement
  private readonly undoButtonEl: HTMLButtonElement
  private readonly redoButtonEl: HTMLButtonElement
  private readonly exportSizeEl: HTMLSelectElement
  private readonly exportFitEl: HTMLInputElement
  private readonly exportOptimizeEl: HTMLInputElement
  private readonly themeToggleEl: HTMLButtonElement
  private readonly prefersDarkQuery: MediaQueryList | null
  private themePreference: SiteThemePreference

  private state: DrawWorkspaceState = createNewWorkspaceState()
  private rootElement: SvgElement
  private currentViewBox: ViewBox
  private view: ViewState = createViewState()
  private selection: string[] = []
  private elementByNodeId = new Map<string, SelectedElement>()
  private worldGroupEl: SVGGElement | null = null
  private selectionLayerEl: SVGGElement | null = null
  private nodeOverlayEl: SVGGElement | null = null
  private activeNodeIndex: number | null = null
  private pathTolerance = 0.5
  private activeTool: DrawTool = 'select'
  private nodeDrag: NodeDragState | null = null
  private shapeDrag: ShapeDragState | null = null
  private elementDrag: ElementDragState | null = null
  private stageSize: ViewSize | null = null
  private fileHandle: FileHandleLike | null = null
  private history: HistoryState<SvgDocument>
  private savedDocument: SvgDocument
  private lastCoalesce: { key: string, at: number } | null = null
  private bannerTimer: number | null = null
  private panState: { pointerId: number, lastX: number, lastY: number, moved: boolean } | null = null
  private suppressNextClick = false
  private elementPointerHandled = false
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
    this.pathSectionEl = this.query('[data-role="path-section"]')
    this.pathEditorEl = this.query('[data-role="path-editor"]')
    this.undoButtonEl = this.query<HTMLButtonElement>('[data-action="undo"]')
    this.redoButtonEl = this.query<HTMLButtonElement>('[data-action="redo"]')
    this.exportSizeEl = this.query<HTMLSelectElement>('[data-role="export-size"]')
    this.exportFitEl = this.query<HTMLInputElement>('[data-role="export-fit"]')
    this.exportOptimizeEl = this.query<HTMLInputElement>('[data-role="export-optimize"]')
    this.themeToggleEl = this.query<HTMLButtonElement>('[data-role="theme-toggle"]')
    this.prefersDarkQuery = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null
    this.themePreference = loadSiteThemePreference(DrawApp.readThemeStorage())
    mountWorkbenchNav(this.query<HTMLElement>('[data-role="app-switcher"]'), 'draw', document)

    this.rootElement = getRootElement(this.state.document)
    this.currentViewBox = resolveDocumentViewBox(this.state.document)
    this.history = createHistory(this.state.document)
    this.savedDocument = this.state.document

    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-action]'))
      button.addEventListener('click', () => void this.handleAction(button.dataset.action ?? ''))
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-view-action]'))
      button.addEventListener('click', () => this.handleViewAction(button.dataset.viewAction ?? ''))
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-tool]'))
      button.addEventListener('click', () => this.setActiveTool(button.dataset.tool as DrawTool))
    this.themeToggleEl.addEventListener('click', () => {
      this.themePreference = nextSiteThemePreference(this.themePreference)
      saveSiteThemePreference(this.themePreference, DrawApp.readThemeStorage())
      this.applyTheme()
    })
    this.prefersDarkQuery?.addEventListener('change', () => {
      if (this.themePreference === 'system')
        this.applyTheme()
    })

    this.updateToolUi()
    this.applyTheme()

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
    void this.openLaunchTarget()
  }

  private async openLaunchTarget(): Promise<void> {
    const launch = parseDrawLaunch(window.location.search)
    if (launch.kind === 'none')
      return
    try {
      const response = await fetch(launch.path, {
        headers: { Accept: 'image/svg+xml' },
      })
      if (!response.ok)
        throw new Error(`HTTP ${response.status}`)
      const text = await response.text()
      const next = loadWorkspaceSvg(text, launch.fileName)
      this.fileHandle = null
      this.loadDocumentState(next)
      this.showBanner(`已从链接打开 ${next.fileName}`, 'info')
    }
    catch (error) {
      this.showBanner(`无法从链接加载图标：${errorMessage(error)}`, 'error')
    }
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
      this.savedDocument = this.state.document
      this.renderChrome()
      this.updateHistoryControls()
      this.showBanner(`已保存 ${this.state.fileName}`, 'info')
    }
    catch (error) {
      this.showBanner(`保存失败：${errorMessage(error)}`, 'error')
    }
  }

  private static readThemeStorage(): ThemeStorageLike | null {
    try {
      return window.localStorage
    }
    catch {
      return null
    }
  }

  private applyTheme(): void {
    const resolved = resolveSiteTheme(this.themePreference, this.prefersDarkQuery?.matches ?? false)
    applySiteThemeToDocument(document.documentElement, resolved)
    const label = siteThemeLabel(this.themePreference)
    this.themeToggleEl.textContent = label
    this.themeToggleEl.setAttribute('aria-label', `${label}，点击切换主题`)
    this.themeToggleEl.setAttribute('aria-pressed', String(this.themePreference !== 'system'))
    this.themeToggleEl.title = '切换主题（跟随系统 / 浅色 / 深色）'
  }

  private loadDocumentState(next: DrawWorkspaceState): void {
    this.cancelActiveDrags()
    this.state = next
    this.rootElement = getRootElement(next.document)
    this.currentViewBox = resolveDocumentViewBox(next.document)
    this.selection = []
    this.activeNodeIndex = null
    this.nodeDrag = null
    this.history = createHistory(next.document)
    this.savedDocument = next.document
    this.lastCoalesce = null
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
      case 'undo':
        this.handleUndo()
        break
      case 'redo':
        this.handleRedo()
        break
      case 'export':
        await this.handleExportSvg()
        break
      case 'copy':
        await this.handleCopySource()
        break
    }
  }

  private currentExportOptions(): SvgExportOptions {
    const rawSize = this.exportSizeEl.value
    const sizePreset = (EXPORT_SIZE_PRESETS as readonly string[]).includes(rawSize)
      ? rawSize as ExportSizePreset
      : 'original'
    return {
      sizePreset,
      fitContent: this.exportFitEl.checked,
      optimize: this.exportOptimizeEl.checked,
    }
  }

  async handleExportSvg(): Promise<void> {
    try {
      const exported = buildSvgExport(this.state.document, this.state.fileName, this.currentExportOptions())
      const saved = await saveSvgFile({ text: exported.content, suggestedName: exported.fileName, handle: null })
      if (!saved)
        return
      this.showBanner(`已导出 ${saved.name}`, 'info')
    }
    catch (error) {
      this.showBanner(`导出失败：${errorMessage(error)}`, 'error')
    }
  }

  async handleCopySource(): Promise<void> {
    try {
      const exported = buildSvgExport(this.state.document, this.state.fileName, this.currentExportOptions())
      await copyTextToClipboard(exported.content)
      this.showBanner('已复制 SVG 源码', 'info')
    }
    catch (error) {
      this.showBanner(`复制失败：${errorMessage(error)}`, 'error')
    }
  }

  private handleUndo(): void {
    const next = undoHistory(this.history)
    if (next === this.history)
      return
    this.history = next
    this.lastCoalesce = null
    this.restoreHistoryDocument(next.present)
  }

  private handleRedo(): void {
    const next = redoHistory(this.history)
    if (next === this.history)
      return
    this.history = next
    this.lastCoalesce = null
    this.restoreHistoryDocument(next.present)
  }

  private restoreHistoryDocument(document: SvgDocument): void {
    this.cancelActiveDrags()
    this.state = { ...this.state, document, dirty: document !== this.savedDocument }
    this.rootElement = getRootElement(document)
    this.currentViewBox = resolveDocumentViewBox(document)
    this.nodeDrag = null
    this.activeNodeIndex = null
    this.renderChrome()
    this.renderCanvas()
    this.selection = pruneSelection(this.selection, new Set(this.elementByNodeId.keys()))
    this.renderSelectionOverlay()
    this.renderNodeOverlay()
    this.applyViewTransform()
    this.renderSelectionPanel()
    this.updateHistoryControls()
  }

  private updateHistoryControls(): void {
    this.undoButtonEl.disabled = !canUndo(this.history)
    this.redoButtonEl.disabled = !canRedo(this.history)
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
    this.suppressNextClick = false
    this.elementPointerHandled = false
    const target = event.target instanceof Element
      ? event.target
      : null
    if (this.activeTool !== 'select' && event.button === 0 && !this.spacePressed) {
      this.elementPointerHandled = true
      this.startShapeDrag(event)
      return
    }
    const nodeHandle = target?.closest<SVGElement>('.node-handle')
    if (nodeHandle && event.button === 0) {
      this.startNodeDrag(event, nodeHandle)
      return
    }
    if (event.button === 0 && !this.spacePressed) {
      const elementTarget = target?.closest('[data-node-id]')
      const elementId = elementTarget?.getAttribute('data-node-id')
      if (elementId) {
        this.elementPointerHandled = true
        const additive = event.shiftKey || event.ctrlKey || event.metaKey
        if (additive) {
          this.selection = toggleElementSelection(this.selection, elementId, true)
          this.updateSelectionUi()
          return
        }
        if (!this.selection.includes(elementId)) {
          this.selection = [elementId]
          this.updateSelectionUi()
        }
        this.startElementDrag(event, elementId)
        return
      }
    }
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
    if (this.shapeDrag && this.shapeDrag.pointerId === event.pointerId) {
      this.updateShapeDrag(event)
      return
    }
    if (this.elementDrag && this.elementDrag.pointerId === event.pointerId) {
      this.updateElementDrag(event)
      return
    }
    if (this.nodeDrag && this.nodeDrag.pointerId === event.pointerId) {
      this.updateNodeDrag(event)
      return
    }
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
    if (this.shapeDrag && this.shapeDrag.pointerId === event.pointerId) {
      this.finishShapeDrag(event)
      return
    }
    if (this.elementDrag && this.elementDrag.pointerId === event.pointerId) {
      this.finishElementDrag(event)
      return
    }
    if (this.nodeDrag && this.nodeDrag.pointerId === event.pointerId) {
      this.finishNodeDrag(event)
      return
    }
    const pan = this.panState
    if (!pan || pan.pointerId !== event.pointerId)
      return
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    this.panState = null
    this.stageEl.classList.remove('is-panning')
    if (pan.moved)
      this.suppressClickOnce()
  }

  private readonly handleCanvasClick = (event: MouseEvent): void => {
    if (this.suppressNextClick) {
      this.suppressNextClick = false
      this.elementPointerHandled = false
      return
    }
    if (this.elementPointerHandled) {
      this.elementPointerHandled = false
      return
    }
    if (this.activeTool !== 'select')
      return
    this.activeNodeIndex = null
    this.lastCoalesce = null
    if (this.selection.length > 0) {
      this.selection = []
      this.updateSelectionUi()
    }
    void event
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
    if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const toolKey = event.key.toLowerCase()
      const tool = toolKey === 'v'
        ? 'select'
        : toolKey === 'r'
          ? 'rect'
          : toolKey === 'e'
            ? 'ellipse'
            : toolKey === 'l'
              ? 'line'
              : null
      if (tool) {
        event.preventDefault()
        this.setActiveTool(tool)
        return
      }
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && !typing) {
      if (this.activePathContext() && this.activeNodeIndex !== null) {
        event.preventDefault()
        this.handleDeletePathNode()
        return
      }
      if (this.selection.length > 0) {
        event.preventDefault()
        this.handleDeleteElements()
      }
      return
    }
    if (event.key === 'Escape') {
      if (!this.confirmEl.hidden)
        return
      if (this.activeTool !== 'select') {
        this.setActiveTool('select')
        return
      }
      if (this.activeNodeIndex !== null) {
        this.activeNodeIndex = null
        this.renderNodeOverlay()
        this.renderPathEditor()
        return
      }
      if (this.selection.length > 0) {
        this.selection = []
        this.updateSelectionUi()
      }
      return
    }
    if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      let dx = 0
      let dy = 0
      if (event.key === 'ArrowLeft')
        dx = -1
      else if (event.key === 'ArrowRight')
        dx = 1
      else if (event.key === 'ArrowUp')
        dy = -1
      else if (event.key === 'ArrowDown')
        dy = 1
      if (dx !== 0 || dy !== 0) {
        const step = event.shiftKey
          ? 10
          : 1
        if (this.activePathContext() && this.activeNodeIndex !== null) {
          event.preventDefault()
          this.nudgeActivePathNode(dx * step, dy * step)
          return
        }
        if (this.selection.length > 0) {
          event.preventDefault()
          this.nudgeSelection(dx * step, dy * step)
          return
        }
      }
    }
    if (!(event.metaKey || event.ctrlKey))
      return

    const key = event.key.toLowerCase()
    if (key === 'z' && !typing) {
      event.preventDefault()
      if (event.shiftKey)
        this.handleRedo()
      else
        this.handleUndo()
    }
    else if (key === 'y' && !typing) {
      event.preventDefault()
      this.handleRedo()
    }
    else if (key === 's') {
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
    else if (key === 'd' && !typing) {
      event.preventDefault()
      this.handleDuplicateElements()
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

  private setActiveTool(tool: DrawTool): void {
    if (!SHAPE_TOOLS.includes(tool))
      return
    this.activeTool = tool
    this.activeNodeIndex = null
    this.updateToolUi()
  }

  private updateToolUi(): void {
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-tool]')) {
      const active = button.dataset.tool === this.activeTool
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-pressed', String(active))
    }
    this.stageEl.dataset.tool = this.activeTool
    this.renderNodeOverlay()
  }

  private cancelActiveDrags(): void {
    if (this.shapeDrag) {
      this.shapeDrag.preview.remove()
      if (this.stageEl.hasPointerCapture(this.shapeDrag.pointerId))
        this.stageEl.releasePointerCapture(this.shapeDrag.pointerId)
      this.shapeDrag = null
    }
    if (this.elementDrag) {
      if (this.stageEl.hasPointerCapture(this.elementDrag.pointerId))
        this.stageEl.releasePointerCapture(this.elementDrag.pointerId)
      this.elementDrag = null
    }
  }

  private snapWorldPoint(point: Point): Point {
    if (this.view.showGrid) {
      return {
        x: Math.round(point.x),
        y: Math.round(point.y),
      }
    }
    return {
      x: round2(point.x),
      y: round2(point.y),
    }
  }

  private startShapeDrag(event: PointerEvent): void {
    if (this.activeTool === 'select')
      return
    const tool = this.activeTool
    const start = this.snapWorldPoint(this.clientToWorld(event.clientX, event.clientY))
    let preview: SVGElement
    if (tool === 'rect') {
      preview = createSvgElement('rect')
      preview.setAttribute('fill', 'currentColor')
    }
    else if (tool === 'ellipse') {
      preview = createSvgElement('ellipse')
      preview.setAttribute('fill', 'currentColor')
    }
    else {
      preview = createSvgElement('line')
      preview.setAttribute('fill', 'none')
      preview.setAttribute('stroke', 'currentColor')
      preview.setAttribute('stroke-width', '2')
      preview.setAttribute('stroke-linecap', 'round')
    }
    preview.setAttribute('class', 'shape-preview')
    preview.setAttribute('opacity', '0.5')
    preview.setAttribute('pointer-events', 'none')
    this.worldGroupEl?.append(preview)
    this.shapeDrag = {
      pointerId: event.pointerId,
      tool,
      start,
      end: start,
      preview,
    }
    this.activeNodeIndex = null
    event.preventDefault()
    this.stageEl.setPointerCapture(event.pointerId)
  }

  private updateShapeDrag(event: PointerEvent): void {
    const drag = this.shapeDrag
    if (!drag)
      return
    const current = this.snapWorldPoint(this.clientToWorld(event.clientX, event.clientY))
    const constrained = constrainShapeDrag(drag.tool, drag.start, current, event.shiftKey)
    drag.end = constrained.end
    if (drag.tool === 'rect') {
      drag.preview.setAttribute('x', String(Math.min(constrained.start.x, constrained.end.x)))
      drag.preview.setAttribute('y', String(Math.min(constrained.start.y, constrained.end.y)))
      drag.preview.setAttribute('width', String(Math.abs(constrained.end.x - constrained.start.x)))
      drag.preview.setAttribute('height', String(Math.abs(constrained.end.y - constrained.start.y)))
    }
    else if (drag.tool === 'ellipse') {
      drag.preview.setAttribute('cx', String((constrained.start.x + constrained.end.x) / 2))
      drag.preview.setAttribute('cy', String((constrained.start.y + constrained.end.y) / 2))
      drag.preview.setAttribute('rx', String(Math.abs(constrained.end.x - constrained.start.x) / 2))
      drag.preview.setAttribute('ry', String(Math.abs(constrained.end.y - constrained.start.y) / 2))
    }
    else {
      drag.preview.setAttribute('x1', String(constrained.start.x))
      drag.preview.setAttribute('y1', String(constrained.start.y))
      drag.preview.setAttribute('x2', String(constrained.end.x))
      drag.preview.setAttribute('y2', String(constrained.end.y))
    }
  }

  private finishShapeDrag(event: PointerEvent): void {
    const drag = this.shapeDrag
    if (!drag)
      return
    this.updateShapeDrag(event)
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    drag.preview.remove()
    this.shapeDrag = null
    this.suppressClickOnce()
    const shape = createShapeElement(drag.tool, drag.start, drag.end, { constrain: event.shiftKey })
    if (!shape)
      return
    const root = getRootElement(this.state.document)
    const index = root.children.length
    const next = appendElement(this.state.document, shape)
    this.selection = [
      elementPathId([index]),
    ]
    this.activeNodeIndex = null
    this.setActiveTool('select')
    this.applyDocumentEdit(next, { rebuildPanel: true })
  }

  private startElementDrag(event: PointerEvent, clickedId: string): void {
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    const startWorld = this.clientToWorld(event.clientX, event.clientY)
    this.elementDrag = {
      pointerId: event.pointerId,
      clickedId,
      paths: selected.map(item => item.path),
      startWorld,
      baseDocument: this.state.document,
      previewDocument: null,
      moved: false,
    }
    this.activeNodeIndex = null
    event.preventDefault()
    this.stageEl.setPointerCapture(event.pointerId)
    this.stageEl.classList.add('is-moving')
  }

  private updateElementDrag(event: PointerEvent): void {
    const drag = this.elementDrag
    if (!drag)
      return
    const point = this.clientToWorld(event.clientX, event.clientY)
    let dx = point.x - drag.startWorld.x
    let dy = point.y - drag.startWorld.y
    if (this.view.showGrid) {
      dx = Math.round(dx)
      dy = Math.round(dy)
    }
    else {
      dx = round2(dx)
      dy = round2(dy)
    }
    if (dx === 0 && dy === 0)
      return
    const preview = transformSelection(drag.baseDocument, drag.paths, { type: 'move', dx, dy })
    if (!preview)
      return
    drag.moved = true
    drag.previewDocument = preview
    const previewRoot = getRootElement(preview)
    for (const id of this.selection) {
      const entry = this.elementByNodeId.get(id)
      if (!entry)
        continue
      const domElement = this.viewportSvg.querySelector<SVGElement>(`[data-node-id="${id}"]`)
      const previewElement = findElementByPath(previewRoot, entry.path)
      if (!domElement || !previewElement)
        continue
      const transform = getAttribute(previewElement, 'transform')
      if (transform)
        domElement.setAttribute('transform', transform)
      else
        domElement.removeAttribute('transform')
    }
    this.renderSelectionOverlay(preview)
  }

  private finishElementDrag(event: PointerEvent): void {
    const drag = this.elementDrag
    if (!drag)
      return
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    this.stageEl.classList.remove('is-moving')
    this.elementDrag = null
    if (drag.moved && drag.previewDocument) {
      this.applyDocumentEdit(drag.previewDocument, { rebuildPanel: true })
    }
    else {
      if (this.selection.length > 1 && this.selection.includes(drag.clickedId)) {
        this.selection = [drag.clickedId]
        this.updateSelectionUi()
      }
      else {
        this.renderSelectionOverlay()
        this.renderNodeOverlay()
      }
    }
  }

  private renderDocument(): void {
    this.renderChrome()
    this.renderCanvas()
    this.updateSelectionUi()
    this.applyViewTransform()
    this.updateHistoryControls()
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

    const nodeOverlay = createSvgElement('g')
    nodeOverlay.setAttribute('class', 'node-overlay')
    nodeOverlay.setAttribute('data-role', 'node-overlay')
    this.nodeOverlayEl = nodeOverlay
    svg.append(nodeOverlay)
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
    this.renderNodeOverlay()
    this.renderSelectionPanel()
  }

  private renderSelectionOverlay(document: SvgDocument = this.state.document): void {
    const layer = this.selectionLayerEl
    if (!layer)
      return
    layer.replaceChildren()
    const root = getRootElement(document)
    for (const id of this.selection) {
      const selected = this.elementByNodeId.get(id)
      if (!selected)
        continue
      const element = findElementByPath(root, selected.path) ?? selected.element
      const bbox = getElementBBoxInRoot(root, element, selected.path, document)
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
      this.renderPathEditor()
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

    const selectedElements = this.getSelectedElements()
    container.append(this.createSelectionActions(selectedElements.length))
    if (selectedElements.length > 0)
      this.renderPropertyForm(container, selectedElements)
    this.renderPathEditor()
  }

  private createSelectionActions(selectedCount: number): HTMLElement {
    const actions = document.createElement('div')
    actions.className = 'selection-actions'

    const transforms = document.createElement('div')
    transforms.className = 'selection-action-group'
    transforms.setAttribute('role', 'group')
    transforms.setAttribute('aria-label', '变换')
    const transformLabel = document.createElement('span')
    transformLabel.className = 'action-label'
    transformLabel.textContent = '变换'
    transforms.append(transformLabel)
    const transformButtons: Array<[string, string, string]> = [
      ['rotate-left', '↺ 90°', '逆时针旋转 90°'],
      ['rotate-right', '↻ 90°', '顺时针旋转 90°'],
      ['flip-horizontal', '水平翻转', '水平翻转'],
      ['flip-vertical', '垂直翻转', '垂直翻转'],
      ['scale-down', '缩小', '缩小为 0.8 倍'],
      ['scale-up', '放大', '放大为 1.25 倍'],
    ]
    for (const [action, label, title] of transformButtons) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'tool-button compact'
      button.dataset.transformAction = action
      button.textContent = label
      button.title = title
      button.addEventListener('click', () => this.handleTransformAction(action))
      transforms.append(button)
    }
    actions.append(transforms)

    if (selectedCount >= 2) {
      const alignGroup = document.createElement('div')
      alignGroup.className = 'selection-action-group'
      alignGroup.setAttribute('role', 'group')
      alignGroup.setAttribute('aria-label', '对齐')
      const alignLabel = document.createElement('span')
      alignLabel.className = 'action-label'
      alignLabel.textContent = '对齐'
      alignGroup.append(alignLabel)
      const alignButtons: Array<[DrawAlignMode, string, string]> = [
        ['left', '左', '左对齐'],
        ['center-x', '水平居中', '水平居中对齐'],
        ['right', '右', '右对齐'],
        ['top', '上', '顶对齐'],
        ['middle', '垂直居中', '垂直居中对齐'],
        ['bottom', '下', '底对齐'],
      ]
      for (const [mode, label, title] of alignButtons) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'tool-button compact'
        button.dataset.align = mode
        button.textContent = label
        button.title = title
        button.addEventListener('click', () => this.handleAlignSelection(mode))
        alignGroup.append(button)
      }
      actions.append(alignGroup)
    }

    const elementGroup = document.createElement('div')
    elementGroup.className = 'selection-action-group'
    elementGroup.setAttribute('role', 'group')
    elementGroup.setAttribute('aria-label', '元素操作')
    const elementLabel = document.createElement('span')
    elementLabel.className = 'action-label'
    elementLabel.textContent = '元素'
    elementGroup.append(elementLabel)
    const elementButtons: Array<[string, string, string]> = [
      ['duplicate', '复制', '复制选中元素（Ctrl/Cmd+D）'],
      ['delete', '删除', '删除选中元素（Delete / Backspace）'],
    ]
    for (const [action, label, title] of elementButtons) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = `tool-button compact${action === 'delete'
        ? ' danger'
        : ''}`
      button.dataset.elementAction = action
      button.textContent = label
      button.title = title
      button.addEventListener('click', () => {
        if (action === 'duplicate')
          this.handleDuplicateElements()
        else
          this.handleDeleteElements()
      })
      elementGroup.append(button)
    }
    actions.append(elementGroup)

    const layerGroup = document.createElement('div')
    layerGroup.className = 'selection-action-group'
    layerGroup.setAttribute('role', 'group')
    layerGroup.setAttribute('aria-label', '元素层级')
    const layerLabel = document.createElement('span')
    layerLabel.className = 'action-label'
    layerLabel.textContent = '层级'
    layerGroup.append(layerLabel)
    const layerButtons: Array<[ElementReorderDirection, string, string]> = [
      ['up', '上移', '上移一层'],
      ['down', '下移', '下移一层'],
      ['top', '置顶', '置于顶层'],
      ['bottom', '置底', '置于底层'],
    ]
    for (const [direction, label, title] of layerButtons) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'tool-button compact'
      button.dataset.elementLayer = direction
      button.textContent = label
      button.title = title
      button.addEventListener('click', () => this.handleReorderElements(direction))
      layerGroup.append(button)
    }
    actions.append(layerGroup)
    return actions
  }

  private handleTransformAction(action: string): void {
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    let operation: DrawTransformOperation | null = null
    switch (action) {
      case 'rotate-left':
        operation = { type: 'rotate', angle: -90 }
        break
      case 'rotate-right':
        operation = { type: 'rotate', angle: 90 }
        break
      case 'flip-horizontal':
        operation = { type: 'flip', axis: 'horizontal' }
        break
      case 'flip-vertical':
        operation = { type: 'flip', axis: 'vertical' }
        break
      case 'scale-down':
        operation = { type: 'scale', factor: 0.8 }
        break
      case 'scale-up':
        operation = { type: 'scale', factor: 1.25 }
        break
    }
    if (!operation)
      return
    const next = transformSelection(this.state.document, selected.map(item => item.path), operation)
    if (!next) {
      this.showBanner('无法变换选中的元素：缺少有效几何或无效的 transform', 'error')
      return
    }
    if (next === this.state.document)
      return
    this.applyDocumentEdit(next, { rebuildPanel: true })
  }

  private handleAlignSelection(mode: DrawAlignMode): void {
    const selected = this.getSelectedElements()
    if (selected.length < 2)
      return
    const next = alignSelection(this.state.document, selected.map(item => item.path), mode)
    if (!next) {
      this.showBanner('无法对齐选中的元素：缺少有效几何或无效的 transform', 'error')
      return
    }
    if (next === this.state.document)
      return
    this.applyDocumentEdit(next, { rebuildPanel: true })
  }

  private handleDuplicateElements(): void {
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    const result = duplicateElements(this.state.document, selected.map(item => item.path))
    if (!result)
      return
    this.selection = result.paths.map(path => elementPathId(path))
    this.activeNodeIndex = null
    this.applyDocumentEdit(result.document, { rebuildPanel: true })
  }

  private handleDeleteElements(): void {
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    const next = deleteElements(this.state.document, selected.map(item => item.path))
    if (!next)
      return
    this.selection = []
    this.activeNodeIndex = null
    this.applyDocumentEdit(next, { rebuildPanel: true })
  }

  private handleReorderElements(direction: ElementReorderDirection): void {
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    const result = reorderElementsWithPaths(this.state.document, selected.map(item => item.path), direction)
    if (!result) {
      this.showBanner('无法调整层级：请选择根层级的元素', 'error')
      return
    }
    this.selection = result.paths.map(path => elementPathId(path))
    this.activeNodeIndex = null
    this.applyDocumentEdit(result.document, { rebuildPanel: true })
  }

  private nudgeSelection(dx: number, dy: number): void {
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    const next = transformSelection(this.state.document, selected.map(item => item.path), { type: 'move', dx, dy })
    if (!next)
      return
    this.applyDocumentEdit(next, {
      rebuildPanel: true,
      coalesceKey: `transform:nudge:${this.selection.join(',')}`,
    })
  }

  private nudgeActivePathNode(dx: number, dy: number): void {
    const context = this.activePathContext()
    if (!context || this.activeNodeIndex === null)
      return
    const anchor = getPathAnchorNodes(context.commands).find(node => node.commandIndex === this.activeNodeIndex)
    if (!anchor)
      return
    const next = movePathAnchor(context.commands, anchor.commandIndex, anchor.x + dx, anchor.y + dy)
    this.commitPathCommands(context.selected.path, next, {
      rebuildPanel: true,
      coalesceKey: `node-nudge:${context.id}:${anchor.commandIndex}`,
    })
  }

  private renderPropertyForm(container: HTMLElement, selectedElements: SelectedElement[]): void {
    const form = document.createElement('div')
    form.className = 'property-form'

    for (const definition of EDITABLE_PROPERTIES) {
      const common = getCommonPropertyValue(selectedElements.map(item => item.element), definition.key)
      const field = document.createElement('label')
      field.className = 'prop-field'

      const label = document.createElement('span')
      label.className = 'prop-field-label'
      label.textContent = definition.label

      const controlWrap = document.createElement('div')
      controlWrap.className = 'prop-field-control'

      const errorEl = document.createElement('span')
      errorEl.className = 'prop-error'
      errorEl.dataset.role = 'prop-error'
      errorEl.hidden = true

      if (definition.type === 'select') {
        const select = document.createElement('select')
        select.className = 'prop-input'
        select.dataset.property = definition.key
        const inheritOption = document.createElement('option')
        inheritOption.value = ''
        inheritOption.textContent = common.mixed ? '混合值（继承）' : '默认（继承）'
        select.append(inheritOption)
        for (const option of definition.options ?? []) {
          const optionEl = document.createElement('option')
          optionEl.value = option.value
          optionEl.textContent = option.label
          select.append(optionEl)
        }
        select.value = common.mixed ? '' : common.value
        select.addEventListener('change', () => {
          this.handlePropertyChange(definition, select.value, select, errorEl, false)
        })
        controlWrap.append(select)
      }
      else {
        const input = document.createElement('input')
        input.type = 'text'
        input.className = 'prop-input'
        input.spellcheck = false
        input.autocomplete = 'off'
        input.dataset.property = definition.key
        input.value = common.mixed ? '' : common.value
        input.placeholder = common.mixed
          ? '混合值'
          : (definition.placeholder ?? '')
        input.addEventListener('input', () => {
          this.handlePropertyChange(definition, input.value, input, errorEl, false)
        })
        input.addEventListener('blur', () => {
          this.handlePropertyChange(definition, input.value, input, errorEl, true)
        })
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            input.blur()
          }
        })
        controlWrap.append(input)
      }

      controlWrap.append(errorEl)
      field.append(label, controlWrap)
      form.append(field)
    }

    container.append(form)
  }

  private handlePropertyChange(
    definition: PropertyDefinition,
    raw: string,
    control: HTMLInputElement | HTMLSelectElement,
    errorEl: HTMLElement,
    isBlur: boolean,
  ): void {
    const selected = this.getSelectedElements()
    const result = validatePropertyValue(definition.key, raw)
    if (!result.ok) {
      control.setAttribute('aria-invalid', 'true')
      errorEl.hidden = false
      if (isBlur) {
        const common = getCommonPropertyValue(selected.map(item => item.element), definition.key)
        control.value = common.mixed ? '' : common.value
        if (control instanceof HTMLInputElement) {
          control.placeholder = common.mixed
            ? '混合值'
            : (definition.placeholder ?? '')
        }
        control.removeAttribute('aria-invalid')
        errorEl.textContent = `${result.message}，已恢复为当前值`
      }
      else {
        errorEl.textContent = result.message
      }
      return
    }

    control.removeAttribute('aria-invalid')
    errorEl.hidden = true
    errorEl.textContent = ''

    if (selected.length === 0)
      return
    const nextValue = result.value ?? ''
    const unchanged = selected.every(item => (getAttribute(item.element, definition.key) ?? '') === nextValue)
    if (unchanged)
      return
    const updates: Record<string, string | null> = { [definition.key]: result.value }
    const nextDocument = updateElementsAttributes(this.state.document, selected.map(item => item.path), updates)
    const coalesceKey = `property:${definition.key}:${selected.map(item => elementPathId(item.path)).join(',')}`
    this.applyDocumentEdit(nextDocument, { rebuildPanel: false, coalesceKey })
  }

  private getSelectedElements(): SelectedElement[] {
    const selected: SelectedElement[] = []
    for (const id of this.selection) {
      const entry = this.elementByNodeId.get(id)
      if (entry)
        selected.push(entry)
    }
    return selected
  }

  private applyDocumentEdit(
    nextDocument: SvgDocument,
    options: { rebuildPanel: boolean, coalesceKey?: string } = { rebuildPanel: true },
  ): void {
    const now = Date.now()
    if (options.coalesceKey && this.lastCoalesce && this.lastCoalesce.key === options.coalesceKey && now - this.lastCoalesce.at < 1000) {
      this.history = replaceHistoryPresent(this.history, nextDocument)
      this.lastCoalesce = { key: options.coalesceKey, at: now }
    }
    else {
      this.history = pushHistory(this.history, nextDocument, DEFAULT_HISTORY_LIMIT)
      this.lastCoalesce = options.coalesceKey
        ? { key: options.coalesceKey, at: now }
        : null
    }
    this.state = updateWorkspaceDocument(this.state, nextDocument)
    this.rootElement = getRootElement(nextDocument)
    this.currentViewBox = resolveDocumentViewBox(nextDocument)
    this.renderChrome()
    this.renderCanvas()
    this.selection = pruneSelection(this.selection, new Set(this.elementByNodeId.keys()))
    this.renderSelectionOverlay()
    this.renderNodeOverlay()
    this.applyViewTransform()
    if (options.rebuildPanel)
      this.renderSelectionPanel()
    this.updateHistoryControls()
  }

  private activePathContext(): PathContext | null {
    if (this.selection.length !== 1)
      return null
    const id = this.selection[0]!
    const selected = this.elementByNodeId.get(id)
    if (!selected || selected.element.name !== 'path')
      return null
    const d = getAttribute(selected.element, 'd')
    if (!d)
      return null
    try {
      return {
        id,
        selected,
        commands: parsePathData(d),
      }
    }
    catch {
      return null
    }
  }

  private renderNodeOverlay(): void {
    const overlay = this.nodeOverlayEl
    if (!overlay)
      return
    overlay.replaceChildren()
    const context = this.activePathContext()
    if (!context)
      return
    const commands = this.nodeDrag?.previewCommands ?? context.commands
    const controls = getPathControlHandles(commands)
    const anchors = getPathAnchorNodes(commands)

    for (const handle of controls) {
      const anchorPoint = this.worldToScreen(handle.anchorX, handle.anchorY)
      const handlePoint = this.worldToScreen(handle.x, handle.y)
      const line = createSvgElement('line')
      line.setAttribute('class', 'node-control-line')
      line.setAttribute('x1', String(anchorPoint.x))
      line.setAttribute('y1', String(anchorPoint.y))
      line.setAttribute('x2', String(handlePoint.x))
      line.setAttribute('y2', String(handlePoint.y))
      overlay.append(line)

      const rect = createSvgElement('rect')
      rect.setAttribute('class', 'node-handle node-control')
      rect.setAttribute('x', String(handlePoint.x - 3.5))
      rect.setAttribute('y', String(handlePoint.y - 3.5))
      rect.setAttribute('width', '7')
      rect.setAttribute('height', '7')
      rect.setAttribute('data-node-index', String(handle.commandIndex))
      rect.setAttribute('data-control-kind', handle.kind)
      overlay.append(rect)
    }

    for (const node of anchors) {
      const point = this.worldToScreen(node.x, node.y)
      const circle = createSvgElement('circle')
      const active = this.activeNodeIndex === node.commandIndex
      circle.setAttribute('class', `node-handle node-anchor${active ? ' is-active' : ''}`)
      circle.setAttribute('cx', String(point.x))
      circle.setAttribute('cy', String(point.y))
      circle.setAttribute('r', '5')
      circle.setAttribute('data-node-index', String(node.commandIndex))
      overlay.append(circle)
    }
  }

  private startNodeDrag(event: PointerEvent, handleEl: SVGElement): void {
    const context = this.activePathContext()
    if (!context)
      return
    const commandIndex = Number.parseInt(handleEl.getAttribute('data-node-index') ?? '', 10)
    if (!Number.isFinite(commandIndex))
      return
    const rawControlKind = handleEl.getAttribute('data-control-kind')
    const controlKind: PathControlKind | null = rawControlKind === 'cubic-first' || rawControlKind === 'cubic-second' || rawControlKind === 'quadratic'
      ? rawControlKind
      : null
    const kind: 'anchor' | 'control' = controlKind ? 'control' : 'anchor'
    const target = kind === 'anchor'
      ? getPathAnchorNodes(context.commands).find(item => item.commandIndex === commandIndex)
      : getPathControlHandles(context.commands).find(item => item.commandIndex === commandIndex && item.kind === controlKind)
    if (!target)
      return

    event.preventDefault()
    const world = this.clientToWorld(event.clientX, event.clientY)
    this.activeNodeIndex = commandIndex
    this.nodeDrag = {
      pointerId: event.pointerId,
      id: context.id,
      path: context.selected.path,
      kind,
      commandIndex,
      controlKind,
      startCommands: context.commands.map(command => ({ ...command })),
      offsetX: target.x - world.x,
      offsetY: target.y - world.y,
      previewCommands: context.commands.map(command => ({ ...command })),
      moved: false,
    }
    this.stageEl.setPointerCapture(event.pointerId)
    this.renderNodeOverlay()
    this.renderPathEditor()
  }

  private updateNodeDrag(event: PointerEvent): void {
    const drag = this.nodeDrag
    if (!drag)
      return
    const world = this.clientToWorld(event.clientX, event.clientY)
    const targetX = world.x + drag.offsetX
    const targetY = world.y + drag.offsetY
    drag.moved = true
    drag.previewCommands = drag.kind === 'anchor'
      ? movePathAnchor(drag.startCommands, drag.commandIndex, targetX, targetY)
      : movePathControl(drag.startCommands, drag.commandIndex, drag.controlKind ?? 'cubic-second', targetX, targetY)
    const domElement = this.viewportSvg.querySelector(`[data-node-id="${drag.id}"]`)
    if (domElement)
      domElement.setAttribute('d', serializePathData(drag.previewCommands))
    this.renderNodeOverlay()
  }

  private finishNodeDrag(event: PointerEvent): void {
    const drag = this.nodeDrag
    if (!drag)
      return
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    this.nodeDrag = null
    this.suppressClickOnce()
    if (drag.moved) {
      this.commitPathCommands(drag.path, drag.previewCommands)
    }
    else {
      this.renderNodeOverlay()
      this.renderPathEditor()
    }
  }

  private commitPathCommands(
    path: ElementPath,
    commands: PathCommand[],
    options: { rebuildPanel: boolean, coalesceKey?: string } = { rebuildPanel: true },
  ): void {
    const nextDocument = updateElementsAttributes(this.state.document, [path], {
      d: serializePathData(commands),
    })
    this.applyDocumentEdit(nextDocument, options)
  }

  private renderPathEditor(): void {
    const context = this.activePathContext()
    if (!context) {
      this.pathSectionEl.hidden = true
      this.pathEditorEl.replaceChildren()
      return
    }
    this.pathSectionEl.hidden = false
    const container = this.pathEditorEl
    container.replaceChildren()
    const commands = this.nodeDrag?.previewCommands ?? context.commands
    const nodes = getPathAnchorNodes(commands)
    const activePosition = this.activeNodeIndex === null
      ? -1
      : nodes.findIndex(node => node.commandIndex === this.activeNodeIndex)

    const info = document.createElement('p')
    info.className = 'path-info'
    info.textContent = activePosition >= 0
      ? `共 ${nodes.length} 个节点 · 当前节点 ${activePosition + 1}`
      : `共 ${nodes.length} 个节点`
    container.append(info)

    const actions = document.createElement('div')
    actions.className = 'path-actions'

    const addButton = document.createElement('button')
    addButton.type = 'button'
    addButton.className = 'tool-button compact'
    addButton.textContent = '添加节点'
    addButton.title = '在当前节点后的线段中点插入节点'
    addButton.disabled = findInsertableSegment(commands, this.activeNodeIndex) === null
    addButton.addEventListener('click', () => this.handleInsertPathNode())
    actions.append(addButton)

    const deleteButton = document.createElement('button')
    deleteButton.type = 'button'
    deleteButton.className = 'tool-button compact'
    deleteButton.textContent = '删除节点'
    deleteButton.title = '删除当前选中的节点（Delete / Backspace）'
    deleteButton.disabled = this.activeNodeIndex === null || deletePathNode(commands, this.activeNodeIndex) === null
    deleteButton.addEventListener('click', () => this.handleDeletePathNode())
    actions.append(deleteButton)

    const simplifyButton = document.createElement('button')
    simplifyButton.type = 'button'
    simplifyButton.className = 'tool-button compact'
    simplifyButton.textContent = '简化路径'
    simplifyButton.title = '按容差将路径简化为折线'
    simplifyButton.addEventListener('click', () => this.handleSimplifyPath())
    actions.append(simplifyButton)

    container.append(actions)

    const toleranceField = document.createElement('label')
    toleranceField.className = 'tolerance-field'
    const toleranceLabel = document.createElement('span')
    toleranceLabel.textContent = '简化容差'
    const toleranceInput = document.createElement('input')
    toleranceInput.type = 'text'
    toleranceInput.inputMode = 'decimal'
    toleranceInput.className = 'prop-input'
    toleranceInput.value = String(this.pathTolerance)
    toleranceInput.setAttribute('data-role', 'path-tolerance')
    toleranceInput.addEventListener('input', () => this.handleToleranceInput(toleranceInput, false))
    toleranceInput.addEventListener('blur', () => this.handleToleranceInput(toleranceInput, true))
    toleranceField.append(toleranceLabel, toleranceInput)
    container.append(toleranceField)

    const errorEl = document.createElement('span')
    errorEl.className = 'prop-error'
    errorEl.dataset.role = 'path-error'
    errorEl.hidden = true
    container.append(errorEl)

    const hint = document.createElement('p')
    hint.className = 'path-hint'
    hint.textContent = '拖拽圆点移动节点，拖拽方块调整曲线控制点；点击节点后可用 Delete 删除。'
    container.append(hint)
  }

  private handleToleranceInput(input: HTMLInputElement, isBlur: boolean): void {
    const value = Number(input.value.trim())
    if (!Number.isFinite(value) || value <= 0) {
      input.setAttribute('aria-invalid', 'true')
      this.setPathEditorError('容差必须是大于 0 的数字')
      if (isBlur) {
        input.value = String(this.pathTolerance)
        input.removeAttribute('aria-invalid')
      }
      return
    }
    input.removeAttribute('aria-invalid')
    this.setPathEditorError(null)
    this.pathTolerance = value
    if (isBlur)
      input.value = String(value)
  }

  private handleInsertPathNode(): void {
    const context = this.activePathContext()
    if (!context)
      return
    const segmentIndex = findInsertableSegment(context.commands, this.activeNodeIndex)
    if (segmentIndex === null) {
      this.setPathEditorError('没有可插入节点的线段')
      return
    }
    const next = splitPathSegmentAt(context.commands, segmentIndex, 0.5)
    if (!next) {
      this.setPathEditorError('无法在该线段插入节点')
      return
    }
    this.activeNodeIndex = segmentIndex
    this.commitPathCommands(context.selected.path, next)
  }

  private handleDeletePathNode(): void {
    const context = this.activePathContext()
    if (!context)
      return
    if (this.activeNodeIndex === null) {
      this.setPathEditorError('请先选择一个节点')
      return
    }
    const next = deletePathNode(context.commands, this.activeNodeIndex)
    if (!next) {
      this.setPathEditorError('无法删除该节点（起点不可删除，且至少保留两个节点）')
      return
    }
    this.activeNodeIndex = null
    this.commitPathCommands(context.selected.path, next)
  }

  private handleSimplifyPath(): void {
    const context = this.activePathContext()
    if (!context)
      return
    try {
      const simplified = simplifyPathCommands(context.commands, this.pathTolerance)
      const before = getPathAnchorNodes(context.commands).length
      const after = getPathAnchorNodes(simplified).length
      this.activeNodeIndex = null
      this.commitPathCommands(context.selected.path, simplified)
      this.showBanner(`路径已简化：${before} → ${after} 个节点`, 'info')
    }
    catch (error) {
      this.setPathEditorError(errorMessage(error))
    }
  }

  private setPathEditorError(message: string | null): void {
    const errorEl = this.pathEditorEl.querySelector<HTMLElement>('[data-role="path-error"]')
    if (!errorEl)
      return
    if (message === null) {
      errorEl.hidden = true
      errorEl.textContent = ''
      return
    }
    errorEl.hidden = false
    errorEl.textContent = message
  }

  private clientToWorld(clientX: number, clientY: number): Point {
    const rect = this.viewportSvg.getBoundingClientRect()
    return {
      x: (clientX - rect.left - this.view.panX) / this.view.zoom + this.currentViewBox.minX,
      y: (clientY - rect.top - this.view.panY) / this.view.zoom + this.currentViewBox.minY,
    }
  }

  private worldToScreen(x: number, y: number): Point {
    return {
      x: (x - this.currentViewBox.minX) * this.view.zoom + this.view.panX,
      y: (y - this.currentViewBox.minY) * this.view.zoom + this.view.panY,
    }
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
    this.renderNodeOverlay()
  }

  private suppressClickOnce(): void {
    this.suppressNextClick = true
    window.setTimeout(() => {
      this.suppressNextClick = false
    }, 0)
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
