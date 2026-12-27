import type { ArcParametersUpdate, NodeAlignMode, PathCommand, PenAnchor, Point, SvgDocument, SvgElement, SvgNode } from '@iconsome/svg'
import type { SiteThemePreference, ThemeStorageLike } from '@iconsome/ui'
import type { FileHandleLike } from './browser-files.ts'
import type { DrawStylePreset, DrawTool, ElementReorderDirection, ShapeDragTool } from './elements.ts'
import type { ExportSizePreset, SvgExportOptions } from './export.ts'
import type { HistoryState } from './history.ts'
import type { PathControlKind } from './path-edit.ts'
import type { PathSimplifyMode } from './path-panel.ts'
import type { PropertyDefinition } from './properties.ts'
import type { DrawAlignMode, DrawTransformOperation } from './transform.ts'
import type { ElementPath } from './tree.ts'
import type { ViewSize, ViewState } from './view.ts'
import type { DrawWorkspaceState, ViewBox } from './workspace.ts'
import {
  alignPathNodes,
  appendPenCommands,
  buildPathSnapTargets,
  closestPathSegment,
  closeSubpath,
  convertArcToCubics,
  convertSegmentToCubic,
  convertSegmentToLine,
  deletePathNodes,
  deleteSubpath,
  duplicateSubpath,
  fitPathCurves,
  freehandPathCommands,
  getAttribute,
  getRootElement,
  isNodeSmooth,
  joinPathNodes,
  measurePathDeviation,
  moveControlHandle,
  movePathNodes,
  normalizePathData,
  openSubpath,
  parsePathData,
  parsePathStructure,
  penPathCommands,
  polylinePathCommands,
  reverseSubpath,
  serializePathData,
  setNodeCorner,
  setNodeSmooth,
  simplifyPathCommands,
  snapPointToTargets,
  splitSubpathAtNode,
  tidyPathCommands,
  updateArcParameters,
} from '@iconsome/svg'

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
import { clientPointToWorld, snapWorldPointToGrid } from './canvas-coords.ts'
import { parseDrawLaunch } from './deeplink.ts'
import {
  appendElement,
  constrainShapeDrag,
  createPathElementFromData,
  createShapeElement,
  DEFAULT_DRAW_STYLE_PRESET,
  deleteElements,
  duplicateElements,
  getDrawStyleAttributes,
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
  findInsertableSegment,
  getPathAnchorNodes,
  getPathControlHandles,
  splitPathSegmentAt,
} from './path-edit.ts'
import { setPathEditorError as applyPathEditorError, renderPathEditorPanel } from './path-panel.ts'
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
  tool: ShapeDragTool
  start: Point
  end: Point
  preview: SVGElement
}

interface PenDraftState {
  mode: 'pen' | 'polyline'
  anchors: PenAnchor[]
  baseCommands: PathCommand[] | null
  basePath: ElementPath | null
  baseStart: Point | null
  baseElementId: string | null
  preview: SVGElement
  drag: { pointerId: number, anchorIndex: number, moved: boolean } | null
  hover: Point | null
}

interface FreehandDragState {
  pointerId: number
  points: Point[]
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
  selectedIndices: number[]
  offsetX: number
  offsetY: number
  previewCommands: PathCommand[]
  snapGuides: { x: number | null, y: number | null }
  moved: boolean
}

interface MarqueeState {
  pointerId: number
  start: Point
  current: Point
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const PATH_PRECISION = 4
const PREVIEW_SIZES = [16, 24, 32, 48, 64] as const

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
        <button type="button" class="tool-button" data-tool="pen" title="钢笔（P）：点击加点、拖拽拉曲线手柄、点击起点闭合" aria-pressed="false">钢笔</button>
        <button type="button" class="tool-button" data-tool="polyline" title="折线/多边形（Y）：点击加点、点击起点闭合" aria-pressed="false">折线</button>
        <button type="button" class="tool-button" data-tool="freehand" title="手绘（B）：自由笔划并拟合平滑曲线" aria-pressed="false">手绘</button>
      </div>
      <label class="draw-style-field">
        <span>样式</span>
        <select class="prop-input" data-role="draw-style" aria-label="绘制样式">
          <option value="line">线框（描边）</option>
          <option value="solid">实心（填充）</option>
        </select>
      </label>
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
          <button type="button" class="tool-button compact is-active" data-view-action="toggle-guides" title="显示/隐藏辅助线（安全区 / keyline / 中心线）" aria-pressed="true">辅助线</button>
        </div>
      </div>
      <div class="canvas-stage" data-role="stage" tabindex="0" aria-label="图标画布">
        <svg class="viewport-svg" data-role="viewport" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="图标画布"></svg>
        <div class="canvas-help" aria-hidden="true">滚轮缩放 · 拖拽平移 · Space+拖拽平移 · Shift/Ctrl 点击多选 · P 钢笔 / Y 折线 / B 手绘</div>
      </div>
    </section>
    <aside class="properties-panel" aria-label="属性面板">
      <section class="panel-section preview-section">
        <h2 class="panel-title">多尺寸预览</h2>
        <div class="preview-strip" data-role="preview-strip" aria-label="多尺寸预览"></div>
        <label class="export-check"><input type="checkbox" data-role="preview-dark" /> 深色背景预览</label>
      </section>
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
  private readonly guidesButtonEl: HTMLButtonElement
  private readonly drawStyleEl: HTMLSelectElement
  private readonly previewStripEl: HTMLElement
  private readonly previewDarkEl: HTMLInputElement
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
  private guidesLayerEl: SVGGElement | null = null
  private activeNodeIndex: number | null = null
  private selectedNodeIndices: number[] = []
  private marqueeState: MarqueeState | null = null
  private lastPointerDown: { time: number, x: number, y: number, elementId?: string, nodeIndex: number | null } | null = null
  private simplifyMode: PathSimplifyMode = 'polyline'
  private pathTolerance = 0.5
  private activeTool: DrawTool = 'select'
  private drawStyle: DrawStylePreset = DEFAULT_DRAW_STYLE_PRESET
  private guidesVisible = true
  private penDraft: PenDraftState | null = null
  private freehandDrag: FreehandDragState | null = null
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
    this.guidesButtonEl = this.query<HTMLButtonElement>('[data-view-action="toggle-guides"]')
    this.drawStyleEl = this.query<HTMLSelectElement>('[data-role="draw-style"]')
    this.previewStripEl = this.query<HTMLElement>('[data-role="preview-strip"]')
    this.previewDarkEl = this.query<HTMLInputElement>('[data-role="preview-dark"]')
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
    this.drawStyleEl.value = this.drawStyle
    this.drawStyleEl.addEventListener('change', () => {
      this.drawStyle = this.drawStyleEl.value === 'solid'
        ? 'solid'
        : 'line'
      this.refreshDraftPreviewStyle()
    })
    this.previewDarkEl.addEventListener('change', () => {
      this.renderPreviewStrip()
    })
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
    this.clearNodeSelection()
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
    this.clearNodeSelection()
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
      case 'toggle-guides':
        this.guidesVisible = !this.guidesVisible
        this.guidesButtonEl.classList.toggle('is-active', this.guidesVisible)
        this.guidesButtonEl.setAttribute('aria-pressed', String(this.guidesVisible))
        this.renderGuides()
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
      if (this.activeTool === 'pen' || this.activeTool === 'polyline')
        this.handleDraftPointerDown(event)
      else if (this.activeTool === 'freehand')
        this.startFreehandDrag(event)
      else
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
          this.clearNodeSelection()
          this.updateSelectionUi()
          return
        }
        if (!this.selection.includes(elementId)) {
          this.selection = [elementId]
          this.clearNodeSelection()
          this.updateSelectionUi()
        }
        if (this.tryInsertNodeFromDoubleClick(event, elementId))
          return
        this.startElementDrag(event, elementId)
        return
      }
    }
    if (event.button === 0 && !this.spacePressed && event.shiftKey && this.activePathContext() && !target?.closest('[data-node-id]')) {
      this.elementPointerHandled = true
      this.startNodeMarquee(event)
      return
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
    if (this.freehandDrag && this.freehandDrag.pointerId === event.pointerId) {
      this.updateFreehandDrag(event)
      return
    }
    if (this.penDraft?.drag && this.penDraft.drag.pointerId === event.pointerId) {
      this.updatePenHandleDrag(event)
      return
    }
    if ((this.activeTool === 'pen' || this.activeTool === 'polyline') && this.penDraft && !this.spacePressed) {
      const world = this.clientToWorld(event.clientX, event.clientY)
      this.penDraft.hover = this.snapWorldPoint(world)
      this.updateDraftPreview()
      this.renderNodeOverlay()
      return
    }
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
    if (this.marqueeState && this.marqueeState.pointerId === event.pointerId) {
      this.updateNodeMarquee(event)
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
    if (this.freehandDrag && this.freehandDrag.pointerId === event.pointerId) {
      this.finishFreehandDrag(event)
      return
    }
    if (this.penDraft?.drag && this.penDraft.drag.pointerId === event.pointerId) {
      this.finishPenHandleDrag(event)
      return
    }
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
    if (this.marqueeState && this.marqueeState.pointerId === event.pointerId) {
      this.finishNodeMarquee(event)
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
    if (this.activePathContext() && this.selectedNodeIndices.length > 0) {
      this.clearNodeSelection()
      this.renderNodeOverlay()
      this.renderPathEditor()
      return
    }
    this.clearNodeSelection()
    this.lastCoalesce = null
    if (this.selection.length > 0) {
      this.selection = []
      this.updateSelectionUi()
    }
    void event
  }

  private tryInsertNodeFromDoubleClick(event: PointerEvent, elementId: string): boolean {
    const context = this.activePathContext()
    const now = Date.now()
    if (!context || this.selection.length !== 1 || this.selection[0] !== elementId) {
      this.lastPointerDown = {
        time: now,
        x: event.clientX,
        y: event.clientY,
        elementId,
        nodeIndex: null,
      }
      return false
    }
    const last = this.lastPointerDown
    if (last
      && last.elementId === elementId
      && last.nodeIndex === null
      && now - last.time < 400
      && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 6) {
      const world = this.clientToWorld(event.clientX, event.clientY)
      const closest = closestPathSegment(context.commands, world)
      const threshold = Math.min(2, Math.max(0.75, 10 / Math.max(this.view.zoom, 0.01)))
      this.lastPointerDown = null
      if (closest && closest.distance <= threshold) {
        const next = splitPathSegmentAt(context.commands, closest.commandIndex, closest.t)
        if (next) {
          this.setNodeSelection([closest.commandIndex])
          this.commitPathCommands(context.selected.path, next)
          return true
        }
      }
      return false
    }
    this.lastPointerDown = {
      time: now,
      x: event.clientX,
      y: event.clientY,
      elementId,
      nodeIndex: null,
    }
    return false
  }

  private startNodeMarquee(event: PointerEvent): void {
    const world = this.clientToWorld(event.clientX, event.clientY)
    this.marqueeState = {
      pointerId: event.pointerId,
      start: world,
      current: world,
    }
    event.preventDefault()
    this.stageEl.setPointerCapture(event.pointerId)
    this.renderNodeOverlay()
  }

  private updateNodeMarquee(event: PointerEvent): void {
    const marquee = this.marqueeState
    if (!marquee)
      return
    marquee.current = this.clientToWorld(event.clientX, event.clientY)
    this.renderNodeOverlay()
  }

  private finishNodeMarquee(event: PointerEvent): void {
    const marquee = this.marqueeState
    this.marqueeState = null
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    this.suppressClickOnce()
    if (!marquee)
      return
    const context = this.activePathContext()
    if (!context) {
      this.renderNodeOverlay()
      return
    }
    const minX = Math.min(marquee.start.x, marquee.current.x)
    const maxX = Math.max(marquee.start.x, marquee.current.x)
    const minY = Math.min(marquee.start.y, marquee.current.y)
    const maxY = Math.max(marquee.start.y, marquee.current.y)
    const inside = getPathAnchorNodes(context.commands)
      .filter(node => node.x >= minX && node.x <= maxX && node.y >= minY && node.y <= maxY)
      .map(node => node.commandIndex)
    this.setNodeSelection(inside)
    this.renderNodeOverlay()
    this.renderPathEditor()
  }

  private cyclePathNode(backwards: boolean): boolean {
    const context = this.activePathContext()
    if (!context)
      return false
    const anchors = getPathAnchorNodes(context.commands)
    if (anchors.length === 0)
      return false
    const currentPosition = anchors.findIndex(node => node.commandIndex === this.activeNodeIndex)
    const nextPosition = currentPosition < 0
      ? (backwards
          ? anchors.length - 1
          : 0)
      : (currentPosition + (backwards
          ? -1
          : 1) + anchors.length) % anchors.length
    this.setNodeSelection([anchors[nextPosition]!.commandIndex])
    this.renderNodeOverlay()
    this.renderPathEditor()
    return true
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
    if (event.key === 'Tab' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (this.cyclePathNode(event.shiftKey)) {
        event.preventDefault()
        return
      }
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
              : toolKey === 'p'
                ? 'pen'
                : toolKey === 'y'
                  ? 'polyline'
                  : toolKey === 'b'
                    ? 'freehand'
                    : null
      if (tool) {
        event.preventDefault()
        this.setActiveTool(tool)
        return
      }
    }
    if (event.key === 'Enter' && !typing && this.penDraft) {
      event.preventDefault()
      this.finishPenDraft(false)
      return
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && !typing) {
      if (this.penDraft) {
        event.preventDefault()
        this.removeLastPenAnchor()
        return
      }
      if (this.activePathContext() && this.selectedNodeIndices.length > 0) {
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
      if (this.penDraft) {
        event.preventDefault()
        this.cancelPenDraft()
        return
      }
      if (this.activeTool !== 'select') {
        this.setActiveTool('select')
        return
      }
      if (this.selectedNodeIndices.length > 0) {
        this.clearNodeSelection()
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
        if (this.activePathContext() && this.selectedNodeIndices.length > 0) {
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
    if (key === 'a' && !typing) {
      if (this.activePathContext()) {
        event.preventDefault()
        this.handleSelectAllNodes()
      }
      return
    }
    if (key === 'z' && !typing) {
      event.preventDefault()
      if (!event.shiftKey && this.penDraft) {
        this.removeLastPenAnchor()
        return
      }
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
    if (tool !== this.activeTool) {
      this.cancelPenDraft()
      this.cancelFreehandDrag()
    }
    this.activeTool = tool
    this.clearNodeSelection()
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
    this.cancelPenDraft()
    this.cancelFreehandDrag()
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
    return snapWorldPointToGrid(point, this.view.showGrid)
  }

  private startShapeDrag(event: PointerEvent): void {
    if (this.activeTool !== 'rect' && this.activeTool !== 'ellipse' && this.activeTool !== 'line')
      return
    const tool = this.activeTool
    const start = this.snapWorldPoint(this.clientToWorld(event.clientX, event.clientY))
    let preview: SVGElement
    if (tool === 'rect') {
      preview = createSvgElement('rect')
      applyDrawStyleAttributes(preview, this.drawStyle)
    }
    else if (tool === 'ellipse') {
      preview = createSvgElement('ellipse')
      applyDrawStyleAttributes(preview, this.drawStyle)
    }
    else {
      preview = createSvgElement('line')
      applyDrawStyleAttributes(preview, this.drawStyle === 'line'
        ? 'line'
        : 'line')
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
    this.clearNodeSelection()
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
    const shape = createShapeElement(drag.tool, drag.start, drag.end, { constrain: event.shiftKey, style: this.drawStyle })
    if (!shape)
      return
    const root = getRootElement(this.state.document)
    const index = root.children.length
    const next = appendElement(this.state.document, shape)
    this.selection = [
      elementPathId([index]),
    ]
    this.clearNodeSelection()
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
    this.clearNodeSelection()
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
      const previewPathData = getAttribute(previewElement, 'd')
      if (previewPathData !== undefined)
        domElement.setAttribute('d', previewPathData)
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
    this.renderPreviewStrip()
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

    const guidesLayer = createSvgElement('g')
    guidesLayer.setAttribute('class', 'guides-layer')
    this.guidesLayerEl = guidesLayer
    svg.append(guidesLayer)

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

  private clearNodeSelection(): void {
    this.selectedNodeIndices = []
    this.activeNodeIndex = null
  }

  private setNodeSelection(indices: readonly number[], active?: number | null): void {
    const unique = [
      ...new Set(indices),
    ]
    this.selectedNodeIndices = unique
    this.activeNodeIndex = active === undefined
      ? unique[unique.length - 1] ?? null
      : active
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
    this.clearNodeSelection()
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
    this.clearNodeSelection()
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
    this.clearNodeSelection()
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
    if (!context || this.selectedNodeIndices.length === 0)
      return
    const next = movePathNodes(context.commands, this.selectedNodeIndices, dx, dy)
    this.commitPathCommands(context.selected.path, next, {
      rebuildPanel: true,
      coalesceKey: `node-nudge:${context.id}:${this.selectedNodeIndices.join('.')}`,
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

  private renderPreviewStrip(): void {
    const strip = this.previewStripEl
    if (!strip)
      return
    strip.classList.toggle('is-dark', this.previewDarkEl.checked)
    const svg = serializeWorkspace(this.state)
    strip.innerHTML = PREVIEW_SIZES.map(size => `<div class="preview-item" data-preview-size="${size}" title="${size}px 预览"><div class="preview-svg">${svg}</div><span class="preview-label">${size}</span></div>`).join('')
  }

  private renderGuides(): void {
    const layer = this.guidesLayerEl
    if (!layer)
      return
    layer.replaceChildren()
    if (!this.guidesVisible)
      return
    const viewBox = this.currentViewBox
    const inset = Math.min(viewBox.width, viewBox.height) * (2 / 24)
    const width = viewBox.width - inset * 2
    const height = viewBox.height - inset * 2
    if (width <= 0 || height <= 0)
      return
    const topLeft = this.worldToScreen(viewBox.minX + inset, viewBox.minY + inset)
    const bottomRight = this.worldToScreen(viewBox.minX + inset + width, viewBox.minY + inset + height)
    const center = this.worldToScreen(viewBox.minX + viewBox.width / 2, viewBox.minY + viewBox.height / 2)
    const safe = createSvgElement('rect')
    safe.setAttribute('class', 'guide-safe')
    setRectGeometry(safe, topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y)
    const circle = createSvgElement('circle')
    circle.setAttribute('class', 'guide-circle')
    circle.setAttribute('cx', String(center.x))
    circle.setAttribute('cy', String(center.y))
    circle.setAttribute('r', String((Math.min(width, height) / 2) * this.view.zoom))
    const vertical = createSvgElement('line')
    vertical.setAttribute('class', 'guide-cross')
    vertical.setAttribute('x1', String(center.x))
    vertical.setAttribute('x2', String(center.x))
    vertical.setAttribute('y1', String(topLeft.y))
    vertical.setAttribute('y2', String(bottomRight.y))
    const horizontal = createSvgElement('line')
    horizontal.setAttribute('class', 'guide-cross')
    horizontal.setAttribute('x1', String(topLeft.x))
    horizontal.setAttribute('x2', String(bottomRight.x))
    horizontal.setAttribute('y1', String(center.y))
    horizontal.setAttribute('y2', String(center.y))
    layer.append(safe, circle, vertical, horizontal)
  }

  private createDraftPreview(): SVGElement {
    const preview = createSvgElement('path')
    preview.setAttribute('class', 'draft-preview')
    applyDrawStyleAttributes(preview, this.drawStyle)
    preview.setAttribute('opacity', '0.65')
    preview.setAttribute('pointer-events', 'none')
    this.worldGroupEl?.append(preview)
    return preview
  }

  private refreshDraftPreviewStyle(): void {
    if (this.penDraft)
      applyDrawStyleAttributes(this.penDraft.preview, this.drawStyle)
    if (this.freehandDrag)
      applyDrawStyleAttributes(this.freehandDrag.preview, this.drawStyle)
  }

  private buildDraftCommands(draft: PenDraftState, closed: boolean, includeHover: boolean): PathCommand[] {
    const anchors = draft.anchors.map(anchor => ({
      x: anchor.x,
      y: anchor.y,
      ...(anchor.out
        ? {
            out: { x: anchor.out.x, y: anchor.out.y },
          }
        : {}),
      ...(anchor.in
        ? {
            in: { x: anchor.in.x, y: anchor.in.y },
          }
        : {}),
    }))
    if (draft.baseCommands) {
      const appended = anchors.slice(1)
      if (includeHover && draft.hover)
        appended.push({ x: draft.hover.x, y: draft.hover.y })
      if (appended.length === 0 && !closed)
        return []
      return appendPenCommands(draft.baseCommands, appended, { closed })
    }
    const working = [...anchors]
    if (includeHover && draft.hover && working.length > 0)
      working.push({ x: draft.hover.x, y: draft.hover.y })
    return penPathCommands(working, { closed })
  }

  private updateDraftPreview(): void {
    const draft = this.penDraft
    if (!draft)
      return
    const commands = this.buildDraftCommands(draft, false, !draft.drag && draft.hover !== null)
    if (commands.length === 0) {
      draft.preview.removeAttribute('d')
      return
    }
    draft.preview.setAttribute('d', normalizePathData(serializePathData(commands), PATH_PRECISION))
  }

  private draftConstrainedPoint(world: Point, previous: Point | undefined, constrain: boolean): Point {
    if (!constrain || !previous)
      return this.snapWorldPoint(world)
    const dx = world.x - previous.x
    const dy = world.y - previous.y
    const length = Math.hypot(dx, dy)
    if (length === 0) {
      return {
        x: round2(previous.x),
        y: round2(previous.y),
      }
    }
    const step = Math.PI / 4
    const angle = Math.round(Math.atan2(dy, dx) / step) * step
    return {
      x: round2(previous.x + Math.cos(angle) * length),
      y: round2(previous.y + Math.sin(angle) * length),
    }
  }

  private handleDraftPointerDown(event: PointerEvent): void {
    const mode = this.activeTool === 'pen'
      ? 'pen'
      : 'polyline'
    event.preventDefault()
    const world = this.clientToWorld(event.clientX, event.clientY)
    const closeThreshold = Math.min(1.5, Math.max(0.5, 10 / Math.max(this.view.zoom, 0.01)))
    let draft = this.penDraft
    if (!draft) {
      const context = this.activePathContext()
      if (context && this.selection.length === 1) {
        const structure = parsePathStructure(context.commands)
        const subpath = structure.subpaths.length === 1
          ? structure.subpaths[0]
          : undefined
        if (subpath && !subpath.closed && subpath.nodes.length > 0) {
          const lastNode = subpath.nodes[subpath.nodes.length - 1]!
          if (Math.hypot(world.x - lastNode.x, world.y - lastNode.y) <= closeThreshold) {
            const preview = this.createDraftPreview()
            this.penDraft = {
              mode,
              anchors: [
                { x: lastNode.x, y: lastNode.y },
              ],
              baseCommands: context.commands.map(command => ({ ...command })) as PathCommand[],
              basePath: context.selected.path,
              baseStart: {
                x: subpath.nodes[0]!.x,
                y: subpath.nodes[0]!.y,
              },
              baseElementId: context.id,
              preview,
              drag: null,
              hover: null,
            }
            this.updateDraftPreview()
            this.renderNodeOverlay()
            return
          }
        }
      }
      const preview = this.createDraftPreview()
      draft = {
        mode,
        anchors: [],
        baseCommands: null,
        basePath: null,
        baseStart: null,
        baseElementId: null,
        preview,
        drag: null,
        hover: null,
      }
      this.penDraft = draft
    }
    if (draft.mode !== mode)
      return
    const previous = draft.anchors[draft.anchors.length - 1]
    const point = this.draftConstrainedPoint(world, previous, event.shiftKey)
    const startPoint = draft.baseStart ?? draft.anchors[0]
    const closeAnchorCount = draft.baseCommands
      ? draft.anchors.length >= 1
      : draft.anchors.length >= 2
    if (startPoint && closeAnchorCount && Math.hypot(point.x - startPoint.x, point.y - startPoint.y) <= closeThreshold) {
      this.finishPenDraft(true)
      return
    }
    if (draft.anchors.length === 1 && startPoint && Math.hypot(point.x - startPoint.x, point.y - startPoint.y) <= closeThreshold)
      return
    draft.anchors.push({ x: point.x, y: point.y })
    draft.hover = null
    draft.drag = {
      pointerId: event.pointerId,
      anchorIndex: draft.anchors.length - 1,
      moved: false,
    }
    this.stageEl.setPointerCapture(event.pointerId)
    this.updateDraftPreview()
    this.renderNodeOverlay()
  }

  private updatePenHandleDrag(event: PointerEvent): void {
    const draft = this.penDraft
    const drag = draft?.drag
    if (!draft || !drag)
      return
    if (draft.mode !== 'pen')
      return
    const anchor = draft.anchors[drag.anchorIndex]
    if (!anchor)
      return
    const point = this.snapWorldPoint(this.clientToWorld(event.clientX, event.clientY))
    const dx = point.x - anchor.x
    const dy = point.y - anchor.y
    if (Math.hypot(dx, dy) < 0.25) {
      anchor.out = null
      anchor.in = null
    }
    else {
      anchor.out = {
        x: round2(anchor.x + dx),
        y: round2(anchor.y + dy),
      }
      anchor.in = {
        x: round2(anchor.x - dx),
        y: round2(anchor.y - dy),
      }
      drag.moved = true
    }
    draft.hover = null
    this.updateDraftPreview()
    this.renderNodeOverlay()
  }

  private finishPenHandleDrag(event: PointerEvent): void {
    const draft = this.penDraft
    if (!draft?.drag)
      return
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    draft.drag = null
    this.updateDraftPreview()
    this.renderNodeOverlay()
  }

  private finishPenDraft(closed: boolean): void {
    const draft = this.penDraft
    if (!draft)
      return
    if (draft.drag && this.stageEl.hasPointerCapture(draft.drag.pointerId))
      this.stageEl.releasePointerCapture(draft.drag.pointerId)
    const commands = this.buildDraftCommands(draft, closed, false)
    draft.preview.remove()
    this.penDraft = null
    if (commands.length === 0 || (closed === false && draft.anchors.length < 2 && draft.baseCommands === null) || (draft.baseCommands && draft.anchors.length < 2 && !closed)) {
      this.renderNodeOverlay()
      return
    }
    if (draft.baseCommands && draft.basePath) {
      if (draft.anchors.length < 2 && !closed) {
        this.renderNodeOverlay()
        return
      }
      const d = normalizePathData(serializePathData(commands), PATH_PRECISION)
      const next = updateElementsAttributes(this.state.document, [draft.basePath], { d })
      this.selection = draft.baseElementId
        ? [draft.baseElementId]
        : this.selection
      this.applyDocumentEdit(next, { rebuildPanel: true })
      this.setActiveTool('select')
      this.showBanner(closed ? '路径已追加并闭合' : '路径已追加', 'info')
      this.renderNodeOverlay()
      return
    }
    if (draft.anchors.length < 2) {
      this.renderNodeOverlay()
      return
    }
    const d = normalizePathData(serializePathData(commands), PATH_PRECISION)
    const element = createPathElementFromData(d, this.drawStyle)
    const root = getRootElement(this.state.document)
    const index = root.children.length
    const next = appendElement(this.state.document, element)
    this.selection = [
      elementPathId([index]),
    ]
    this.applyDocumentEdit(next, { rebuildPanel: true })
    this.setActiveTool('select')
    this.showBanner(`已创建路径：${draft.anchors.length} 个节点${closed ? '（闭合）' : ''}`, 'info')
    this.renderNodeOverlay()
  }

  private cancelPenDraft(): void {
    const draft = this.penDraft
    if (!draft)
      return
    if (draft.drag && this.stageEl.hasPointerCapture(draft.drag.pointerId))
      this.stageEl.releasePointerCapture(draft.drag.pointerId)
    draft.preview.remove()
    this.penDraft = null
    this.renderNodeOverlay()
  }

  private removeLastPenAnchor(): void {
    const draft = this.penDraft
    if (!draft)
      return
    const minimum = draft.baseCommands
      ? 1
      : 0
    if (draft.anchors.length <= minimum) {
      this.cancelPenDraft()
      return
    }
    draft.anchors.pop()
    if (draft.anchors.length === 0) {
      this.cancelPenDraft()
      return
    }
    draft.hover = null
    this.updateDraftPreview()
    this.renderNodeOverlay()
  }

  private startFreehandDrag(event: PointerEvent): void {
    const point = this.snapWorldPoint(this.clientToWorld(event.clientX, event.clientY))
    const preview = this.createDraftPreview()
    this.freehandDrag = {
      pointerId: event.pointerId,
      points: [point],
      preview,
    }
    preview.setAttribute('d', serializePathData(polylinePathCommands([point])))
    this.clearNodeSelection()
    event.preventDefault()
    this.stageEl.setPointerCapture(event.pointerId)
  }

  private updateFreehandDrag(event: PointerEvent): void {
    const drag = this.freehandDrag
    if (!drag)
      return
    const point = this.snapWorldPoint(this.clientToWorld(event.clientX, event.clientY))
    const last = drag.points[drag.points.length - 1]!
    const minimumStep = Math.max(0.05, 1.5 / Math.max(this.view.zoom, 0.01))
    if (Math.hypot(point.x - last.x, point.y - last.y) < minimumStep)
      return
    drag.points.push(point)
    drag.preview.setAttribute('d', serializePathData(polylinePathCommands(drag.points)))
  }

  private finishFreehandDrag(event: PointerEvent): void {
    this.updateFreehandDrag(event)
    const drag = this.freehandDrag
    if (!drag)
      return
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    this.freehandDrag = null
    drag.preview.remove()
    if (drag.points.length < 2)
      return
    const commands = freehandPathCommands(drag.points, {
      tolerance: Math.min(1, Math.max(0.1, this.pathTolerance)),
    })
    if (commands.length === 0)
      return
    const d = normalizePathData(serializePathData(commands), PATH_PRECISION)
    const element = createPathElementFromData(d, this.drawStyle)
    const root = getRootElement(this.state.document)
    const index = root.children.length
    const next = appendElement(this.state.document, element)
    this.selection = [
      elementPathId([index]),
    ]
    this.applyDocumentEdit(next, { rebuildPanel: true })
    this.setActiveTool('select')
    this.showBanner(`已创建手绘路径：${getPathAnchorNodes(commands).length} 个节点`, 'info')
  }

  private cancelFreehandDrag(): void {
    const drag = this.freehandDrag
    if (!drag)
      return
    if (this.stageEl.hasPointerCapture(drag.pointerId))
      this.stageEl.releasePointerCapture(drag.pointerId)
    drag.preview.remove()
    this.freehandDrag = null
    this.renderNodeOverlay()
  }

  private appendPenDraftOverlay(overlay: SVGGElement): void {
    const draft = this.penDraft
    if (!draft)
      return
    const group = createSvgElement('g')
    group.setAttribute('class', 'draft-overlay')
    for (const anchor of draft.anchors) {
      const point = this.worldToScreen(anchor.x, anchor.y)
      for (const control of [anchor.out, anchor.in]) {
        if (!control)
          continue
        const controlPoint = this.worldToScreen(control.x, control.y)
        const line = createSvgElement('line')
        line.setAttribute('class', 'node-control-line')
        line.setAttribute('x1', String(point.x))
        line.setAttribute('y1', String(point.y))
        line.setAttribute('x2', String(controlPoint.x))
        line.setAttribute('y2', String(controlPoint.y))
        group.append(line)
        const rect = createSvgElement('rect')
        rect.setAttribute('class', 'draft-control')
        rect.setAttribute('x', String(controlPoint.x - 3))
        rect.setAttribute('y', String(controlPoint.y - 3))
        rect.setAttribute('width', '6')
        rect.setAttribute('height', '6')
        group.append(rect)
      }
      const circle = createSvgElement('circle')
      circle.setAttribute('class', 'draft-anchor')
      circle.setAttribute('cx', String(point.x))
      circle.setAttribute('cy', String(point.y))
      circle.setAttribute('r', '4')
      group.append(circle)
    }
    overlay.append(group)
  }

  private renderNodeOverlay(): void {
    const overlay = this.nodeOverlayEl
    if (!overlay)
      return
    overlay.replaceChildren()
    if (this.marqueeState) {
      this.appendMarqueeOverlay(overlay, this.marqueeState)
    }
    this.appendPenDraftOverlay(overlay)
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
      const active = this.selectedNodeIndices.includes(node.commandIndex)
      circle.setAttribute('class', `node-handle node-anchor${active ? ' is-active' : ''}`)
      circle.setAttribute('cx', String(point.x))
      circle.setAttribute('cy', String(point.y))
      circle.setAttribute('r', '5')
      circle.setAttribute('data-node-index', String(node.commandIndex))
      overlay.append(circle)
    }

    const guides = this.nodeDrag?.snapGuides
    if (guides) {
      if (guides.x !== null) {
        const screenX = this.worldToScreen(guides.x, 0).x
        const line = createSvgElement('line')
        line.setAttribute('class', 'snap-guide-line')
        line.setAttribute('x1', String(screenX))
        line.setAttribute('x2', String(screenX))
        line.setAttribute('y1', '0')
        line.setAttribute('y2', '100%')
        overlay.append(line)
      }
      if (guides.y !== null) {
        const screenY = this.worldToScreen(0, guides.y).y
        const line = createSvgElement('line')
        line.setAttribute('class', 'snap-guide-line')
        line.setAttribute('x1', '0')
        line.setAttribute('x2', '100%')
        line.setAttribute('y1', String(screenY))
        line.setAttribute('y2', String(screenY))
        overlay.append(line)
      }
    }
  }

  private appendMarqueeOverlay(overlay: SVGGElement, marquee: MarqueeState): void {
    const start = this.worldToScreen(marquee.start.x, marquee.start.y)
    const end = this.worldToScreen(marquee.current.x, marquee.current.y)
    const rect = createSvgElement('rect')
    rect.setAttribute('class', 'node-marquee')
    rect.setAttribute('x', String(Math.min(start.x, end.x)))
    rect.setAttribute('y', String(Math.min(start.y, end.y)))
    rect.setAttribute('width', String(Math.abs(end.x - start.x)))
    rect.setAttribute('height', String(Math.abs(end.y - start.y)))
    overlay.append(rect)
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
    if (kind === 'anchor') {
      const now = Date.now()
      const last = this.lastPointerDown
      if (last
        && last.nodeIndex === commandIndex
        && now - last.time < 400
        && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 6) {
        this.lastPointerDown = null
        this.toggleNodeSmooth(commandIndex)
        return
      }
      this.lastPointerDown = {
        time: now,
        x: event.clientX,
        y: event.clientY,
        nodeIndex: commandIndex,
      }
      const additive = event.shiftKey || event.ctrlKey || event.metaKey
      if (additive) {
        const exists = this.selectedNodeIndices.includes(commandIndex)
        const next = exists
          ? this.selectedNodeIndices.filter(index => index !== commandIndex)
          : [...this.selectedNodeIndices, commandIndex]
        this.setNodeSelection(next)
        this.renderNodeOverlay()
        this.renderPathEditor()
        return
      }
      if (!this.selectedNodeIndices.includes(commandIndex))
        this.setNodeSelection([commandIndex])
      else
        this.activeNodeIndex = commandIndex
    }
    else {
      this.activeNodeIndex = commandIndex
    }
    const target = kind === 'anchor'
      ? getPathAnchorNodes(context.commands).find(item => item.commandIndex === commandIndex)
      : getPathControlHandles(context.commands).find(item => item.commandIndex === commandIndex && item.kind === controlKind)
    if (!target)
      return

    event.preventDefault()
    const world = this.clientToWorld(event.clientX, event.clientY)
    this.nodeDrag = {
      pointerId: event.pointerId,
      id: context.id,
      path: context.selected.path,
      kind,
      commandIndex,
      controlKind,
      startCommands: context.commands.map(command => ({ ...command })),
      selectedIndices: kind === 'anchor'
        ? [...this.selectedNodeIndices]
        : [],
      offsetX: target.x - world.x,
      offsetY: target.y - world.y,
      previewCommands: context.commands.map(command => ({ ...command })),
      snapGuides: { x: null, y: null },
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
    const rawX = world.x + drag.offsetX
    const rawY = world.y + drag.offsetY
    drag.moved = true
    if (drag.kind === 'anchor') {
      let x = rawX
      let y = rawY
      let snappedX: ReturnType<typeof snapPointToTargets>['snappedX'] = null
      let snappedY: ReturnType<typeof snapPointToTargets>['snappedY'] = null
      if (!event.altKey) {
        const targets = buildPathSnapTargets(drag.startCommands, { excludeCommandIndices: drag.selectedIndices })
        const threshold = Math.min(1, 6 / Math.max(this.view.zoom, 0.01))
        const snapped = snapPointToTargets({ x: rawX, y: rawY }, targets, threshold)
        x = snapped.x
        y = snapped.y
        snappedX = snapped.snappedX
        snappedY = snapped.snappedY
        if (this.view.showGrid) {
          if (!snappedX)
            x = Math.round(rawX)
          if (!snappedY)
            y = Math.round(rawY)
        }
      }
      drag.snapGuides = {
        x: snappedX && snappedX.kind !== 'grid'
          ? x
          : null,
        y: snappedY && snappedY.kind !== 'grid'
          ? y
          : null,
      }
      const anchor = getPathAnchorNodes(drag.startCommands).find(item => item.commandIndex === drag.commandIndex)
      const origin = anchor ?? { x: rawX, y: rawY }
      const indices = drag.selectedIndices.length > 0
        ? drag.selectedIndices
        : [drag.commandIndex]
      drag.previewCommands = movePathNodes(drag.startCommands, indices, x - origin.x, y - origin.y)
    }
    else {
      const side = drag.controlKind === 'cubic-first'
        ? 'first'
        : drag.controlKind === 'quadratic'
          ? 'quadratic'
          : 'second'
      drag.previewCommands = moveControlHandle(drag.startCommands, drag.commandIndex, side, rawX, rawY, {
        mirror: !event.altKey,
      })
      drag.snapGuides = { x: null, y: null }
    }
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
      d: normalizePathData(serializePathData(commands), PATH_PRECISION),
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
    renderPathEditorPanel(this.pathEditorEl, {
      commands: this.nodeDrag?.previewCommands ?? context.commands,
      selectedNodeIndices: this.selectedNodeIndices,
      activeNodeIndex: this.activeNodeIndex,
      tolerance: this.pathTolerance,
      simplifyMode: this.simplifyMode,
      onInsertNode: () => this.handleInsertPathNode(),
      onDeleteNode: () => this.handleDeletePathNode(),
      onSelectAllNodes: () => this.handleSelectAllNodes(),
      onAlignNodes: mode => this.handleAlignNodes(mode),
      onSmoothNode: () => this.handleSetNodeSmooth(),
      onCornerNode: () => this.handleSetNodeCorner(),
      onSegmentToCurve: () => this.handleSegmentToCurve(),
      onSegmentToLine: () => this.handleSegmentToLine(),
      onArcToCurves: () => this.handleArcToCurves(),
      onArcChange: update => this.handleArcChange(update),
      onCloseSubpath: () => this.handleSubpathAction('close'),
      onOpenSubpath: () => this.handleSubpathAction('open'),
      onReverseSubpath: () => this.handleSubpathAction('reverse'),
      onSplitNode: () => this.handleSplitPathAtNode(),
      onJoinNodes: () => this.handleJoinPathNodes(),
      onDuplicateSubpath: () => this.handleSubpathAction('duplicate'),
      onDeleteSubpath: () => this.handleSubpathAction('delete'),
      onSimplify: () => this.handleSimplifyPath(),
      onTidy: () => this.handleTidyPath(),
      onToleranceInput: (input, isBlur) => this.handleToleranceInput(input, isBlur),
      onSimplifyModeChange: (mode) => {
        this.simplifyMode = mode
      },
    })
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
    this.setNodeSelection([segmentIndex])
    this.commitPathCommands(context.selected.path, next)
  }

  private handleDeletePathNode(): void {
    const context = this.activePathContext()
    if (!context)
      return
    if (this.selectedNodeIndices.length === 0) {
      this.setPathEditorError('请先选择节点')
      return
    }
    const next = deletePathNodes(context.commands, this.selectedNodeIndices)
    if (!next) {
      this.setPathEditorError('无法删除所选节点（起点不可删除，且至少保留两个节点）')
      return
    }
    this.clearNodeSelection()
    this.commitPathCommands(context.selected.path, next)
  }

  private handleSelectAllNodes(): void {
    const context = this.activePathContext()
    if (!context)
      return
    const indices = getPathAnchorNodes(context.commands).map(node => node.commandIndex)
    this.setNodeSelection(indices)
    this.renderNodeOverlay()
    this.renderPathEditor()
  }

  private handleAlignNodes(mode: NodeAlignMode): void {
    const context = this.activePathContext()
    if (!context)
      return
    if (this.selectedNodeIndices.length < 2) {
      this.setPathEditorError('请至少选择两个节点进行对齐')
      return
    }
    const next = alignPathNodes(context.commands, this.selectedNodeIndices, mode)
    if (!next) {
      this.setPathEditorError('没有可对齐的节点')
      return
    }
    this.commitPathCommands(context.selected.path, next)
  }

  private handleSetNodeSmooth(): void {
    const context = this.activePathContext()
    if (!context || this.activeNodeIndex === null) {
      this.setPathEditorError('请先选择一个节点')
      return
    }
    const next = setNodeSmooth(context.commands, this.activeNodeIndex)
    if (!next) {
      this.setPathEditorError('无法平滑该节点（需要两侧非圆弧线段，内部节点）')
      return
    }
    this.commitPathCommands(context.selected.path, next)
  }

  private handleSetNodeCorner(): void {
    const context = this.activePathContext()
    if (!context || this.activeNodeIndex === null) {
      this.setPathEditorError('请先选择一个节点')
      return
    }
    const next = setNodeCorner(context.commands, this.activeNodeIndex)
    if (!next) {
      this.setPathEditorError('无法转换该节点为角点')
      return
    }
    this.commitPathCommands(context.selected.path, next)
  }

  private toggleNodeSmooth(commandIndex: number): void {
    const context = this.activePathContext()
    if (!context)
      return
    const smooth = isNodeSmooth(context.commands, commandIndex)
    const next = smooth
      ? setNodeCorner(context.commands, commandIndex)
      : setNodeSmooth(context.commands, commandIndex)
    if (!next) {
      this.renderPathEditor()
      this.setPathEditorError(smooth
        ? '无法将该节点转为角点'
        : '无法平滑该节点（需要两侧非圆弧线段，内部节点）')
      return
    }
    this.setNodeSelection([commandIndex])
    this.commitPathCommands(context.selected.path, next)
  }

  private handleSegmentToCurve(): void {
    const context = this.activePathContext()
    if (!context || this.activeNodeIndex === null) {
      this.setPathEditorError('请先选择一个节点以定位线段')
      return
    }
    const next = convertSegmentToCubic(context.commands, this.activeNodeIndex)
    if (!next) {
      this.setPathEditorError('当前节点不能转换为曲线')
      return
    }
    const added = next.length - context.commands.length + 1
    this.setNodeSelection([this.activeNodeIndex + Math.max(0, added - 1)])
    this.commitPathCommands(context.selected.path, next)
  }

  private handleSegmentToLine(): void {
    const context = this.activePathContext()
    if (!context || this.activeNodeIndex === null) {
      this.setPathEditorError('请先选择一个节点以定位线段')
      return
    }
    const next = convertSegmentToLine(context.commands, this.activeNodeIndex)
    if (!next) {
      this.setPathEditorError('当前节点不能转换为直线')
      return
    }
    this.commitPathCommands(context.selected.path, next)
  }

  private handleArcToCurves(): void {
    const context = this.activePathContext()
    if (!context || this.activeNodeIndex === null) {
      this.setPathEditorError('请先选择圆弧端点节点')
      return
    }
    const next = convertArcToCubics(context.commands, this.activeNodeIndex)
    if (!next) {
      this.setPathEditorError('当前节点不是圆弧命令')
      return
    }
    const added = next.length - context.commands.length + 1
    this.setNodeSelection([this.activeNodeIndex + Math.max(0, added - 1)])
    this.commitPathCommands(context.selected.path, next)
  }

  private handleArcChange(update: ArcParametersUpdate): void {
    const context = this.activePathContext()
    if (!context || this.activeNodeIndex === null)
      return
    const next = updateArcParameters(context.commands, this.activeNodeIndex, update)
    if (!next) {
      this.renderPathEditor()
      this.setPathEditorError('圆弧参数无效（rx/ry/rotation 需为有效数字，且 rx/ry 不小于 0）')
      return
    }
    this.commitPathCommands(context.selected.path, next)
  }

  private activeSubpathIndex(context: PathContext): number | null {
    if (this.activeNodeIndex === null)
      return null
    const structure = parsePathStructure(context.commands)
    return structure.nodes.find(node => node.commandIndex === this.activeNodeIndex)?.subpathIndex ?? null
  }

  private handleSubpathAction(action: 'close' | 'open' | 'reverse' | 'duplicate' | 'delete'): void {
    const context = this.activePathContext()
    if (!context)
      return
    const subpathIndex = this.activeSubpathIndex(context)
    if (subpathIndex === null) {
      this.setPathEditorError('请先选择节点以定位子路径')
      return
    }
    let next: PathCommand[] | null = null
    if (action === 'close')
      next = closeSubpath(context.commands, subpathIndex)
    else if (action === 'open')
      next = openSubpath(context.commands, subpathIndex)
    else if (action === 'reverse')
      next = reverseSubpath(context.commands, subpathIndex)
    else if (action === 'duplicate')
      next = duplicateSubpath(context.commands, subpathIndex, { x: 0, y: 0 })
    else
      next = deleteSubpath(context.commands, subpathIndex)
    if (!next) {
      this.setPathEditorError(action === 'delete'
        ? '无法删除子路径（至少保留一个子路径）'
        : '子路径操作无法执行')
      return
    }
    if (action !== 'close' && action !== 'open')
      this.clearNodeSelection()
    this.commitPathCommands(context.selected.path, next)
  }

  private handleSplitPathAtNode(): void {
    const context = this.activePathContext()
    if (!context || this.activeNodeIndex === null) {
      this.setPathEditorError('请先选择要拆分的节点')
      return
    }
    const next = splitSubpathAtNode(context.commands, this.activeNodeIndex)
    if (!next) {
      this.setPathEditorError('无法在该节点拆分（开放子路径需选择内部节点，闭合子路径任意节点可断开）')
      return
    }
    this.clearNodeSelection()
    this.commitPathCommands(context.selected.path, next)
  }

  private handleJoinPathNodes(): void {
    const context = this.activePathContext()
    if (!context)
      return
    if (this.selectedNodeIndices.length !== 2) {
      this.setPathEditorError('请选择两个端点节点再连接')
      return
    }
    const first = this.selectedNodeIndices[0]!
    const second = this.selectedNodeIndices[1]!
    const next = joinPathNodes(context.commands, [first, second])
    if (!next) {
      this.setPathEditorError('无法连接所选节点（需要两个开放子路径的端点，或同一开放子路径的首尾）')
      return
    }
    this.clearNodeSelection()
    this.commitPathCommands(context.selected.path, next)
  }

  private handleTidyPath(): void {
    const context = this.activePathContext()
    if (!context)
      return
    const before = getPathAnchorNodes(context.commands).length
    const tidy = tidyPathCommands(context.commands, {
      tolerance: 0.01,
      collinear: true,
      axisShorthand: true,
    })
    const after = getPathAnchorNodes(tidy).length
    this.clearNodeSelection()
    this.commitPathCommands(context.selected.path, tidy)
    this.showBanner(`路径已整理：${before} → ${after} 个节点`, 'info')
  }

  private handleSimplifyPath(): void {
    const context = this.activePathContext()
    if (!context)
      return
    try {
      const before = getPathAnchorNodes(context.commands).length
      let next: PathCommand[]
      let label = '折线简化'
      let suffix = ''
      if (this.simplifyMode === 'curves') {
        const fitted = fitPathCurves(context.commands, this.pathTolerance)
        next = fitted.commands
        label = '曲线拟合'
        const deviation = measurePathDeviation(context.commands, next)
        suffix = `，最大偏差 ≈ ${Math.round(deviation * 1000) / 1000}`
      }
      else {
        next = simplifyPathCommands(context.commands, this.pathTolerance, { mode: 'polyline' })
      }
      const after = getPathAnchorNodes(next).length
      this.clearNodeSelection()
      this.commitPathCommands(context.selected.path, next)
      this.showBanner(`路径已简化（${label}）：${before} → ${after} 个节点${suffix}`, 'info')
    }
    catch (error) {
      this.setPathEditorError(errorMessage(error))
    }
  }

  private setPathEditorError(message: string | null): void {
    applyPathEditorError(this.pathEditorEl, message)
  }

  private clientToWorld(clientX: number, clientY: number): Point {
    const rect = this.viewportSvg.getBoundingClientRect()
    return clientPointToWorld({
      clientX,
      clientY,
      rectLeft: rect.left,
      rectTop: rect.top,
      view: this.view,
      viewBox: this.currentViewBox,
    })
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
    this.renderGuides()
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

function applyDrawStyleAttributes(element: SVGElement, style: DrawStylePreset): void {
  for (const name of [
    'fill',
    'stroke',
    'stroke-width',
    'stroke-linecap',
    'stroke-linejoin',
  ])
    element.removeAttribute(name)
  for (const [name, value] of getDrawStyleAttributes(style))
    element.setAttribute(name, value)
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
