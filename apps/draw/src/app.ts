import type { ArcParametersUpdate, BBox, GuideBox, NodeAlignMode, PathCommand, PenAnchor, Point, SnapGuide, SvgDocument, SvgElement, SvgNode } from '@iconsome/svg'
import type { SiteThemePreference, ThemeStorageLike } from '@iconsome/ui'
import type { FileHandleLike } from './browser-files.ts'
import type { EditMode, NodeModeTarget } from './edit-mode.ts'
import type { DockTab, EditorPrefsStorageLike, InspectorTab, KeylineLayers } from './editor-prefs.ts'
import type { ElementMetaMap } from './element-meta.ts'
import type { DrawStylePreset, DrawTool, ElementReorderDirection, ShapeDragTool } from './elements.ts'
import type { ExportAnalysisOptions, SvgExportAnalysis, SvgExportGzipMetrics } from './export-analysis.ts'
import type { ExportSizePreset } from './export.ts'
import type { HistoryState } from './history.ts'
import type { NamespaceCatalogEntry } from './icon-browser.ts'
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
  computeGuideSnapInBox,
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
  multiplyMatrices,
  normalizePathData,
  openSubpath,
  parsePathData,
  parsePathStructure,
  penPathCommands,
  polylinePathCommands,
  reverseSubpath,
  rotateMatrix,
  scaleMatrix,
  serializePathData,
  setNodeCorner,
  setNodeSmooth,
  simplifyPathCommands,
  snapPointToTargets,
  splitSubpathAtNode,
  tidyPathCommands,
  translateMatrix,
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
import { clientPointToWorld, nudgeStep, quantizeDeltaToStep, quantizePointToStep, roundCoordinate, roundPointToPrecision } from './canvas-coords.ts'
import { parseDrawLaunch } from './deeplink.ts'
import {
  centerContentInDocument,
  cropDocumentToContent,
  updateDocumentDimensions,
} from './document-ops.ts'
import {
  canActivateNodePath,
  nodeModeEntryMessage,
  resolveEscapeAction,
  resolveModeShortcut,
  resolveNodeModeEntry,
} from './edit-mode.ts'
import { DEFAULT_KEYLINE_LAYERS, DEFAULT_MOVE_STEP, loadEditorPreferences, MOVE_STEP_PRESETS, normalizeMoveStep, saveEditorPreferences } from './editor-prefs.ts'
import {
  captureMetaByElement,
  cloneSvgElement,
  getElementMeta,
  pruneElementMeta,
  rebuildMetaFromElementMap,
  setElementMeta,
} from './element-meta.ts'
import {
  appendElement,
  constrainShapeDrag,
  createPathElementFromData,
  createShapeElement,
  DEFAULT_DRAW_STYLE_PRESET,
  deleteElements,
  duplicateElements,
  getDrawStyleAttributes,
  moveElementToIndex,
  reorderElementsWithPaths,
  SHAPE_TOOLS,
} from './elements.ts'
import { buildPathExportSnippet, buildSvgExportAnalysis, measureSvgExportGzip } from './export-analysis.ts'
import { EXPORT_SIZE_PRESETS } from './export.ts'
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
import { filterIconCatalog, namespaceIconPath, parseIconCatalog } from './icon-browser.ts'
import { computeMaterialKeylines } from './keylines.ts'
import { outlineElements } from './outline.ts'
import {
  findInsertableSegment,
  getPathAnchorNodes,
  getPathControlHandles,
  splitPathSegmentAt,
} from './path-edit.ts'
import { setPathEditorError as applyPathEditorError, renderPathEditorPanel } from './path-panel.ts'
import { EDITABLE_PROPERTIES, getCommonPropertyValue, validatePropertyValue } from './properties.ts'
import { highlightSvgSource, parseSvgSource, serializeSvgSource } from './source-editor.ts'
import {
  alignSelection,
  distributeSelection,
  getSelectionBBox,
  setSelectionBBox,
  transformSelection,
  transformSelectionMatrix,
} from './transform.ts'
import { elementPathId, findElementByPath, getElementBBoxInRoot, pruneSelection, toggleElementSelection, updateElementsAttributes } from './tree.ts'
import { DRAW_SHELL_HTML } from './ui/shell.ts'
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
  movingBox: BBox | null
  others: GuideBox[]
  guides: SnapGuide[]
  altDuplicate: boolean
  lastDx: number
  lastDy: number
}

interface TransformHandleDrag {
  pointerId: number
  handle: string
  mode: 'scale' | 'rotate'
  baseDocument: SvgDocument
  paths: ElementPath[]
  bbox: BBox
  startPoint: Point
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
  target: 'elements' | 'nodes'
  start: Point
  current: Point
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const PATH_PRECISION = 4
const PREVIEW_SIZES = [16, 24, 32, 48, 64] as const

export function mountDrawApp(root: HTMLElement): DrawApp {
  return new DrawApp(root)
}

export class DrawApp {
  private readonly root: HTMLElement
  private readonly docNameEl: HTMLElement
  private readonly docStateEl: HTMLElement
  private readonly workspaceEl: HTMLElement
  private readonly toastRegionEl: HTMLElement
  private readonly toolOptionsEl: HTMLElement
  private readonly freehandToleranceFieldEl: HTMLElement
  private readonly freehandToleranceEl: HTMLInputElement
  private readonly toolOptionsHintEl: HTMLElement
  private readonly inspectorContextEl: HTMLElement
  private readonly cursorCoordsEl: HTMLElement
  private readonly exportMenuEl: HTMLElement
  private readonly exportMenuTriggerEl: HTMLButtonElement
  private readonly moveStepSelectEl: HTMLSelectElement
  private readonly moveStepCustomEl: HTMLInputElement
  private readonly canvasHintEl: HTMLElement
  private readonly docPropsEl: HTMLElement
  private readonly elementPropsEl: HTMLElement
  private readonly confirmEl: HTMLElement
  private readonly shortcutDialogEl: HTMLDialogElement
  private readonly stageEl: HTMLElement
  private readonly viewportSvg: SVGSVGElement
  private readonly zoomValueEl: HTMLElement
  private readonly modeBadgeEl: HTMLElement
  private readonly canvasHelpEl: HTMLElement
  private readonly gridButtonEl: HTMLButtonElement
  private readonly keylinesButtonEl: HTMLButtonElement
  private readonly keylineMenuEl: HTMLElement
  private readonly keylineMenuTriggerEl: HTMLButtonElement
  private readonly drawStyleEl: HTMLSelectElement
  private readonly previewStripEl: HTMLElement
  private readonly previewDarkEl: HTMLInputElement
  private readonly elementListEl: HTMLElement
  private readonly docWidthEl: HTMLInputElement
  private readonly docHeightEl: HTMLInputElement
  private readonly docViewboxEl: HTMLInputElement
  private readonly pathSectionEl: HTMLElement
  private readonly pathEditorEl: HTMLElement
  private readonly undoButtonEl: HTMLButtonElement
  private readonly redoButtonEl: HTMLButtonElement
  private readonly exportModeEl: HTMLSelectElement
  private readonly exportSizeEl: HTMLSelectElement
  private readonly exportPrecisionEl: HTMLSelectElement
  private readonly exportToleranceEl: HTMLInputElement
  private readonly exportMergeEl: HTMLInputElement
  private readonly exportFitEl: HTMLInputElement
  private readonly exportOutlineEl: HTMLInputElement
  private readonly exportMetricsEl: HTMLElement
  private readonly exportCliHintEl: HTMLElement
  private readonly svgSourceEl: HTMLTextAreaElement
  private readonly svgSourceHighlightEl: HTMLElement
  private readonly svgSourceFrameEl: HTMLElement
  private readonly svgSourceErrorEl: HTMLElement
  private readonly svgSourceStatusEl: HTMLElement
  private readonly drawTooltipEl: HTMLElement
  private readonly iconBrowserFilterEl: HTMLInputElement
  private readonly iconBrowserStatusEl: HTMLElement
  private readonly iconBrowserListEl: HTMLElement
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
  private keylineLayerEl: SVGGElement | null = null
  private snapGuidesLayerEl: SVGGElement | null = null
  private transformOverlayEl: SVGGElement | null = null
  private activeNodeIndex: number | null = null
  private selectedNodeIndices: number[] = []
  private marqueeState: MarqueeState | null = null
  private lastPointerDown: { time: number, x: number, y: number, elementId?: string, nodeIndex: number | null } | null = null
  private simplifyMode: PathSimplifyMode = 'polyline'
  private elementMeta: ElementMetaMap = {}
  private clipboardElements: SvgElement[] = []
  private transformHandleDrag: TransformHandleDrag | null = null
  private transformPreviewDocument: SvgDocument | null = null
  private draggingElementId: string | null = null
  private deliveryPrecision = '2'
  private exportRefreshToken = 0
  private sourceHasError = false
  private tooltipTarget: HTMLElement | null = null
  private sourcePrefix: string | null = null
  private iconCatalog: NamespaceCatalogEntry[] = []
  private iconBrowserQuery = ''
  private pathTolerance = 0.5
  private moveStep = DEFAULT_MOVE_STEP
  private leftDockOpen = true
  private inspectorOpen = true
  private dockTab: DockTab = 'elements'
  private inspectorTab: InspectorTab = 'properties'
  private editMode: EditMode = 'object'
  private activeTool: DrawTool = 'select'
  private drawStyle: DrawStylePreset = DEFAULT_DRAW_STYLE_PRESET
  private showKeylines = true
  private keylineLayers: KeylineLayers = { ...DEFAULT_KEYLINE_LAYERS }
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
  private panState: { pointerId: number, lastX: number, lastY: number, moved: boolean } | null = null
  private suppressNextClick = false
  private elementPointerHandled = false
  private spacePressed = false
  private readonly resizeObserver: ResizeObserver | null = null
  private readonly sourceResizeObserver: ResizeObserver | null = null

  constructor(root: HTMLElement) {
    this.root = root
    root.innerHTML = DRAW_SHELL_HTML
    const preferences = loadEditorPreferences(readEditorStorage(), window.innerWidth)
    this.leftDockOpen = preferences.leftDockOpen
    this.inspectorOpen = preferences.inspectorOpen
    this.dockTab = preferences.dockTab
    this.inspectorTab = preferences.inspectorTab
    this.showKeylines = preferences.showKeylines
    this.keylineLayers = { ...preferences.keylineLayers }
    this.moveStep = preferences.moveStep
    this.view = createViewState(preferences.showGrid)
    this.docNameEl = this.query('[data-role="doc-name"]')
    this.docStateEl = this.query('[data-role="doc-state"]')
    this.workspaceEl = this.query('[data-role="workspace"]')
    this.toastRegionEl = this.query('[data-role="toast-region"]')
    this.toolOptionsEl = this.query('[data-role="tool-options"]')
    this.freehandToleranceFieldEl = this.query('[data-role="freehand-tolerance-field"]')
    this.freehandToleranceEl = this.query<HTMLInputElement>('[data-role="freehand-tolerance"]')
    this.toolOptionsHintEl = this.query('[data-role="tool-options-hint"]')
    this.inspectorContextEl = this.query('[data-role="inspector-context"]')
    this.cursorCoordsEl = this.query('[data-role="cursor-coords"]')
    this.exportMenuEl = this.query('[data-role="export-menu"]')
    this.exportMenuTriggerEl = this.query<HTMLButtonElement>('[data-action="toggle-export-menu"]')
    this.moveStepSelectEl = this.query<HTMLSelectElement>('[data-role="move-step"]')
    this.moveStepCustomEl = this.query<HTMLInputElement>('[data-role="move-step-custom"]')
    this.canvasHintEl = this.query('[data-role="canvas-hint"]')
    this.docPropsEl = this.query('[data-role="doc-props"]')
    this.elementPropsEl = this.query('[data-role="element-props"]')
    this.confirmEl = this.query('[data-role="confirm"]')
    this.shortcutDialogEl = this.query<HTMLDialogElement>('[data-role="shortcut-dialog"]')
    this.stageEl = this.query('[data-role="stage"]')
    this.viewportSvg = this.query<SVGSVGElement>('[data-role="viewport"]')
    this.zoomValueEl = this.query('[data-role="zoom-value"]')
    this.modeBadgeEl = this.query('[data-role="mode-badge"]')
    this.canvasHelpEl = this.query('[data-role="canvas-help"]')
    this.gridButtonEl = this.query<HTMLButtonElement>('[data-view-action="toggle-grid"]')
    this.keylinesButtonEl = this.query<HTMLButtonElement>('[data-view-action="toggle-keylines"]')
    this.keylineMenuEl = this.query<HTMLElement>('[data-role="keyline-menu"]')
    this.keylineMenuTriggerEl = this.query<HTMLButtonElement>('[data-action="toggle-keyline-menu"]')
    this.drawStyleEl = this.query<HTMLSelectElement>('[data-role="draw-style"]')
    this.previewStripEl = this.query<HTMLElement>('[data-role="preview-strip"]')
    this.previewDarkEl = this.query<HTMLInputElement>('[data-role="preview-dark"]')
    this.elementListEl = this.query<HTMLElement>('[data-role="element-list"]')
    this.docWidthEl = this.query<HTMLInputElement>('[data-role="doc-width"]')
    this.docHeightEl = this.query<HTMLInputElement>('[data-role="doc-height"]')
    this.docViewboxEl = this.query<HTMLInputElement>('[data-role="doc-viewbox"]')
    this.pathSectionEl = this.query('[data-role="path-section"]')
    this.pathEditorEl = this.query('[data-role="path-editor"]')
    this.undoButtonEl = this.query<HTMLButtonElement>('[data-action="undo"]')
    this.redoButtonEl = this.query<HTMLButtonElement>('[data-action="redo"]')
    this.exportModeEl = this.query<HTMLSelectElement>('[data-role="export-mode"]')
    this.exportSizeEl = this.query<HTMLSelectElement>('[data-role="export-size"]')
    this.exportPrecisionEl = this.query<HTMLSelectElement>('[data-role="export-precision"]')
    this.exportToleranceEl = this.query<HTMLInputElement>('[data-role="export-tolerance"]')
    this.exportMergeEl = this.query<HTMLInputElement>('[data-role="export-merge"]')
    this.exportFitEl = this.query<HTMLInputElement>('[data-role="export-fit"]')
    this.exportOutlineEl = this.query<HTMLInputElement>('[data-role="export-outline"]')
    this.exportMetricsEl = this.query<HTMLElement>('[data-role="export-metrics"]')
    this.exportCliHintEl = this.query<HTMLElement>('[data-role="export-cli-hint"]')
    this.svgSourceEl = this.query<HTMLTextAreaElement>('[data-role="svg-source"]')
    this.svgSourceHighlightEl = this.query<HTMLElement>('[data-role="svg-source-highlight"]')
    this.svgSourceFrameEl = this.query<HTMLElement>('[data-role="source-editor-frame"]')
    this.svgSourceErrorEl = this.query<HTMLElement>('[data-role="source-error"]')
    this.svgSourceStatusEl = this.query<HTMLElement>('[data-role="source-status"]')
    this.drawTooltipEl = this.query<HTMLElement>('[data-role="draw-tooltip"]')
    this.iconBrowserFilterEl = this.query<HTMLInputElement>('[data-role="icon-browser-filter"]')
    this.iconBrowserStatusEl = this.query<HTMLElement>('[data-role="icon-browser-status"]')
    this.iconBrowserListEl = this.query<HTMLElement>('[data-role="icon-browser-list"]')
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
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      button.addEventListener('click', () => this.setEditMode(button.dataset.mode === 'node'
        ? 'node'
        : 'object'))
    }
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-tool]'))
      button.addEventListener('click', () => this.setActiveTool(button.dataset.tool as DrawTool))
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-dock-tab]')) {
      button.addEventListener('click', () => this.setDockTab(button.dataset.dockTab === 'icons'
        ? 'icons'
        : 'elements'))
    }
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-inspector-tab]'))
      button.addEventListener('click', () => this.setInspectorTab(parseInspectorTab(button.dataset.inspectorTab)))
    for (const input of root.querySelectorAll<HTMLInputElement>('[data-keyline-layer]'))
      input.addEventListener('change', () => this.handleKeylineLayerChange(input))
    this.root.addEventListener('keydown', this.handleTablistKeyDown)
    this.moveStepSelectEl.addEventListener('change', () => this.handleMoveStepSelect())
    this.moveStepCustomEl.addEventListener('change', () => this.handleMoveStepCustomChange())
    this.moveStepCustomEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        this.moveStepCustomEl.blur()
      }
    })
    this.freehandToleranceEl.value = String(this.pathTolerance)
    this.freehandToleranceEl.addEventListener('change', () => {
      const value = Number(this.freehandToleranceEl.value)
      if (Number.isFinite(value) && value >= 0.1 && value <= 1) {
        this.pathTolerance = value
        this.freehandToleranceEl.value = String(value)
      }
      else {
        this.freehandToleranceEl.value = String(this.pathTolerance)
        this.showBanner('手绘容差需在 0.1 到 1 之间', 'error')
      }
    })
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
    this.docWidthEl.addEventListener('change', () => this.handleDocumentSizeField('width'))
    this.docHeightEl.addEventListener('change', () => this.handleDocumentSizeField('height'))
    this.docViewboxEl.addEventListener('change', () => this.handleDocumentSizeField('viewBox'))
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-doc-preset]'))
      button.addEventListener('click', () => this.applyDocumentSizePreset(Number(button.dataset.docPreset)))
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-doc-action]'))
      button.addEventListener('click', () => this.handleDocumentAction(button.dataset.docAction ?? ''))
    this.elementListEl.addEventListener('click', event => this.handleElementListClick(event))
    this.elementListEl.addEventListener('change', event => this.handleElementListChange(event))
    this.elementListEl.addEventListener('dragstart', event => this.handleElementListDragStart(event))
    this.elementListEl.addEventListener('dragover', event => this.handleElementListDragOver(event))
    this.elementListEl.addEventListener('dragleave', event => this.handleElementListDragLeave(event))
    this.elementListEl.addEventListener('drop', event => this.handleElementListDrop(event))
    for (const control of [
      this.exportModeEl,
      this.exportSizeEl,
      this.exportPrecisionEl,
      this.exportMergeEl,
      this.exportFitEl,
      this.exportOutlineEl,
    ] as const)
      control.addEventListener('change', () => this.handleExportOptionChange())
    this.exportToleranceEl.addEventListener('input', () => this.handleExportOptionChange())
    this.svgSourceEl.addEventListener('input', (event) => {
      this.updateSvgSourceHighlight()
      this.handleSvgSourceInput((event as InputEvent).inputType)
    })
    this.svgSourceEl.addEventListener('scroll', () => this.syncSvgSourceScroll(), { passive: true })
    this.svgSourceEl.addEventListener('pointerup', () => this.syncSvgSourceScroll())
    this.svgSourceEl.addEventListener('blur', () => this.handleSvgSourceBlur())
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-copy-export]'))
      button.addEventListener('click', () => void this.handleCopyExport(button.dataset.copyExport ?? ''))
    this.iconBrowserFilterEl.addEventListener('input', () => {
      this.iconBrowserQuery = this.iconBrowserFilterEl.value
      this.renderIconBrowserList()
    })
    this.iconBrowserListEl.addEventListener('click', event => void this.handleIconBrowserClick(event))
    this.iconBrowserListEl.addEventListener('scroll', () => this.hideDrawTooltip(), { passive: true })
    this.root.addEventListener('pointerover', event => this.handleTooltipPointerOver(event))
    this.root.addEventListener('pointerout', event => this.handleTooltipPointerOut(event))
    this.root.addEventListener('focusin', event => this.handleTooltipFocusIn(event))
    this.root.addEventListener('focusout', event => this.handleTooltipFocusOut(event))
    window.addEventListener('scroll', () => this.hideDrawTooltip(), true)
    document.addEventListener('click', (event) => {
      const target = event.target instanceof Element
        ? event.target
        : null
      if (!this.exportMenuEl.hidden && !target?.closest('.export-menu-wrap'))
        this.closeExportMenu()
      if (!this.keylineMenuEl.hidden && !target?.closest('.keyline-menu-wrap'))
        this.closeKeylineMenu()
    })
    this.shortcutDialogEl.addEventListener('click', (event) => {
      const target = event.target instanceof Element
        ? event.target
        : null
      if (target === this.shortcutDialogEl || target?.closest('[data-action="close-shortcuts"]'))
        this.closeShortcuts()
    })
    this.shortcutDialogEl.addEventListener('cancel', (event) => {
      event.preventDefault()
      this.closeShortcuts()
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

    this.applyLayoutState()
    this.syncMoveStepUi()
    this.syncKeylinesUi()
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
    this.stageEl.addEventListener('pointerleave', () => {
      if (!this.elementDrag && !this.nodeDrag && !this.marqueeState && !this.panState && !this.transformHandleDrag && !this.shapeDrag)
        this.cursorCoordsEl.textContent = 'x — · y —'
    })

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize())
      this.resizeObserver.observe(this.stageEl)
      this.sourceResizeObserver = new ResizeObserver(() => this.syncSvgSourceScroll())
      this.sourceResizeObserver.observe(this.svgSourceEl)
    }

    this.updateExportControls()
    this.measureStageAndFit()
    this.renderDocument()
    void this.openLaunchTarget()
    void this.loadIconBrowserCatalog()
  }

  private async openLaunchTarget(): Promise<void> {
    const launch = parseDrawLaunch(window.location.search)
    if (launch.kind === 'none')
      return
    try {
      const response = await fetch(launch.path, {
        cache: 'no-cache',
        headers: { Accept: 'image/svg+xml' },
      })
      if (!response.ok)
        throw new Error(`HTTP ${response.status}`)
      const text = await response.text()
      const next = loadWorkspaceSvg(text, launch.fileName)
      this.fileHandle = null
      this.sourcePrefix = launch.kind === 'icon'
        ? launch.reference.split(':')[0] ?? null
        : null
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
    this.sourcePrefix = null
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
      this.sourcePrefix = null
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
    this.activeTool = 'select'
    this.editMode = 'object'
    this.state = next
    this.rootElement = getRootElement(next.document)
    this.currentViewBox = resolveDocumentViewBox(next.document)
    this.selection = []
    this.clearNodeSelection()
    this.nodeDrag = null
    this.marqueeState = null
    this.lastPointerDown = null
    this.history = createHistory(next.document)
    this.savedDocument = next.document
    this.lastCoalesce = null
    this.measureStageAndFit()
    this.renderDocument()
    this.updateToolUi()
  }

  private openShortcuts(): void {
    if (typeof this.shortcutDialogEl.showModal === 'function') {
      if (!this.shortcutDialogEl.open)
        this.shortcutDialogEl.showModal()
    }
    else {
      this.shortcutDialogEl.setAttribute('open', '')
    }
    this.shortcutDialogEl.querySelector<HTMLElement>('[data-action="close-shortcuts"]')?.focus()
  }

  private closeShortcuts(): void {
    if (typeof this.shortcutDialogEl.close === 'function') {
      if (this.shortcutDialogEl.open)
        this.shortcutDialogEl.close()
    }
    else if (this.shortcutDialogEl.hasAttribute('open')) {
      this.shortcutDialogEl.removeAttribute('open')
    }
    this.root.querySelector<HTMLElement>('[data-action="open-shortcuts"]')?.focus()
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
        this.closeExportMenu()
        await this.handleExportSvg()
        break
      case 'copy':
        this.closeExportMenu()
        await this.handleCopySource()
        break
      case 'toggle-export-menu':
        this.toggleExportMenu()
        break
      case 'toggle-keyline-menu':
        this.toggleKeylineMenu()
        break
      case 'open-export-tab':
        this.closeExportMenu()
        this.openInspectorTab('export')
        break
      case 'toggle-dock':
        this.toggleLeftDock()
        break
      case 'toggle-inspector':
        this.toggleInspector()
        break
      case 'open-shortcuts':
        this.openShortcuts()
        break
      case 'close-shortcuts':
        this.closeShortcuts()
        break
    }
  }

  private currentExportOptions(): ExportAnalysisOptions {
    const rawSize = this.exportSizeEl.value
    const sizePreset = (EXPORT_SIZE_PRESETS as readonly string[]).includes(rawSize)
      ? rawSize as ExportSizePreset
      : 'original'
    const mode = this.exportModeEl.value === 'canonical'
      ? 'canonical'
      : 'delivery'
    const rawTolerance = Number.parseFloat(this.exportToleranceEl.value)
    const tolerance = Number.isFinite(rawTolerance) && rawTolerance >= 0
      ? rawTolerance
      : 0.1
    const precision = this.exportPrecisionEl.value === '4'
      ? 4
      : 2
    return {
      mode,
      precision,
      tolerance,
      mergeSameStyle: this.exportMergeEl.checked,
      sizePreset,
      fitContent: this.exportFitEl.checked,
      outlineStrokes: this.exportOutlineEl.checked,
      sourcePrefix: this.sourcePrefix,
    }
  }

  private handleExportOptionChange(): void {
    if (this.exportModeEl.value === 'delivery' && !this.exportPrecisionEl.disabled) {
      this.deliveryPrecision = this.exportPrecisionEl.value === '4'
        ? '4'
        : '2'
    }
    this.updateExportControls()
    this.refreshExportPanel()
  }

  private updateExportControls(): void {
    const canonical = this.exportModeEl.value === 'canonical'
    if (canonical) {
      this.exportPrecisionEl.value = '4'
    }
    else {
      this.exportPrecisionEl.value = this.deliveryPrecision
    }
    this.exportPrecisionEl.disabled = canonical
    this.exportToleranceEl.disabled = canonical
    this.exportMergeEl.disabled = canonical
    this.exportPrecisionEl.title = canonical
      ? '规范源码固定 4 位精度'
      : '交付优化坐标精度'
    this.exportToleranceEl.title = canonical
      ? '规范源码不做简化'
      : '线性子路径 RDP 简化容差（0 关闭）'
    this.exportMergeEl.title = canonical
      ? '规范源码保留每条路径'
      : '合并展示属性一致的路径'
  }

  private refreshExportPanel(): void {
    const container = this.exportMetricsEl
    if (!container)
      return
    let analysis: SvgExportAnalysis
    try {
      analysis = buildSvgExportAnalysis(this.state.document, this.state.fileName, this.currentExportOptions())
    }
    catch (error) {
      this.exportRefreshToken++
      const message = document.createElement('p')
      message.className = 'export-metrics-error'
      message.textContent = errorMessage(error)
      container.replaceChildren(message)
      this.exportCliHintEl.textContent = ''
      return
    }
    const token = ++this.exportRefreshToken
    this.renderExportMetrics(analysis, null)
    this.exportCliHintEl.textContent = `提交：${analysis.iconifyAddCommand}`
    void measureSvgExportGzip(analysis)
      .then((gzip) => {
        if (token !== this.exportRefreshToken)
          return
        this.renderExportMetrics(analysis, gzip)
      })
      .catch(() => {
        if (token !== this.exportRefreshToken)
          return
        this.renderExportMetrics(analysis, {
          gzipBytes: {
            before: analysis.metrics.rawBytes.before,
            after: analysis.metrics.rawBytes.after,
          },
          bodyGzipBytes: {
            before: analysis.metrics.bodyRawBytes.before,
            after: analysis.metrics.bodyRawBytes.after,
          },
        })
      })
  }

  private renderExportMetrics(analysis: SvgExportAnalysis, gzip: SvgExportGzipMetrics | null): void {
    const container = this.exportMetricsEl
    container.replaceChildren()
    const rows: Array<[string, { before: number, after: number } | null]> = [
      ['路径', analysis.metrics.paths],
      ['命令', analysis.metrics.commands],
      ['小数位', analysis.metrics.decimals],
      ['SVG raw 字节', analysis.metrics.rawBytes],
      ['SVG gzip 字节', gzip?.gzipBytes ?? null],
      ['body raw 字节', analysis.metrics.bodyRawBytes],
      ['body gzip 字节', gzip?.bodyGzipBytes ?? null],
    ]
    for (const [label, pair] of rows) {
      const row = document.createElement('div')
      row.className = 'export-metric-row'
      const dt = document.createElement('dt')
      dt.textContent = label
      const dd = document.createElement('dd')
      if (!pair) {
        dd.textContent = '计算中…'
        dd.classList.add('is-pending')
      }
      else {
        dd.textContent = pair.before === pair.after
          ? String(pair.after)
          : `${pair.before} → ${pair.after}`
        if (pair.after < pair.before)
          dd.classList.add('is-reduced')
      }
      row.append(dt, dd)
      container.append(row)
    }
    const referenceRow = document.createElement('div')
    referenceRow.className = 'export-metric-row export-reference-row'
    const referenceLabel = document.createElement('dt')
    referenceLabel.textContent = '引用'
    const referenceCode = document.createElement('code')
    referenceCode.textContent = analysis.reference
    referenceRow.append(referenceLabel, referenceCode)
    container.append(referenceRow)
  }

  private handleSvgSourceInput(inputType?: string): void {
    const result = parseSvgSource(this.svgSourceEl.value, this.state.fileName)
    if (!result.ok) {
      this.setSvgSourceError(result.error)
      this.setSvgSourceStatus('源码有误，未应用')
      return
    }
    this.setSvgSourceError(null)
    this.applyDocumentEdit(result.document, {
      rebuildPanel: true,
      coalesceKey: 'svg-source',
    })
    if (inputType === 'insertFromPaste') {
      this.syncSvgSourceFromDocument(true)
      this.setSvgSourceStatus('已应用到画布 · 已格式化')
    }
    else {
      this.setSvgSourceStatus('已应用到画布')
    }
  }

  private handleSvgSourceBlur(): void {
    if (!this.sourceHasError)
      this.syncSvgSourceFromDocument(true)
  }

  private syncSvgSourceFromDocument(force: boolean = false): void {
    if (!force && document.activeElement === this.svgSourceEl)
      return
    const source = serializeSvgSource(this.state)
    if (this.svgSourceEl.value !== source)
      this.svgSourceEl.value = source
    this.updateSvgSourceHighlight()
    this.setSvgSourceError(null)
    this.setSvgSourceStatus('已与画布同步')
  }

  private updateSvgSourceHighlight(): void {
    this.svgSourceHighlightEl.innerHTML = highlightSvgSource(this.svgSourceEl.value)
    this.syncSvgSourceScroll()
  }

  private syncSvgSourceScroll(): void {
    const width = this.svgSourceEl.clientWidth
    const height = this.svgSourceEl.clientHeight
    if (width > 0 && height > 0) {
      this.svgSourceHighlightEl.style.width = `${width}px`
      this.svgSourceHighlightEl.style.height = `${height}px`
    }
    else {
      this.svgSourceHighlightEl.style.width = ''
      this.svgSourceHighlightEl.style.height = ''
    }
    this.svgSourceHighlightEl.scrollTop = this.svgSourceEl.scrollTop
    this.svgSourceHighlightEl.scrollLeft = this.svgSourceEl.scrollLeft
  }

  private setSvgSourceError(message: string | null): void {
    this.sourceHasError = Boolean(message)
    this.svgSourceEl.setAttribute('aria-invalid', String(Boolean(message)))
    this.svgSourceFrameEl.classList.toggle('is-invalid', Boolean(message))
    if (message) {
      this.svgSourceErrorEl.textContent = message
      this.svgSourceErrorEl.hidden = false
    }
    else {
      this.svgSourceErrorEl.textContent = ''
      this.svgSourceErrorEl.hidden = true
    }
  }

  private setSvgSourceStatus(text: string): void {
    this.svgSourceStatusEl.textContent = text
  }

  private handleTooltipPointerOver(event: PointerEvent): void {
    if (event.pointerType === 'touch')
      return
    const anchor = this.tooltipAnchorFromEvent(event)
    if (!anchor || this.tooltipTarget === anchor)
      return
    this.showDrawTooltip(anchor)
  }

  private handleTooltipPointerOut(event: PointerEvent): void {
    const anchor = this.tooltipAnchorFromEvent(event)
    if (!anchor || this.tooltipTarget !== anchor)
      return
    const related = event.relatedTarget
    if (related instanceof Node && anchor.contains(related))
      return
    this.hideDrawTooltip()
  }

  private handleTooltipFocusIn(event: FocusEvent): void {
    const anchor = this.tooltipAnchorFromEvent(event)
    if (anchor)
      this.showDrawTooltip(anchor)
  }

  private handleTooltipFocusOut(event: FocusEvent): void {
    const anchor = this.tooltipAnchorFromEvent(event)
    if (anchor && this.tooltipTarget === anchor)
      this.hideDrawTooltip()
  }

  private tooltipAnchorFromEvent(event: Event): HTMLElement | null {
    const target = event.target instanceof Element
      ? event.target
      : null
    return target?.closest<HTMLElement>('[data-tooltip]') ?? null
  }

  private showDrawTooltip(anchor: HTMLElement): void {
    const text = anchor.dataset.tooltip?.trim() ?? ''
    if (!text) {
      this.hideDrawTooltip()
      return
    }
    this.tooltipTarget = anchor
    this.drawTooltipEl.textContent = text
    this.drawTooltipEl.hidden = false
    this.drawTooltipEl.setAttribute('aria-hidden', 'false')
    const rect = anchor.getBoundingClientRect()
    const tipRect = this.drawTooltipEl.getBoundingClientRect()
    const margin = 8
    const left = Math.min(
      Math.max(margin, rect.left + rect.width / 2 - tipRect.width / 2),
      Math.max(margin, window.innerWidth - tipRect.width - margin),
    )
    let top = rect.top - tipRect.height - 8
    if (top < margin)
      top = Math.min(rect.bottom + 8, window.innerHeight - tipRect.height - margin)
    this.drawTooltipEl.style.left = `${Math.round(left)}px`
    this.drawTooltipEl.style.top = `${Math.max(margin, Math.round(top))}px`
  }

  private hideDrawTooltip(): void {
    if (this.tooltipTarget === null && this.drawTooltipEl.hidden)
      return
    this.tooltipTarget = null
    this.drawTooltipEl.hidden = true
    this.drawTooltipEl.setAttribute('aria-hidden', 'true')
    this.drawTooltipEl.textContent = ''
  }

  async handleExportSvg(): Promise<void> {
    try {
      const analysis = buildSvgExportAnalysis(this.state.document, this.state.fileName, this.currentExportOptions())
      const saved = await saveSvgFile({ text: analysis.content, suggestedName: analysis.fileName, handle: null })
      if (!saved)
        return
      this.showBanner(`已导出 ${saved.name} · ${analysis.iconifyAddCommand}`, 'info')
    }
    catch (error) {
      this.showBanner(`导出失败：${errorMessage(error)}`, 'error')
    }
  }

  async handleCopySource(): Promise<void> {
    try {
      const analysis = buildSvgExportAnalysis(this.state.document, this.state.fileName, this.currentExportOptions())
      await copyTextToClipboard(analysis.content)
      this.showBanner(`已复制 SVG 源码（${analysis.metrics.rawBytes.after} 字节）`, 'info')
    }
    catch (error) {
      this.showBanner(`复制失败：${errorMessage(error)}`, 'error')
    }
  }

  private async handleCopyExport(kind: string): Promise<void> {
    this.closeExportMenu()
    try {
      const options = this.currentExportOptions()
      const analysis = buildSvgExportAnalysis(this.state.document, this.state.fileName, options)
      const selectedPath = this.singleSelectedPathElement()
      const selectedSnippet = selectedPath
        ? buildPathExportSnippet(selectedPath, options)
        : null
      let text: string
      let label: string
      switch (kind) {
        case 'svg':
          text = analysis.content
          label = 'SVG 源码'
          break
        case 'body':
          text = analysis.body
          label = 'body'
          break
        case 'd':
          text = selectedSnippet
            ? selectedSnippet.d
            : analysis.paths.map(path => path.d).join(' ')
          label = 'path d'
          break
        case 'path':
          text = selectedSnippet
            ? selectedSnippet.markup
            : analysis.paths.map(path => path.markup).join('')
          label = 'path 片段'
          break
        case 'iconify':
          text = analysis.iconifyJson
          label = 'Iconify JSON'
          break
        case 'reference':
          text = analysis.reference
          label = '引用'
          break
        default:
          return
      }
      await copyTextToClipboard(text)
      this.showBanner(`已复制 ${label}`, 'info')
    }
    catch (error) {
      this.showBanner(`复制失败：${errorMessage(error)}`, 'error')
    }
  }

  private singleSelectedPathElement(): SvgElement | null {
    const paths = this.getSelectedElements()
      .map(item => item.element)
      .filter(element => element.name.toLowerCase() === 'path')
    return paths.length === 1
      ? paths[0]!
      : null
  }

  private async loadIconBrowserCatalog(): Promise<void> {
    this.iconBrowserStatusEl.textContent = '加载中…'
    try {
      const response = await fetch('/icons/metrics.json', {
        cache: 'no-cache',
        headers: { Accept: 'application/json' },
      })
      if (!response.ok)
        throw new Error(`HTTP ${response.status}`)
      const payload: unknown = await response.json()
      this.iconCatalog = parseIconCatalog(payload)
      if (this.iconCatalog.length === 0) {
        this.iconBrowserStatusEl.textContent = '未发现可用命名空间图标'
        this.iconBrowserListEl.replaceChildren()
        return
      }
      const total = this.iconCatalog.reduce((sum, entry) => sum + entry.icons.length, 0)
      this.iconBrowserStatusEl.textContent = `共 ${total} 个图标 · 悬停查看名称`
      this.renderIconBrowserList()
    }
    catch {
      this.iconBrowserStatusEl.textContent = '无法加载 /icons/metrics.json（需要站点同源静态资源）'
      this.iconBrowserListEl.replaceChildren()
    }
  }

  private renderIconBrowserList(): void {
    const container = this.iconBrowserListEl
    if (this.iconCatalog.length === 0) {
      container.replaceChildren()
      return
    }
    const filtered = filterIconCatalog(this.iconCatalog, this.iconBrowserQuery)
    this.hideDrawTooltip()
    container.replaceChildren()
    if (filtered.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'empty-hint'
      empty.textContent = '没有匹配的图标'
      container.append(empty)
      return
    }
    for (const entry of filtered) {
      const group = document.createElement('div')
      group.className = 'icon-browser-group'
      const prefix = document.createElement('div')
      prefix.className = 'icon-browser-prefix'
      prefix.textContent = entry.prefix
      const grid = document.createElement('div')
      grid.className = 'icon-browser-grid'
      for (const name of entry.icons) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'icon-browser-item'
        button.dataset.iconPrefix = entry.prefix
        button.dataset.iconName = name
        button.dataset.tooltip = `${entry.prefix}:${name}`
        button.setAttribute('aria-label', `打开 ${entry.prefix}:${name}`)
        const path = namespaceIconPath(entry.prefix, name)
        if (path) {
          const img = document.createElement('img')
          img.src = path
          img.alt = ''
          img.loading = 'lazy'
          img.draggable = false
          button.append(img)
        }
        grid.append(button)
      }
      group.append(prefix, grid)
      container.append(group)
    }
  }

  private async handleIconBrowserClick(event: MouseEvent): Promise<void> {
    const target = event.target instanceof Element
      ? event.target.closest<HTMLButtonElement>('[data-icon-prefix]')
      : null
    const prefix = target?.dataset.iconPrefix
    const name = target?.dataset.iconName
    if (!prefix || !name)
      return
    const path = namespaceIconPath(prefix, name)
    if (!path)
      return
    await this.openNamespaceIcon(prefix, name, path)
  }

  private async openNamespaceIcon(prefix: string, name: string, path: string): Promise<void> {
    if (!(await this.confirmDiscard()))
      return
    try {
      const response = await fetch(path, {
        cache: 'no-cache',
        headers: { Accept: 'image/svg+xml' },
      })
      if (!response.ok)
        throw new Error(`HTTP ${response.status}`)
      const text = await response.text()
      const next = loadWorkspaceSvg(text, `${name}.svg`)
      this.fileHandle = null
      this.sourcePrefix = prefix
      this.loadDocumentState(next)
      this.showBanner(`已打开 ${prefix}:${name}`, 'info')
    }
    catch (error) {
      this.showBanner(`无法打开 ${prefix}:${name}：${errorMessage(error)}`, 'error')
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
    const wasNodeMode = this.isNodeMode()
    const hadActiveSelection = this.selection.length > 0
    this.state = { ...this.state, document, dirty: document !== this.savedDocument }
    this.rootElement = getRootElement(document)
    this.currentViewBox = resolveDocumentViewBox(document)
    this.nodeDrag = null
    this.marqueeState = null
    this.lastPointerDown = null
    this.clearNodeSelection()
    this.renderChrome()
    this.renderCanvas()
    this.selection = pruneSelection(this.selection, new Set(this.elementByNodeId.keys()))
    if (wasNodeMode && ((hadActiveSelection && this.selection.length === 0) || (this.selection.length > 0 && !this.activePathContext()))) {
      this.editMode = 'object'
      this.clearNodeSelection()
    }
    this.renderSelectionOverlay()
    this.renderNodeOverlay()
    this.applyViewTransform()
    this.renderSelectionPanel()
    this.updateHistoryControls()
    this.updateToolUi()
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
        this.persistEditorPreferences()
        break
      case 'toggle-keylines':
        this.showKeylines = !this.showKeylines
        this.syncKeylinesUi()
        this.renderKeylines()
        this.persistEditorPreferences()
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
    if (this.isObjectSelectMode() && event.button === 0 && !this.spacePressed) {
      const transformHandle = target?.closest<SVGElement>('.transform-handle')
      if (transformHandle) {
        this.elementPointerHandled = true
        this.startTransformHandleDrag(event, transformHandle)
        return
      }
      const elementTarget = target?.closest('[data-node-id]')
      const elementId = elementTarget?.getAttribute('data-node-id')
      if (elementId) {
        if (this.isElementLocked(elementId))
          return
        this.elementPointerHandled = true
        const additive = event.shiftKey || event.ctrlKey || event.metaKey
        if (additive) {
          this.selection = toggleElementSelection(this.selection, elementId, true)
          this.clearNodeSelection()
          this.lastPointerDown = null
          this.updateSelectionUi()
          return
        }
        if (this.tryEnterNodeModeFromDoubleClick(event, elementId))
          return
        if (!this.selection.includes(elementId)) {
          this.selection = [elementId]
          this.clearNodeSelection()
          this.updateSelectionUi()
        }
        this.startElementDrag(event, elementId)
        return
      }
      this.elementPointerHandled = true
      this.startMarquee(event, 'elements')
      return
    }
    if (this.isNodeMode() && event.button === 0 && !this.spacePressed) {
      const nodeHandle = target?.closest<SVGElement>('.node-handle')
      if (nodeHandle) {
        this.elementPointerHandled = true
        this.startNodeDrag(event, nodeHandle)
        return
      }
      const elementTarget = target?.closest('[data-node-id]')
      const elementId = elementTarget?.getAttribute('data-node-id')
      if (elementId) {
        this.elementPointerHandled = true
        if (elementId !== this.selection[0]) {
          this.activateNodePath(elementId)
          return
        }
        this.handleNodeModePathPointerDown(event, elementId)
        return
      }
      if (this.activePathContext()) {
        this.elementPointerHandled = true
        this.startMarquee(event, 'nodes')
      }
      return
    }
    if (event.button === 1 || (event.button === 0 && this.spacePressed)) {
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
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    this.updateCursorCoords(event)
    if (this.transformHandleDrag && this.transformHandleDrag.pointerId === event.pointerId) {
      this.updateTransformHandleDrag(event)
      return
    }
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
      this.penDraft.hover = this.snapWorldPoint(world, event.altKey)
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
      this.updateMarquee(event)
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
    if (this.transformHandleDrag && this.transformHandleDrag.pointerId === event.pointerId) {
      this.finishTransformHandleDrag(event)
      return
    }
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
      this.finishMarquee(event)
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
    if (this.isNodeMode()) {
      if (this.selectedNodeIndices.length > 0) {
        this.clearNodeSelection()
        this.renderNodeOverlay()
        this.renderPathEditor()
        this.updateModeHint()
      }
      this.lastCoalesce = null
      return
    }
    this.lastCoalesce = null
    if (this.selection.length > 0) {
      this.selection = []
      this.updateSelectionUi()
    }
    void event
  }

  private tryEnterNodeModeFromDoubleClick(event: PointerEvent, elementId: string): boolean {
    const now = Date.now()
    const last = this.lastPointerDown
    const isDouble = last !== null
      && last.elementId === elementId
      && last.nodeIndex === null
      && now - last.time < 400
      && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 6
    if (!isDouble) {
      this.lastPointerDown = {
        time: now,
        x: event.clientX,
        y: event.clientY,
        elementId,
        nodeIndex: null,
      }
      return false
    }
    this.lastPointerDown = null
    this.elementPointerHandled = true
    const entered = this.enterNodeMode(elementId, { silent: true })
    if (!entered)
      return true
    const world = this.clientToWorld(event.clientX, event.clientY)
    this.selectNearestAnchorNear(world)
    return true
  }

  private handleNodeModePathPointerDown(event: PointerEvent, elementId: string): void {
    const context = this.activePathContext()
    if (!context || context.id !== elementId)
      return
    const now = Date.now()
    const last = this.lastPointerDown
    const isDouble = last !== null
      && last.elementId === elementId
      && last.nodeIndex === null
      && now - last.time < 400
      && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 6
    if (isDouble) {
      this.lastPointerDown = null
      const world = this.clientToWorld(event.clientX, event.clientY)
      const closest = closestPathSegment(context.commands, world)
      const threshold = Math.min(2, Math.max(0.75, 10 / Math.max(this.view.zoom, 0.01)))
      if (closest && closest.distance <= threshold) {
        const next = splitPathSegmentAt(context.commands, closest.commandIndex, closest.t)
        if (next) {
          this.setNodeSelection([closest.commandIndex])
          this.commitPathCommands(context.selected.path, next)
        }
      }
      return
    }
    this.lastPointerDown = {
      time: now,
      x: event.clientX,
      y: event.clientY,
      elementId,
      nodeIndex: null,
    }
    const world = this.clientToWorld(event.clientX, event.clientY)
    this.selectNodeNearPoint(world, context)
  }

  private selectNearestAnchorNear(world: Point): void {
    const context = this.activePathContext()
    if (!context)
      return
    const anchors = getPathAnchorNodes(context.commands)
    if (anchors.length === 0)
      return
    const threshold = Math.min(2, Math.max(0.75, 10 / Math.max(this.view.zoom, 0.01)))
    let best: { commandIndex: number, distance: number } | null = null
    for (const anchor of anchors) {
      const distance = Math.hypot(anchor.x - world.x, anchor.y - world.y)
      if (!best || distance < best.distance)
        best = { commandIndex: anchor.commandIndex, distance }
    }
    if (!best || best.distance > threshold)
      return
    this.setNodeSelection([best.commandIndex])
    this.renderNodeOverlay()
    this.renderPathEditor()
  }

  private selectNodeNearPoint(world: Point, context: PathContext): void {
    const closest = closestPathSegment(context.commands, world)
    const threshold = Math.min(2, Math.max(0.75, 10 / Math.max(this.view.zoom, 0.01)))
    if (!closest || closest.distance > threshold) {
      this.clearNodeSelection()
      this.renderNodeOverlay()
      this.renderPathEditor()
      return
    }
    const anchors = getPathAnchorNodes(context.commands)
    let best: { commandIndex: number, distance: number } | null = null
    for (const anchor of anchors) {
      const distance = Math.hypot(anchor.x - world.x, anchor.y - world.y)
      if (!best || distance < best.distance)
        best = { commandIndex: anchor.commandIndex, distance }
    }
    if (!best)
      return
    this.setNodeSelection([best.commandIndex])
    this.renderNodeOverlay()
    this.renderPathEditor()
  }

  private startMarquee(event: PointerEvent, target: MarqueeState['target']): void {
    const world = this.clientToWorld(event.clientX, event.clientY)
    this.marqueeState = {
      pointerId: event.pointerId,
      target,
      start: world,
      current: world,
    }
    event.preventDefault()
    this.stageEl.setPointerCapture(event.pointerId)
    this.renderNodeOverlay()
  }

  private updateMarquee(event: PointerEvent): void {
    const marquee = this.marqueeState
    if (!marquee)
      return
    marquee.current = this.clientToWorld(event.clientX, event.clientY)
    this.renderNodeOverlay()
  }

  private finishMarquee(event: PointerEvent): void {
    const marquee = this.marqueeState
    this.marqueeState = null
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    this.suppressClickOnce()
    if (!marquee)
      return
    const minX = Math.min(marquee.start.x, marquee.current.x)
    const maxX = Math.max(marquee.start.x, marquee.current.x)
    const minY = Math.min(marquee.start.y, marquee.current.y)
    const maxY = Math.max(marquee.start.y, marquee.current.y)
    const movedPx = Math.max((maxX - minX) * this.view.zoom, (maxY - minY) * this.view.zoom)
    if (movedPx < 3) {
      if (marquee.target === 'elements') {
        this.selection = []
        this.clearNodeSelection()
        this.lastCoalesce = null
        this.updateSelectionUi()
      }
      else {
        this.clearNodeSelection()
        this.renderNodeOverlay()
        this.renderPathEditor()
        this.updateModeHint()
      }
      return
    }
    if (marquee.target === 'elements') {
      const ids: string[] = []
      this.rootElement.children.forEach((child, index) => {
        if (child.type !== 'element')
          return
        const id = elementPathId([index])
        if (this.isElementHidden(id) || this.isElementLocked(id))
          return
        const bbox = getElementBBoxInRoot(this.rootElement, child, [index], this.state.document)
        if (!bbox)
          return
        const intersects = bbox.x < maxX && bbox.x + bbox.width > minX && bbox.y < maxY && bbox.y + bbox.height > minY
        if (intersects)
          ids.push(id)
      })
      this.selection = ids
      this.clearNodeSelection()
      this.lastCoalesce = null
      this.updateSelectionUi()
      return
    }
    const context = this.activePathContext()
    if (!context) {
      this.renderNodeOverlay()
      return
    }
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
    if (!this.exportMenuEl.hidden && event.key === 'Escape') {
      event.preventDefault()
      this.closeExportMenu()
      this.exportMenuTriggerEl.focus()
      return
    }
    if (!this.keylineMenuEl.hidden && event.key === 'Escape') {
      event.preventDefault()
      this.closeKeylineMenu()
      this.keylineMenuTriggerEl.focus()
      return
    }

    if (this.shortcutDialogEl.open) {
      if (event.key === 'Escape') {
        event.preventDefault()
        this.closeShortcuts()
      }
      return
    }
    const target = event.target instanceof HTMLElement
      ? event.target
      : null
    const typing = target !== null && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    if (!typing && event.key === '?' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault()
      this.openShortcuts()
      return
    }
    if (event.key === ' ' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (this.confirmEl.hidden) {
        event.preventDefault()
        this.spacePressed = true
        this.stageEl.classList.add('is-space-pan')
      }
      return
    }
    if (event.key === 'Tab' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (this.isNodeMode() && this.cyclePathNode(event.shiftKey)) {
        event.preventDefault()
        return
      }
    }
    if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const shortcutMode = resolveModeShortcut(event.key)
      if (shortcutMode) {
        event.preventDefault()
        this.setEditMode(shortcutMode)
        return
      }
      const creationTool = creationToolForShortcut(event.key)
      if (creationTool) {
        event.preventDefault()
        this.setActiveTool(creationTool)
        return
      }
    }
    if (event.key === 'Enter' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (this.penDraft) {
        event.preventDefault()
        this.finishPenDraft(false)
        return
      }
      if (this.isObjectSelectMode() && this.selection.length === 1) {
        event.preventDefault()
        this.enterNodeMode(this.selection[0])
      }
      return
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && !typing) {
      if (this.penDraft) {
        event.preventDefault()
        this.removeLastPenAnchor()
        return
      }
      if (this.isNodeMode()) {
        if (this.selectedNodeIndices.length > 0) {
          event.preventDefault()
          this.handleDeletePathNode()
        }
        return
      }
      if (this.selection.length > 0 && this.activeTool === 'select') {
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
      const action = resolveEscapeAction(this.editMode, this.selectedNodeIndices.length > 0, this.selection.length > 0)
      if (action === 'clear-nodes') {
        event.preventDefault()
        this.clearNodeSelection()
        this.renderNodeOverlay()
        this.renderPathEditor()
        this.updateModeHint()
      }
      else if (action === 'exit-node') {
        event.preventDefault()
        this.exitNodeMode()
      }
      else if (action === 'clear-elements') {
        event.preventDefault()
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
        const step = nudgeStep(this.moveStep, event.shiftKey)
        if (this.isNodeMode()) {
          event.preventDefault()
          if (this.selectedNodeIndices.length > 0)
            this.nudgeActivePathNode(dx * step, dy * step)
          return
        }
        if (this.selection.length > 0 && this.activeTool === 'select') {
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
      event.preventDefault()
      if (this.isNodeMode())
        this.handleSelectAllNodes()
      else if (this.isObjectSelectMode())
        this.handleSelectAllElements()
      return
    }
    if (key === 'c' && !typing) {
      if (this.isObjectSelectMode()) {
        event.preventDefault()
        this.copySelectedElements()
      }
      return
    }
    if (key === 'v' && !typing) {
      if (this.isObjectSelectMode()) {
        event.preventDefault()
        this.pasteElements()
      }
      return
    }
    if ((event.key === ']' || event.key === '}') && !typing) {
      if (this.isObjectSelectMode()) {
        event.preventDefault()
        this.handleReorderElements(event.shiftKey ? 'top' : 'up')
      }
      return
    }
    if ((event.key === '[' || event.key === '{') && !typing) {
      if (this.isObjectSelectMode()) {
        event.preventDefault()
        this.handleReorderElements(event.shiftKey ? 'bottom' : 'down')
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
      if (this.isObjectSelectMode()) {
        event.preventDefault()
        this.handleDuplicateElements()
      }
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
    if (!this.keylineMenuEl.hidden)
      this.positionKeylineMenu()
    this.syncSvgSourceScroll()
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

  private isObjectSelectMode(): boolean {
    return this.activeTool === 'select' && this.editMode === 'object'
  }

  private isNodeMode(): boolean {
    return this.activeTool === 'select' && this.editMode === 'node'
  }

  private getNodeModeTarget(id: string): NodeModeTarget | null {
    const entry = this.elementByNodeId.get(id)
    if (!entry)
      return null
    return {
      id,
      isPath: entry.element.name.toLowerCase() === 'path',
      locked: this.isElementLocked(id),
      hidden: this.isElementHidden(id),
    }
  }

  private setEditMode(mode: EditMode): void {
    if (mode === 'node') {
      this.enterNodeMode()
      return
    }
    this.exitNodeMode()
  }

  private enterNodeMode(preferredPathId?: string, options: { silent?: boolean } = {}): boolean {
    if (this.activeTool !== 'select') {
      this.cancelPenDraft()
      this.cancelFreehandDrag()
      this.activeTool = 'select'
    }
    if (preferredPathId !== undefined) {
      if (!canActivateNodePath(preferredPathId, id => this.getNodeModeTarget(id))) {
        if (!options.silent)
          this.showBanner('该元素无法进入节点模式（需为未锁定的 path）', 'error')
        return false
      }
      this.selection = [preferredPathId]
      this.clearNodeSelection()
    }
    const wasNodeMode = this.isNodeMode()
    const result = resolveNodeModeEntry(this.selection, id => this.getNodeModeTarget(id))
    if (!result.allowed) {
      if (!options.silent) {
        const message = nodeModeEntryMessage(result.reason)
        if (message)
          this.showBanner(message, 'error')
      }
      return false
    }
    this.editMode = 'node'
    if (result.activePathId === null) {
      this.selection = []
      this.clearNodeSelection()
    }
    else if (!wasNodeMode || this.selection[0] !== result.activePathId) {
      this.selection = [result.activePathId]
      this.clearNodeSelection()
    }
    this.lastPointerDown = null
    this.updateToolUi()
    this.renderSelectionOverlay()
    this.renderSelectionPanel()
    if (result.waiting && !wasNodeMode && !options.silent)
      this.showBanner('点击一个路径开始节点编辑', 'info')
    return true
  }

  private exitNodeMode(): void {
    this.cancelPenDraft()
    this.cancelFreehandDrag()
    this.activeTool = 'select'
    this.editMode = 'object'
    this.clearNodeSelection()
    this.lastPointerDown = null
    this.updateToolUi()
    this.renderSelectionOverlay()
    this.renderSelectionPanel()
  }

  private activateNodePath(id: string): boolean {
    if (!canActivateNodePath(id, targetId => this.getNodeModeTarget(targetId))) {
      this.showBanner('该元素已锁定或不可节点编辑', 'error')
      return false
    }
    if (this.selection[0] !== id)
      this.clearNodeSelection()
    this.selection = [id]
    this.lastPointerDown = null
    this.updateToolUi()
    this.renderSelectionOverlay()
    this.renderSelectionPanel()
    return true
  }

  private setActiveTool(tool: DrawTool): void {
    if (!SHAPE_TOOLS.includes(tool))
      return
    if (tool === 'select') {
      this.exitNodeMode()
      return
    }
    if (tool !== this.activeTool) {
      this.cancelPenDraft()
      this.cancelFreehandDrag()
    }
    this.activeTool = tool
    this.editMode = 'object'
    this.clearNodeSelection()
    this.lastPointerDown = null
    this.updateToolUi()
    this.renderSelectionOverlay()
    this.renderSelectionPanel()
  }

  private updateToolUi(): void {
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      const active = this.activeTool === 'select' && button.dataset.mode === this.editMode
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-pressed', String(active))
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-tool]')) {
      const active = button.dataset.tool === this.activeTool
      button.classList.toggle('is-active', active)
      button.setAttribute('aria-pressed', String(active))
    }
    this.stageEl.dataset.tool = this.activeTool === 'select'
      ? (this.editMode === 'node'
          ? 'node'
          : 'object')
      : this.activeTool
    this.stageEl.classList.toggle('is-node-mode', this.isNodeMode())
    this.updateModeHint()
    this.renderNodeOverlay()
    this.renderTransformOverlay(this.transformPreviewDocument ?? this.state.document)
  }

  private updateModeHint(): void {
    let badge = '整体模式'
    let hint = this.selection.length > 0
      ? '整体模式 · 拖动移动 · 角手柄缩放 · 顶部手柄旋转 · A / Enter 编辑节点'
      : '整体模式 · 点击选中元素 · 空白拖拽框选 · 双击元素进入节点模式'
    let toolHint = ''
    let toolLabel = ''
    let creationActive = false
    if (this.activeTool !== 'select') {
      const labels: Record<Exclude<DrawTool, 'select'>, string> = {
        rect: '矩形',
        ellipse: '椭圆',
        line: '线段',
        pen: '钢笔',
        polyline: '折线',
        freehand: '手绘',
      }
      const label = labels[this.activeTool]
      toolLabel = label
      creationActive = true
      badge = `绘制 · ${label}`
      hint = this.activeTool === 'pen'
        ? '钢笔 · 点击加点、拖拽拉曲线手柄、点击起点闭合 · Enter 完成 · Esc 取消'
        : this.activeTool === 'polyline'
          ? '折线 · 点击加点、点击起点闭合 · Enter 完成 · Esc 取消'
          : this.activeTool === 'freehand'
            ? '手绘 · 按住拖动自由绘制 · 松开后拟合平滑曲线'
            : `${label} · 拖拽绘制 · Shift 约束 · Esc 取消`
      toolHint = this.activeTool === 'pen'
        ? '点击加点 / 拖拽拉控制柄 · 点击起点闭合 · Enter 完成 · Esc 取消'
        : this.activeTool === 'polyline'
          ? '点击加点 · 点击起点闭合 · Enter 完成 · Esc 取消'
          : this.activeTool === 'freehand'
            ? '按住拖动自由绘制，松开后按容差拟合平滑曲线'
            : '拖拽绘制 · Shift 正方形/正圆/45° · Esc 取消'
    }
    else if (this.editMode === 'node') {
      badge = '节点模式'
      hint = this.activePathContext()
        ? '节点模式 · 拖动锚点/控制柄 · 双击线段插入节点 · Esc 退出'
        : '节点模式 · 点击一个路径开始节点编辑 · Esc 返回整体模式'
    }
    this.modeBadgeEl.textContent = badge
    this.modeBadgeEl.dataset.editorMode = this.activeTool === 'select'
      ? this.editMode
      : 'draw'
    this.canvasHelpEl.textContent = hint
    this.toolOptionsEl.hidden = !creationActive
    if (creationActive) {
      this.freehandToleranceFieldEl.hidden = this.activeTool !== 'freehand'
      this.toolOptionsHintEl.textContent = toolHint
      if (document.activeElement !== this.freehandToleranceEl)
        this.freehandToleranceEl.value = String(this.pathTolerance)
    }
    let context = '画布'
    if (creationActive) {
      context = `绘制 · ${toolLabel}`
    }
    else if (this.editMode === 'node') {
      context = this.activePathContext() && this.selection[0]
        ? `节点 · path ${Number.parseInt(this.selection[0], 10) + 1}`
        : '节点 · 等待路径'
    }
    else if (this.selection.length === 1 && this.selection[0]) {
      context = `整体 · path ${Number.parseInt(this.selection[0], 10) + 1}`
    }
    else if (this.selection.length > 1) {
      context = `整体 · ${this.selection.length} 个元素`
    }
    this.inspectorContextEl.textContent = context
  }

  private applyLayoutState(): void {
    this.workspaceEl.classList.toggle('is-dock-collapsed', !this.leftDockOpen)
    this.workspaceEl.classList.toggle('is-inspector-collapsed', !this.inspectorOpen)
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-action="toggle-dock"]')) {
      button.setAttribute('aria-pressed', String(this.leftDockOpen))
      if (button.classList.contains('rail-toggle'))
        button.classList.toggle('is-active', this.leftDockOpen)
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-action="toggle-inspector"]')) {
      button.setAttribute('aria-pressed', String(this.inspectorOpen))
      if (button.classList.contains('status-button'))
        button.classList.toggle('is-active', this.inspectorOpen)
    }
    for (const tab of this.root.querySelectorAll<HTMLButtonElement>('[data-dock-tab]')) {
      const active = tab.dataset.dockTab === this.dockTab
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active
        ? 0
        : -1
      tab.classList.toggle('is-active', active)
    }
    for (const panel of this.root.querySelectorAll<HTMLElement>('[data-dock-panel]'))
      panel.hidden = panel.dataset.dockPanel !== this.dockTab
    for (const tab of this.root.querySelectorAll<HTMLButtonElement>('[data-inspector-tab]')) {
      const active = tab.dataset.inspectorTab === this.inspectorTab
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active
        ? 0
        : -1
      tab.classList.toggle('is-active', active)
    }
    for (const panel of this.root.querySelectorAll<HTMLElement>('[data-inspector-panel]'))
      panel.hidden = panel.dataset.inspectorPanel !== this.inspectorTab
    this.syncSvgSourceScroll()
  }

  private setDockTab(tab: DockTab): void {
    if (this.dockTab === tab)
      return
    this.dockTab = tab
    this.applyLayoutState()
    this.persistEditorPreferences()
  }

  private setInspectorTab(tab: InspectorTab): void {
    if (this.inspectorTab === tab)
      return
    this.inspectorTab = tab
    this.applyLayoutState()
    this.persistEditorPreferences()
  }

  private toggleLeftDock(): void {
    this.leftDockOpen = !this.leftDockOpen
    this.applyLayoutState()
    this.persistEditorPreferences()
  }

  private toggleInspector(): void {
    this.inspectorOpen = !this.inspectorOpen
    this.applyLayoutState()
    this.persistEditorPreferences()
  }

  private openInspectorTab(tab: InspectorTab): void {
    this.inspectorOpen = true
    this.inspectorTab = tab
    this.applyLayoutState()
    this.persistEditorPreferences()
  }

  private persistEditorPreferences(): void {
    saveEditorPreferences({
      leftDockOpen: this.leftDockOpen,
      dockTab: this.dockTab,
      inspectorOpen: this.inspectorOpen,
      inspectorTab: this.inspectorTab,
      showGrid: this.view.showGrid,
      showKeylines: this.showKeylines,
      keylineLayers: { ...this.keylineLayers },
      moveStep: this.moveStep,
    }, readEditorStorage())
  }

  private handleMoveStepSelect(): void {
    if (this.moveStepSelectEl.value === 'custom') {
      this.moveStepCustomEl.hidden = false
      this.moveStepCustomEl.value = String(this.moveStep)
      this.moveStepCustomEl.focus()
      this.moveStepCustomEl.select()
      return
    }
    const value = normalizeMoveStep(Number.parseFloat(this.moveStepSelectEl.value))
    if (value === null) {
      this.syncMoveStepUi()
      return
    }
    this.setMoveStep(value)
  }

  private handleMoveStepCustomChange(): void {
    const value = normalizeMoveStep(Number.parseFloat(this.moveStepCustomEl.value.trim()))
    if (value === null) {
      this.syncMoveStepUi()
      this.showBanner('移动步长需为 0.001 到 10 之间的数字（最多 4 位小数）', 'error')
      return
    }
    this.setMoveStep(value)
  }

  private setMoveStep(step: number): void {
    this.moveStep = normalizeMoveStep(step) ?? DEFAULT_MOVE_STEP
    this.syncMoveStepUi()
    this.persistEditorPreferences()
  }

  private syncMoveStepUi(): void {
    const preset = MOVE_STEP_PRESETS.find(item => Math.abs(item - this.moveStep) < 1e-9)
    if (preset !== undefined) {
      this.moveStepSelectEl.value = String(preset)
      this.moveStepCustomEl.hidden = true
    }
    else {
      this.moveStepSelectEl.value = 'custom'
      this.moveStepCustomEl.hidden = false
      this.moveStepCustomEl.value = String(this.moveStep)
    }
  }

  private syncKeylinesUi(): void {
    this.keylinesButtonEl.classList.toggle('is-active', this.showKeylines)
    this.keylinesButtonEl.setAttribute('aria-pressed', String(this.showKeylines))
    for (const input of this.root.querySelectorAll<HTMLInputElement>('[data-keyline-layer]')) {
      const layer = input.dataset.keylineLayer
      if (layer === 'liveArea' || layer === 'shapes' || layer === 'centerLines')
        input.checked = this.keylineLayers[layer]
    }
  }

  private handleKeylineLayerChange(input: HTMLInputElement): void {
    const layer = input.dataset.keylineLayer
    if (layer !== 'liveArea' && layer !== 'shapes' && layer !== 'centerLines')
      return
    this.keylineLayers = {
      ...this.keylineLayers,
      [layer]: input.checked,
    }
    this.renderKeylines()
    this.persistEditorPreferences()
  }

  private toggleKeylineMenu(): void {
    this.setKeylineMenuOpen(Boolean(this.keylineMenuEl.hidden))
  }

  private closeKeylineMenu(): void {
    if (!this.keylineMenuEl.hidden)
      this.setKeylineMenuOpen(false)
  }

  private setKeylineMenuOpen(open: boolean): void {
    if (open)
      this.closeExportMenu()
    this.keylineMenuEl.hidden = !open
    this.keylineMenuTriggerEl.setAttribute('aria-expanded', String(open))
    if (open) {
      this.positionKeylineMenu()
      this.keylineMenuEl.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus()
    }
  }

  private positionKeylineMenu(): void {
    const triggerRect = this.keylineMenuTriggerEl.getBoundingClientRect()
    const menuWidth = this.keylineMenuEl.offsetWidth || 176
    const maxRight = Math.max(8, window.innerWidth - menuWidth - 8)
    const right = Math.min(Math.max(window.innerWidth - triggerRect.right, 8), maxRight)
    this.keylineMenuEl.style.right = `${right}px`
  }

  private toggleExportMenu(): void {
    this.setExportMenuOpen(Boolean(this.exportMenuEl.hidden))
  }

  private closeExportMenu(): void {
    if (!this.exportMenuEl.hidden)
      this.setExportMenuOpen(false)
  }

  private setExportMenuOpen(open: boolean): void {
    if (open)
      this.closeKeylineMenu()
    this.exportMenuEl.hidden = !open
    this.exportMenuTriggerEl.setAttribute('aria-expanded', String(open))
    if (open)
      this.exportMenuEl.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
  }

  private readonly handleTablistKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End')
      return
    const target = event.target instanceof HTMLElement
      ? event.target.closest<HTMLButtonElement>('[role="tab"]')
      : null
    if (!target)
      return
    const tablist = target.closest('[role="tablist"]')
    if (!tablist)
      return
    const tabs = [
      ...tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ]
    if (tabs.length === 0)
      return
    event.preventDefault()
    event.stopPropagation()
    const current = tabs.indexOf(target)
    let next = current
    if (event.key === 'Home')
      next = 0
    else if (event.key === 'End')
      next = tabs.length - 1
    else if (event.key === 'ArrowRight')
      next = (current + 1) % tabs.length
    else
      next = (current - 1 + tabs.length) % tabs.length
    const nextTab = tabs[next]!
    nextTab.focus()
    nextTab.click()
  }

  private updateCursorCoords(event: PointerEvent): void {
    const world = this.clientToWorld(event.clientX, event.clientY)
    this.cursorCoordsEl.textContent = `x ${formatFieldNumber(round2(world.x))} · y ${formatFieldNumber(round2(world.y))}`
  }

  private cancelActiveDrags(): void {
    this.cancelPenDraft()
    this.cancelFreehandDrag()
    this.cancelTransformHandleDrag()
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
    if (this.nodeDrag) {
      if (this.stageEl.hasPointerCapture(this.nodeDrag.pointerId))
        this.stageEl.releasePointerCapture(this.nodeDrag.pointerId)
      this.nodeDrag = null
    }
    if (this.marqueeState) {
      if (this.stageEl.hasPointerCapture(this.marqueeState.pointerId))
        this.stageEl.releasePointerCapture(this.marqueeState.pointerId)
      this.marqueeState = null
    }
  }

  private snapWorldPoint(point: Point, free = false): Point {
    return free
      ? roundPointToPrecision(point)
      : quantizePointToStep(point, this.moveStep)
  }

  private startShapeDrag(event: PointerEvent): void {
    if (this.activeTool !== 'rect' && this.activeTool !== 'ellipse' && this.activeTool !== 'line')
      return
    const tool = this.activeTool
    const start = this.snapWorldPoint(this.clientToWorld(event.clientX, event.clientY), event.altKey)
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
    const current = this.snapWorldPoint(this.clientToWorld(event.clientX, event.clientY), event.altKey)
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
    if (selected.some(item => this.isElementLocked(elementPathId(item.path))))
      return
    const paths = selected.map(item => item.path)
    const startWorld = this.clientToWorld(event.clientX, event.clientY)
    const movingBox = getSelectionBBox(this.state.document, paths)
    const selectedIds = new Set(this.selection)
    const root = getRootElement(this.state.document)
    const others: GuideBox[] = []
    root.children.forEach((child, index) => {
      if (child.type !== 'element')
        return
      const id = elementPathId([index])
      if (selectedIds.has(id) || this.isElementHidden(id))
        return
      const box = getElementBBoxInRoot(root, child, [index], this.state.document)
      if (box)
        others.push(box)
    })
    this.elementDrag = {
      pointerId: event.pointerId,
      clickedId,
      paths,
      startWorld,
      baseDocument: this.state.document,
      previewDocument: null,
      moved: false,
      movingBox,
      others,
      guides: [],
      altDuplicate: event.altKey,
      lastDx: 0,
      lastDy: 0,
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
    const rawDx = point.x - drag.startWorld.x
    const rawDy = point.y - drag.startWorld.y
    let dx = roundCoordinate(rawDx)
    let dy = roundCoordinate(rawDy)
    if (!event.altKey) {
      dx = quantizeDeltaToStep(rawDx, this.moveStep)
      dy = quantizeDeltaToStep(rawDy, this.moveStep)
      const threshold = Math.min(1, 6 / Math.max(this.view.zoom, 0.01))
      const snap = computeGuideSnapInBox(drag.movingBox, drag.others, { dx, dy }, {
        x: this.currentViewBox.minX,
        y: this.currentViewBox.minY,
        width: this.currentViewBox.width,
        height: this.currentViewBox.height,
      }, threshold)
      dx = roundCoordinate(dx + snap.adjustmentX)
      dy = roundCoordinate(dy + snap.adjustmentY)
      drag.guides = snap.guides
      this.renderElementSnapGuides(drag.guides)
    }
    else {
      drag.guides = []
      this.renderElementSnapGuides([])
    }
    drag.lastDx = dx
    drag.lastDy = dy
    if (dx === 0 && dy === 0)
      return
    const preview = transformSelection(drag.baseDocument, drag.paths, { type: 'move', dx, dy })
    if (!preview)
      return
    drag.moved = true
    drag.previewDocument = preview
    this.applyPreviewDocumentToDom(preview)
    this.renderSelectionOverlay(preview)
  }

  private applyPreviewDocumentToDom(preview: SvgDocument): void {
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
  }

  private finishElementDrag(event: PointerEvent): void {
    const drag = this.elementDrag
    if (!drag)
      return
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    this.stageEl.classList.remove('is-moving')
    this.elementDrag = null
    this.renderElementSnapGuides([])
    if (drag.moved && drag.previewDocument) {
      if (drag.altDuplicate) {
        const captured = captureMetaByElement(getRootElement(drag.baseDocument).children, this.elementMeta)
        const duplicated = duplicateElements(drag.baseDocument, drag.paths)
        const moved = duplicated
          ? transformSelection(duplicated.document, duplicated.paths, { type: 'move', dx: drag.lastDx, dy: drag.lastDy })
          : null
        if (duplicated && moved) {
          this.elementMeta = rebuildMetaFromElementMap(getRootElement(moved).children, captured)
          this.selection = duplicated.paths.map(path => elementPathId(path))
          this.applyDocumentEdit(moved, { rebuildPanel: true })
          return
        }
      }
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
      ? `${summary.viewBox}${summary.width !== null && summary.height !== null
        ? ` · ${formatFieldNumber(summary.width)}×${formatFieldNumber(summary.height)}`
        : ''}`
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
    if (document.activeElement !== this.docWidthEl) {
      this.docWidthEl.value = summary.width !== null
        ? formatFieldNumber(summary.width)
        : ''
    }
    if (document.activeElement !== this.docHeightEl) {
      this.docHeightEl.value = summary.height !== null
        ? formatFieldNumber(summary.height)
        : ''
    }
    if (document.activeElement !== this.docViewboxEl)
      this.docViewboxEl.value = summary.viewBox ?? ''
    this.renderPreviewStrip()
    this.refreshExportPanel()
    this.syncSvgSourceFromDocument()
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

    const keylineLayer = createSvgElement('g')
    keylineLayer.setAttribute('class', 'keyline-layer')
    keylineLayer.setAttribute('data-role', 'keylines')
    keylineLayer.setAttribute('pointer-events', 'none')
    keylineLayer.setAttribute('aria-hidden', 'true')
    this.keylineLayerEl = keylineLayer
    world.append(keylineLayer)

    const content = createSvgElement('g')
    content.setAttribute('class', 'icon-content')
    const rootTransform = getAttribute(this.rootElement, 'transform')
    if (rootTransform)
      content.setAttribute('transform', rootTransform)
    this.rootElement.children.forEach((child, index) => {
      if (this.isElementHidden(elementPathId([index])))
        return
      this.appendNode(content, child, [index])
    })
    world.append(content)

    const selectionLayer = createSvgElement('g')
    selectionLayer.setAttribute('class', 'selection-layer')
    this.selectionLayerEl = selectionLayer
    world.append(selectionLayer)

    svg.append(world)

    const snapGuidesLayer = createSvgElement('g')
    snapGuidesLayer.setAttribute('class', 'snap-guides-layer')
    this.snapGuidesLayerEl = snapGuidesLayer
    svg.append(snapGuidesLayer)

    const nodeOverlay = createSvgElement('g')
    nodeOverlay.setAttribute('class', 'node-overlay')
    nodeOverlay.setAttribute('data-role', 'node-overlay')
    this.nodeOverlayEl = nodeOverlay
    svg.append(nodeOverlay)

    const transformOverlay = createSvgElement('g')
    transformOverlay.setAttribute('class', 'transform-overlay')
    this.transformOverlayEl = transformOverlay
    svg.append(transformOverlay)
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
    this.updateModeHint()
    this.renderSelectionOverlay()
    this.renderNodeOverlay()
    this.renderSelectionPanel()
  }

  private renderSelectionOverlay(document: SvgDocument = this.state.document): void {
    const layer = this.selectionLayerEl
    if (!layer)
      return
    layer.replaceChildren()
    if (this.isNodeMode()) {
      this.renderTransformOverlay(document)
      return
    }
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
    this.renderTransformOverlay(document)
  }

  private renderSelectionPanel(): void {
    const container = this.elementPropsEl
    container.replaceChildren()
    this.renderElementList()
    if (this.isNodeMode()) {
      this.renderNodeModePanel(container)
      this.renderPathEditor()
      return
    }
    if (this.selection.length === 0) {
      const empty = document.createElement('div')
      empty.className = 'empty-state'
      const title = document.createElement('p')
      title.textContent = '未选中元素'
      const hint = document.createElement('p')
      hint.className = 'empty-hint'
      hint.textContent = '点击画布中的元素选中；Shift/Ctrl/Cmd 点击可多选，空白拖拽框选；双击元素进入节点模式，Esc 取消选中。'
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
    if (
      selectedElements.length === 1
      && selectedElements[0]!.element.name.toLowerCase() === 'path'
      && !this.isElementLocked(this.selection[0]!)
    ) {
      const nodeRow = document.createElement('div')
      nodeRow.className = 'selection-action-group'
      const nodeButton = document.createElement('button')
      nodeButton.type = 'button'
      nodeButton.className = 'tool-button compact'
      nodeButton.dataset.elementAction = 'edit-node'
      nodeButton.textContent = '编辑节点（A）'
      nodeButton.title = '进入节点模式编辑锚点、控制柄与子路径'
      nodeButton.addEventListener('click', () => this.enterNodeMode(this.selection[0]))
      nodeRow.append(nodeButton)
      container.append(nodeRow)
    }
    container.append(this.createSelectionActions(selectedElements.length))
    if (selectedElements.length > 0) {
      this.renderSelectionTransformForm(container, selectedElements)
      this.renderPropertyForm(container, selectedElements)
    }
    this.renderPathEditor()
  }

  private renderNodeModePanel(container: HTMLElement): void {
    const context = this.activePathContext()
    const wrapper = document.createElement('div')
    wrapper.className = 'node-mode-panel'
    const summary = document.createElement('div')
    summary.className = 'selection-summary'
    summary.textContent = context
      ? '节点模式 · 已激活 1 条路径'
      : '节点模式 · 等待选择路径'
    wrapper.append(summary)
    const hint = document.createElement('p')
    hint.className = 'empty-hint'
    hint.textContent = context
      ? '在画布上拖动锚点或控制柄；Shift/Ctrl/Cmd 点击多选锚点；双击锚点切换平滑/角点；双击线段插入节点。'
      : '点击画布中的任意未锁定路径开始编辑节点；按 V 或 Esc 返回整体模式。'
    wrapper.append(hint)
    const back = document.createElement('button')
    back.type = 'button'
    back.className = 'tool-button compact'
    back.dataset.elementAction = 'exit-node-mode'
    back.textContent = '返回整体模式（V）'
    back.title = '退出节点模式回到整体操作模式'
    back.addEventListener('click', () => this.exitNodeMode())
    wrapper.append(back)
    container.append(wrapper)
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

    if (selectedCount >= 3) {
      const distributeGroup = document.createElement('div')
      distributeGroup.className = 'selection-action-group'
      distributeGroup.setAttribute('role', 'group')
      distributeGroup.setAttribute('aria-label', '分布')
      const distributeLabel = document.createElement('span')
      distributeLabel.className = 'action-label'
      distributeLabel.textContent = '分布'
      distributeGroup.append(distributeLabel)
      for (const [axis, label, title] of [
        ['horizontal', '水平等距', '水平方向等距分布'],
        ['vertical', '垂直等距', '垂直方向等距分布'],
      ] as const) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'tool-button compact'
        button.dataset.distribute = axis
        button.textContent = label
        button.title = title
        button.addEventListener('click', () => this.handleDistributeSelection(axis))
        distributeGroup.append(button)
      }
      actions.append(distributeGroup)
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
      ['outline', '轮廓化', '将选中元素的描边轮廓化为填充路径'],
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
        if (action === 'outline')
          this.handleOutlineElements()
        else if (action === 'duplicate')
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
    if (!this.assertSelectionUnlocked())
      return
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
    if (!this.assertSelectionUnlocked())
      return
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
    if (!this.assertSelectionUnlocked())
      return
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    const captured = captureMetaByElement(this.rootElement.children, this.elementMeta)
    const result = duplicateElements(this.state.document, selected.map(item => item.path))
    if (!result)
      return
    this.elementMeta = rebuildMetaFromElementMap(getRootElement(result.document).children, captured)
    this.selection = result.paths.map(path => elementPathId(path))
    this.clearNodeSelection()
    this.applyDocumentEdit(result.document, { rebuildPanel: true })
  }

  private handleOutlineElements(): void {
    if (!this.assertSelectionUnlocked())
      return
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    try {
      const result = outlineElements(this.state.document, selected.map(item => item.path))
      if (!result) {
        this.showBanner('无法轮廓化：选中元素没有可展开的描边', 'error')
        return
      }
      this.applyDocumentEdit(result.document, { rebuildPanel: true })
      this.showBanner(`已轮廓化 ${result.outlinedCount} 个元素的描边`, 'info')
    }
    catch (error) {
      this.showBanner(`轮廓化失败：${errorMessage(error)}`, 'error')
    }
  }

  private handleDeleteElements(): void {
    if (!this.assertSelectionUnlocked())
      return
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    const captured = captureMetaByElement(this.rootElement.children, this.elementMeta)
    const next = deleteElements(this.state.document, selected.map(item => item.path))
    if (!next)
      return
    this.elementMeta = rebuildMetaFromElementMap(getRootElement(next).children, captured)
    this.selection = []
    this.clearNodeSelection()
    this.applyDocumentEdit(next, { rebuildPanel: true })
  }

  private handleReorderElements(direction: ElementReorderDirection): void {
    if (!this.assertSelectionUnlocked())
      return
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    const captured = captureMetaByElement(this.rootElement.children, this.elementMeta)
    const result = reorderElementsWithPaths(this.state.document, selected.map(item => item.path), direction)
    if (!result) {
      this.showBanner('无法调整层级：请选择根层级的元素', 'error')
      return
    }
    this.elementMeta = rebuildMetaFromElementMap(getRootElement(result.document).children, captured)
    this.selection = result.paths.map(path => elementPathId(path))
    this.clearNodeSelection()
    this.applyDocumentEdit(result.document, { rebuildPanel: true })
  }

  private nudgeSelection(dx: number, dy: number): void {
    if (!this.assertSelectionUnlocked())
      return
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
    const wasNodeMode = this.isNodeMode()
    const hadActiveSelection = this.selection.length > 0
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
    const validIds = new Set(this.rootElement.children.map((_, index) => elementPathId([index])))
    this.elementMeta = pruneElementMeta(this.elementMeta, validIds)
    this.renderChrome()
    this.renderCanvas()
    this.selection = pruneSelection(this.selection, new Set(this.elementByNodeId.keys()))
    if (wasNodeMode && ((hadActiveSelection && this.selection.length === 0) || (this.selection.length > 0 && !this.activePathContext()))) {
      this.editMode = 'object'
      this.clearNodeSelection()
    }
    this.renderSelectionOverlay()
    this.renderNodeOverlay()
    this.applyViewTransform()
    if (options.rebuildPanel)
      this.renderSelectionPanel()
    this.updateHistoryControls()
    this.updateToolUi()
  }

  private activePathContext(): PathContext | null {
    if (this.selection.length !== 1)
      return null
    const id = this.selection[0]!
    if (this.isElementLocked(id))
      return null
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

  private isElementHidden(id: string): boolean {
    return getElementMeta(this.elementMeta, id).hidden === true
  }

  private isElementLocked(id: string): boolean {
    return getElementMeta(this.elementMeta, id).locked === true
  }

  private assertSelectionUnlocked(): boolean {
    if (this.getSelectedElements().some(item => this.isElementLocked(elementPathId(item.path)))) {
      this.showBanner('选中元素已锁定，请先解锁', 'error')
      return false
    }
    return true
  }

  private renderElementList(): void {
    const list = this.elementListEl
    if (!list)
      return
    const root = this.rootElement
    const rows: Array<{ index: number, id: string, meta: ReturnType<typeof getElementMeta>, bbox: BBox | null }> = []
    root.children.forEach((child, index) => {
      if (child.type !== 'element')
        return
      const id = elementPathId([index])
      rows.push({
        index,
        id,
        meta: getElementMeta(this.elementMeta, id),
        bbox: getElementBBoxInRoot(root, child, [index], this.state.document),
      })
    })
    if (rows.length === 0) {
      list.innerHTML = '<p class="empty-hint">暂无元素</p>'
      return
    }
    list.innerHTML = [...rows].reverse().map((row) => {
      const selected = this.selection.includes(row.id)
      const hidden = row.meta.hidden === true
      const locked = row.meta.locked === true
      const name = row.meta.name ?? ''
      const bboxText = row.bbox
        ? `${formatFieldNumber(row.bbox.width)}×${formatFieldNumber(row.bbox.height)}`
        : '无几何'
      return `<div class="element-row${selected ? ' is-selected' : ''}${hidden ? ' is-hidden' : ''}" draggable="true" data-element-id="${row.id}" data-element-index="${row.index}">
        <span class="element-drag-handle" aria-hidden="true">⋮⋮</span>
        <input class="element-name-input" type="text" value="${escapeHtmlAttribute(name)}" placeholder="path ${row.index + 1}" data-element-name aria-label="元素名称" maxlength="60" />
        <span class="element-bbox">${escapeHtmlAttribute(bboxText)}</span>
        <button type="button" class="tool-button compact element-meta-button" data-element-action="toggle-hidden" title="${hidden ? '显示元素' : '隐藏元素（仅编辑器）'}" aria-pressed="${hidden}">${hidden ? '显' : '隐'}</button>
        <button type="button" class="tool-button compact element-meta-button" data-element-action="toggle-lock" title="${locked ? '解锁元素' : '锁定元素'}" aria-pressed="${locked}">${locked ? '解锁' : '锁'}</button>
      </div>`
    }).join('')
  }

  private handleElementListClick(event: MouseEvent): void {
    const target = event.target instanceof Element
      ? event.target
      : null
    const row = target?.closest<HTMLElement>('.element-row')
    if (!row)
      return
    const id = row.dataset.elementId
    if (!id)
      return
    const action = target?.closest<HTMLElement>('[data-element-action]')?.getAttribute('data-element-action')
    if (action === 'toggle-hidden') {
      this.toggleElementHidden(id)
      return
    }
    if (action === 'toggle-lock') {
      this.toggleElementLocked(id)
      return
    }
    if (target?.closest('input'))
      return
    if (this.isNodeMode()) {
      this.activateNodePath(id)
      return
    }
    const additive = event.shiftKey || event.ctrlKey || event.metaKey
    if (additive)
      this.selection = toggleElementSelection(this.selection, id, true)
    else
      this.selection = [id]
    this.clearNodeSelection()
    this.lastPointerDown = null
    this.updateSelectionUi()
  }

  private handleElementListChange(event: Event): void {
    const input = event.target instanceof Element
      ? event.target.closest<HTMLInputElement>('[data-element-name]')
      : null
    const row = input?.closest<HTMLElement>('.element-row')
    const id = row?.dataset.elementId
    if (!input || !id)
      return
    this.elementMeta = setElementMeta(this.elementMeta, id, { name: input.value })
    const meta = getElementMeta(this.elementMeta, id)
    input.value = meta.name ?? ''
  }

  private handleElementListDragStart(event: DragEvent): void {
    const row = event.target instanceof Element
      ? event.target.closest<HTMLElement>('.element-row')
      : null
    const id = row?.dataset.elementId
    if (!id)
      return
    this.draggingElementId = id
    event.dataTransfer?.setData('text/plain', id)
    if (event.dataTransfer)
      event.dataTransfer.effectAllowed = 'move'
  }

  private handleElementListDragOver(event: DragEvent): void {
    if (this.draggingElementId === null)
      return
    const row = event.target instanceof Element
      ? event.target.closest<HTMLElement>('.element-row')
      : null
    if (!row)
      return
    event.preventDefault()
    if (event.dataTransfer)
      event.dataTransfer.dropEffect = 'move'
    for (const item of this.elementListEl.querySelectorAll('.element-row.is-drop-target'))
      item.classList.remove('is-drop-target')
    if (row.dataset.elementId !== this.draggingElementId)
      row.classList.add('is-drop-target')
  }

  private handleElementListDragLeave(event: DragEvent): void {
    const row = event.target instanceof Element
      ? event.target.closest<HTMLElement>('.element-row')
      : null
    row?.classList.remove('is-drop-target')
  }

  private handleElementListDrop(event: DragEvent): void {
    event.preventDefault()
    const row = event.target instanceof Element
      ? event.target.closest<HTMLElement>('.element-row')
      : null
    const targetId = row?.dataset.elementId
    const sourceId = this.draggingElementId ?? event.dataTransfer?.getData('text/plain') ?? null
    this.draggingElementId = null
    for (const item of this.elementListEl.querySelectorAll('.element-row.is-drop-target'))
      item.classList.remove('is-drop-target')
    if (!row || !targetId || !sourceId || sourceId === targetId)
      return
    const targetIndex = Number(row.dataset.elementIndex)
    const sourceRow = this.elementListEl.querySelector<HTMLElement>(`.element-row[data-element-id="${sourceId}"]`)
    const sourceIndex = Number(sourceRow?.dataset.elementIndex)
    if (!Number.isInteger(sourceIndex) || !Number.isInteger(targetIndex))
      return
    const captured = captureMetaByElement(this.rootElement.children, this.elementMeta)
    const result = moveElementToIndex(this.state.document, sourceIndex, targetIndex)
    if (!result)
      return
    this.elementMeta = rebuildMetaFromElementMap(getRootElement(result.document).children, captured)
    this.selection = this.selection.map((id) => {
      const index = Number.parseInt(id, 10)
      const mapped = result.indexMap.get(index)
      return mapped === undefined
        ? id
        : elementPathId([mapped])
    })
    this.clearNodeSelection()
    this.applyDocumentEdit(result.document, { rebuildPanel: true })
    this.showBanner('已调整元素顺序', 'info')
  }

  private toggleElementHidden(id: string): void {
    const meta = getElementMeta(this.elementMeta, id)
    const hidden = meta.hidden !== true
    const wasActiveNodePath = this.isNodeMode() && this.selection[0] === id
    this.elementMeta = setElementMeta(this.elementMeta, id, { hidden })
    if (hidden) {
      this.selection = this.selection.filter(item => item !== id)
      if (wasActiveNodePath) {
        this.editMode = 'object'
        this.clearNodeSelection()
      }
    }
    this.renderCanvas()
    this.selection = pruneSelection(this.selection, new Set(this.elementByNodeId.keys()))
    this.applyViewTransform()
    this.updateSelectionUi()
    this.updateToolUi()
  }

  private toggleElementLocked(id: string): void {
    const meta = getElementMeta(this.elementMeta, id)
    const locked = meta.locked !== true
    const wasActiveNodePath = this.isNodeMode() && this.selection[0] === id
    this.elementMeta = setElementMeta(this.elementMeta, id, { locked })
    if (locked && wasActiveNodePath) {
      this.editMode = 'object'
      this.clearNodeSelection()
    }
    this.renderSelectionOverlay()
    this.renderSelectionPanel()
    this.updateToolUi()
  }

  private renderElementSnapGuides(guides: readonly SnapGuide[]): void {
    const layer = this.snapGuidesLayerEl
    if (!layer)
      return
    layer.replaceChildren()
    if (guides.length === 0)
      return
    const topLeft = this.worldToScreen(this.currentViewBox.minX, this.currentViewBox.minY)
    const bottomRight = this.worldToScreen(this.currentViewBox.minX + this.currentViewBox.width, this.currentViewBox.minY + this.currentViewBox.height)
    for (const guide of guides) {
      const line = createSvgElement('line')
      line.setAttribute('class', 'element-snap-guide')
      if (guide.axis === 'x') {
        const x = this.worldToScreen(guide.position, 0).x
        line.setAttribute('x1', String(x))
        line.setAttribute('x2', String(x))
        line.setAttribute('y1', String(topLeft.y))
        line.setAttribute('y2', String(bottomRight.y))
      }
      else {
        const y = this.worldToScreen(0, guide.position).y
        line.setAttribute('x1', String(topLeft.x))
        line.setAttribute('x2', String(bottomRight.x))
        line.setAttribute('y1', String(y))
        line.setAttribute('y2', String(y))
      }
      layer.append(line)
    }
  }

  private renderTransformOverlay(document: SvgDocument): void {
    const overlay = this.transformOverlayEl
    if (!overlay)
      return
    overlay.replaceChildren()
    if (!this.isObjectSelectMode())
      return
    if (this.selection.length === 0)
      return
    const selected = this.getSelectedElements()
    if (selected.length === 0 || selected.some(item => this.isElementLocked(elementPathId(item.path))))
      return
    const bbox = getSelectionBBox(document, selected.map(item => item.path))
    if (!bbox || bbox.width <= 0 || bbox.height <= 0)
      return
    const corners: Array<[string, number, number]> = [
      ['nw', bbox.x, bbox.y],
      ['ne', bbox.x + bbox.width, bbox.y],
      ['se', bbox.x + bbox.width, bbox.y + bbox.height],
      ['sw', bbox.x, bbox.y + bbox.height],
    ]
    for (const [handle, x, y] of corners) {
      const point = this.worldToScreen(x, y)
      const rect = createSvgElement('rect')
      rect.setAttribute('class', 'transform-handle')
      rect.setAttribute('data-handle', handle)
      rect.setAttribute('x', String(point.x - 4))
      rect.setAttribute('y', String(point.y - 4))
      rect.setAttribute('width', '8')
      rect.setAttribute('height', '8')
      overlay.append(rect)
    }
    const topCenter = this.worldToScreen(bbox.x + bbox.width / 2, bbox.y)
    const rotatePoint = { x: topCenter.x, y: topCenter.y - 24 }
    const line = createSvgElement('line')
    line.setAttribute('class', 'transform-rotate-line')
    line.setAttribute('x1', String(topCenter.x))
    line.setAttribute('y1', String(topCenter.y))
    line.setAttribute('x2', String(rotatePoint.x))
    line.setAttribute('y2', String(rotatePoint.y))
    overlay.append(line)
    const circle = createSvgElement('circle')
    circle.setAttribute('class', 'transform-handle transform-rotate-handle')
    circle.setAttribute('data-handle', 'rotate')
    circle.setAttribute('cx', String(rotatePoint.x))
    circle.setAttribute('cy', String(rotatePoint.y))
    circle.setAttribute('r', '5')
    overlay.append(circle)
  }

  private startTransformHandleDrag(event: PointerEvent, handleEl: SVGElement): void {
    if (!this.isObjectSelectMode())
      return
    const handle = handleEl.getAttribute('data-handle') ?? ''
    if (handle === '')
      return
    const selected = this.getSelectedElements()
    if (selected.length === 0 || !this.assertSelectionUnlocked())
      return
    const paths = selected.map(item => item.path)
    const bbox = getSelectionBBox(this.state.document, paths)
    if (!bbox)
      return
    event.preventDefault()
    this.transformHandleDrag = {
      pointerId: event.pointerId,
      handle,
      mode: handle === 'rotate'
        ? 'rotate'
        : 'scale',
      baseDocument: this.state.document,
      paths,
      bbox,
      startPoint: this.clientToWorld(event.clientX, event.clientY),
      previewDocument: null,
      moved: false,
    }
    this.stageEl.setPointerCapture(event.pointerId)
  }

  private updateTransformHandleDrag(event: PointerEvent): void {
    const drag = this.transformHandleDrag
    if (!drag)
      return
    const world = this.clientToWorld(event.clientX, event.clientY)
    const bbox = drag.bbox
    let matrix: ReturnType<typeof rotateMatrix> | null = null
    if (drag.mode === 'rotate') {
      const center = {
        x: bbox.x + bbox.width / 2,
        y: bbox.y + bbox.height / 2,
      }
      const startAngle = Math.atan2(drag.startPoint.y - center.y, drag.startPoint.x - center.x)
      const currentAngle = Math.atan2(world.y - center.y, world.x - center.x)
      let delta = ((currentAngle - startAngle) * 180) / Math.PI
      if (event.shiftKey)
        delta = Math.round(delta / 15) * 15
      matrix = rotateMatrix(delta, center.x, center.y)
    }
    else {
      const anchors: Record<string, { anchorX: number, anchorY: number, handleX: number, handleY: number }> = {
        nw: {
          anchorX: bbox.x + bbox.width,
          anchorY: bbox.y + bbox.height,
          handleX: bbox.x,
          handleY: bbox.y,
        },
        ne: {
          anchorX: bbox.x,
          anchorY: bbox.y + bbox.height,
          handleX: bbox.x + bbox.width,
          handleY: bbox.y,
        },
        se: {
          anchorX: bbox.x,
          anchorY: bbox.y,
          handleX: bbox.x + bbox.width,
          handleY: bbox.y + bbox.height,
        },
        sw: {
          anchorX: bbox.x + bbox.width,
          anchorY: bbox.y,
          handleX: bbox.x,
          handleY: bbox.y + bbox.height,
        },
      }
      const config = anchors[drag.handle]
      if (!config)
        return
      const originalX = config.handleX - config.anchorX
      const originalY = config.handleY - config.anchorY
      let scaleX = originalX !== 0
        ? (world.x - config.anchorX) / originalX
        : 1
      let scaleY = originalY !== 0
        ? (world.y - config.anchorY) / originalY
        : 1
      if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY))
        return
      scaleX = Math.max(0.05, scaleX)
      scaleY = Math.max(0.05, scaleY)
      if (event.shiftKey) {
        const factor = Math.abs(scaleX) > Math.abs(scaleY)
          ? scaleX
          : scaleY
        scaleX = factor
        scaleY = factor
      }
      matrix = multiplyMatrices(
        translateMatrix(config.anchorX, config.anchorY),
        multiplyMatrices(scaleMatrix(scaleX, scaleY), translateMatrix(-config.anchorX, -config.anchorY)),
      )
    }
    const preview = transformSelectionMatrix(drag.baseDocument, drag.paths, matrix)
    if (!preview)
      return
    drag.previewDocument = preview
    drag.moved = true
    this.transformPreviewDocument = preview
    this.applyPreviewDocumentToDom(preview)
    this.renderSelectionOverlay(preview)
  }

  private finishTransformHandleDrag(event: PointerEvent): void {
    const drag = this.transformHandleDrag
    if (!drag)
      return
    if (this.stageEl.hasPointerCapture(event.pointerId))
      this.stageEl.releasePointerCapture(event.pointerId)
    this.transformHandleDrag = null
    this.transformPreviewDocument = null
    if (drag.moved && drag.previewDocument) {
      this.applyDocumentEdit(drag.previewDocument, { rebuildPanel: true })
    }
    else {
      this.renderSelectionOverlay()
    }
  }

  private cancelTransformHandleDrag(): void {
    const drag = this.transformHandleDrag
    if (!drag)
      return
    if (this.stageEl.hasPointerCapture(drag.pointerId))
      this.stageEl.releasePointerCapture(drag.pointerId)
    this.transformHandleDrag = null
    this.transformPreviewDocument = null
    this.renderSelectionOverlay()
  }

  private renderSelectionTransformForm(container: HTMLElement, selectedElements: SelectedElement[]): void {
    const bbox = getSelectionBBox(this.state.document, selectedElements.map(item => item.path))
    if (!bbox)
      return
    const form = document.createElement('div')
    form.className = 'selection-transform-form'

    const errorEl = document.createElement('span')
    errorEl.className = 'prop-error'
    errorEl.dataset.role = 'transform-error'
    errorEl.hidden = true

    const fields: Array<[string, string, number]> = [
      ['x', 'X', bbox.x],
      ['y', 'Y', bbox.y],
      ['width', '宽', bbox.width],
      ['height', '高', bbox.height],
    ]
    const grid = document.createElement('div')
    grid.className = 'transform-field-grid'
    for (const [field, labelText, value] of fields) {
      const label = document.createElement('label')
      label.className = 'transform-field'
      const text = document.createElement('span')
      text.textContent = labelText
      const input = document.createElement('input')
      input.className = 'prop-input'
      input.type = 'text'
      input.inputMode = 'decimal'
      input.dataset.transformField = field
      input.value = formatFieldNumber(value)
      input.addEventListener('change', () => this.handleSelectionFieldChange(field as 'x' | 'y' | 'width' | 'height', input, errorEl))
      label.append(text, input)
      grid.append(label)
    }
    form.append(grid)

    const actions = document.createElement('div')
    actions.className = 'transform-action-row'
    const rotateInput = document.createElement('input')
    rotateInput.className = 'prop-input'
    rotateInput.type = 'text'
    rotateInput.inputMode = 'decimal'
    rotateInput.placeholder = '角度°'
    rotateInput.setAttribute('aria-label', '旋转角度')
    rotateInput.dataset.transformActionInput = 'rotate'
    const rotateButton = document.createElement('button')
    rotateButton.type = 'button'
    rotateButton.className = 'tool-button compact'
    rotateButton.textContent = '旋转'
    rotateButton.addEventListener('click', () => this.handleSelectionRotate(rotateInput, errorEl))
    actions.append(rotateInput, rotateButton)

    const scaleInput = document.createElement('input')
    scaleInput.className = 'prop-input'
    scaleInput.type = 'text'
    scaleInput.inputMode = 'decimal'
    scaleInput.placeholder = '缩放 %'
    scaleInput.setAttribute('aria-label', '缩放百分比')
    scaleInput.dataset.transformActionInput = 'scale'
    const scaleButton = document.createElement('button')
    scaleButton.type = 'button'
    scaleButton.className = 'tool-button compact'
    scaleButton.textContent = '缩放'
    scaleButton.addEventListener('click', () => this.handleSelectionScale(scaleInput, errorEl))
    actions.append(scaleInput, scaleButton)
    form.append(actions, errorEl)
    container.append(form)
  }

  private handleSelectionFieldChange(field: 'x' | 'y' | 'width' | 'height', input: HTMLInputElement, errorEl: HTMLElement): void {
    const value = Number(input.value.trim())
    if (!Number.isFinite(value) || ((field === 'width' || field === 'height') && value <= 0)) {
      input.setAttribute('aria-invalid', 'true')
      errorEl.hidden = false
      errorEl.textContent = field === 'width' || field === 'height'
        ? '宽高必须是大于 0 的数字'
        : '请输入有效数字'
      return
    }
    const selected = this.getSelectedElements()
    if (selected.length === 0 || !this.assertSelectionUnlocked())
      return
    const next = setSelectionBBox(this.state.document, selected.map(item => item.path), {
      [field]: value,
    })
    if (!next) {
      input.setAttribute('aria-invalid', 'true')
      errorEl.hidden = false
      errorEl.textContent = '无法应用该变换'
      return
    }
    this.applyDocumentEdit(next, { rebuildPanel: true })
  }

  private handleSelectionRotate(input: HTMLInputElement, errorEl: HTMLElement): void {
    const angle = Number(input.value.trim())
    if (!Number.isFinite(angle) || angle === 0) {
      input.setAttribute('aria-invalid', 'true')
      errorEl.hidden = false
      errorEl.textContent = '请输入非零旋转角度'
      return
    }
    if (!this.assertSelectionUnlocked())
      return
    const selected = this.getSelectedElements()
    const next = transformSelection(this.state.document, selected.map(item => item.path), {
      type: 'rotate',
      angle,
    })
    if (!next)
      return
    this.applyDocumentEdit(next, { rebuildPanel: true })
  }

  private handleSelectionScale(input: HTMLInputElement, errorEl: HTMLElement): void {
    const percent = Number(input.value.trim())
    if (!Number.isFinite(percent) || percent <= 0 || percent === 100) {
      input.setAttribute('aria-invalid', 'true')
      errorEl.hidden = false
      errorEl.textContent = '请输入大于 0 且不等于 100 的百分比'
      return
    }
    if (!this.assertSelectionUnlocked())
      return
    const selected = this.getSelectedElements()
    const next = transformSelection(this.state.document, selected.map(item => item.path), {
      type: 'scale',
      factor: percent / 100,
    })
    if (!next)
      return
    this.applyDocumentEdit(next, { rebuildPanel: true })
  }

  private handleDistributeSelection(axis: 'horizontal' | 'vertical'): void {
    if (!this.assertSelectionUnlocked())
      return
    const selected = this.getSelectedElements()
    if (selected.length < 3)
      return
    const next = distributeSelection(this.state.document, selected.map(item => item.path), axis)
    if (!next) {
      this.showBanner('无法分布选中的元素：至少需要 3 个有几何的元素', 'error')
      return
    }
    this.applyDocumentEdit(next, { rebuildPanel: true })
  }

  private applyDocumentDimensions(next: SvgDocument | null, refit: boolean): void {
    if (!next) {
      this.showBanner('无效的尺寸或 viewBox', 'error')
      this.renderChrome()
      return
    }
    this.applyDocumentEdit(next, { rebuildPanel: true })
    if (refit) {
      this.resetViewToFit()
      this.applyViewTransform()
    }
  }

  private handleDocumentSizeField(field: 'width' | 'height' | 'viewBox'): void {
    if (field === 'viewBox') {
      this.applyDocumentDimensions(updateDocumentDimensions(this.state.document, { viewBox: this.docViewboxEl.value }), true)
      return
    }
    const raw = field === 'width'
      ? this.docWidthEl.value
      : this.docHeightEl.value
    const value = Number(raw)
    if (!Number.isFinite(value) || value <= 0) {
      this.showBanner('画布宽高必须是大于 0 的数字', 'error')
      this.renderChrome()
      return
    }
    this.applyDocumentDimensions(updateDocumentDimensions(this.state.document, { [field]: value }), false)
  }

  private applyDocumentSizePreset(size: number): void {
    if (!Number.isFinite(size) || size <= 0)
      return
    this.applyDocumentDimensions(updateDocumentDimensions(this.state.document, {
      width: size,
      height: size,
      viewBox: `0 0 ${size} ${size}`,
    }), true)
  }

  private handleDocumentAction(action: string): void {
    if (action === 'center-content') {
      const next = centerContentInDocument(this.state.document)
      if (!next) {
        this.showBanner('内容已居中或没有可居中的内容', 'info')
        return
      }
      this.applyDocumentEdit(next, { rebuildPanel: true })
      this.showBanner('已居中内容', 'info')
      return
    }
    if (action === 'crop-content') {
      const next = cropDocumentToContent(this.state.document)
      if (!next) {
        this.showBanner('没有可裁剪的内容', 'error')
        return
      }
      this.applyDocumentEdit(next, { rebuildPanel: true })
      this.resetViewToFit()
      this.applyViewTransform()
      this.showBanner('已裁切 viewBox 到内容', 'info')
    }
  }

  private copySelectedElements(): void {
    const selected = this.getSelectedElements()
    if (selected.length === 0)
      return
    this.clipboardElements = selected.map(item => cloneSvgElement(item.element))
    this.showBanner(`已复制 ${selected.length} 个元素`, 'info')
  }

  private pasteElements(): void {
    if (this.clipboardElements.length === 0)
      return
    let next = this.state.document
    const ids: string[] = []
    for (const element of this.clipboardElements) {
      const root = getRootElement(next)
      const index = root.children.length
      next = appendElement(next, cloneSvgElement(element))
      ids.push(elementPathId([index]))
    }
    this.selection = ids
    this.clearNodeSelection()
    this.applyDocumentEdit(next, { rebuildPanel: true })
    this.showBanner(`已粘贴 ${ids.length} 个元素`, 'info')
  }

  private renderPreviewStrip(): void {
    const strip = this.previewStripEl
    if (!strip)
      return
    strip.classList.toggle('is-dark', this.previewDarkEl.checked)
    const svg = serializeWorkspace(this.state)
    strip.innerHTML = PREVIEW_SIZES.map(size => `<div class="preview-item" data-preview-size="${size}" title="${size}px 预览"><div class="preview-svg">${svg}</div><span class="preview-label">${size}</span></div>`).join('')
  }

  private renderKeylines(): void {
    const layer = this.keylineLayerEl
    if (!layer)
      return
    layer.replaceChildren()
    if (!this.showKeylines)
      return
    const keylines = computeMaterialKeylines(this.currentViewBox)
    if (!keylines)
      return
    const markNonScaling = (element: SVGElement): SVGElement => {
      element.setAttribute('vector-effect', 'non-scaling-stroke')
      return element
    }
    const appendRect = (parent: SVGElement, rect: { x: number, y: number, width: number, height: number, cornerRadius?: number }, className: string): void => {
      const element = createSvgElement('rect')
      element.setAttribute('class', className)
      setRectGeometry(element, rect.x, rect.y, rect.width, rect.height)
      if (rect.cornerRadius && rect.cornerRadius > 0) {
        element.setAttribute('rx', String(rect.cornerRadius))
        element.setAttribute('ry', String(rect.cornerRadius))
      }
      markNonScaling(element)
      parent.append(element)
    }
    const appendCircle = (parent: SVGElement, circle: { cx: number, cy: number, r: number }, className: string): void => {
      const element = createSvgElement('circle')
      element.setAttribute('class', className)
      element.setAttribute('cx', String(circle.cx))
      element.setAttribute('cy', String(circle.cy))
      element.setAttribute('r', String(circle.r))
      markNonScaling(element)
      parent.append(element)
    }
    const appendLine = (parent: SVGElement, x1: number, y1: number, x2: number, y2: number, className: string): void => {
      const element = createSvgElement('line')
      element.setAttribute('class', className)
      element.setAttribute('x1', String(x1))
      element.setAttribute('y1', String(y1))
      element.setAttribute('x2', String(x2))
      element.setAttribute('y2', String(y2))
      markNonScaling(element)
      parent.append(element)
    }

    if (this.keylineLayers.liveArea) {
      const frameLayer = createSvgElement('g')
      frameLayer.setAttribute('class', 'keyline-frame-layer')
      appendRect(frameLayer, keylines.frame, 'keyline-frame')
      for (const diagonal of keylines.diagonals)
        appendLine(frameLayer, diagonal.x1, diagonal.y1, diagonal.x2, diagonal.y2, 'keyline-diagonal')
      layer.append(frameLayer)
    }
    if (this.keylineLayers.shapes) {
      const shapesLayer = createSvgElement('g')
      shapesLayer.setAttribute('class', 'keyline-shapes-layer')
      appendRect(shapesLayer, keylines.horizontalRect, 'keyline-shape keyline-horizontal-rect')
      appendRect(shapesLayer, keylines.verticalRect, 'keyline-shape keyline-vertical-rect')
      appendRect(shapesLayer, keylines.square, 'keyline-shape keyline-square')
      appendCircle(shapesLayer, keylines.circle, 'keyline-shape keyline-circle')
      appendCircle(shapesLayer, keylines.innerCircle, 'keyline-shape keyline-inner-circle')
      layer.append(shapesLayer)
    }
    if (this.keylineLayers.centerLines) {
      const gridLayer = createSvgElement('g')
      gridLayer.setAttribute('class', 'keyline-grid-layer')
      for (const line of keylines.grid.vertical)
        appendLine(gridLayer, line.x1, line.y1, line.x2, line.y2, 'keyline-grid-line')
      for (const line of keylines.grid.horizontal)
        appendLine(gridLayer, line.x1, line.y1, line.x2, line.y2, 'keyline-grid-line')
      layer.append(gridLayer)
    }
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

  private draftConstrainedPoint(world: Point, previous: Point | undefined, constrain: boolean, free = false): Point {
    const point = this.snapWorldPoint(world, free)
    if (!constrain || !previous)
      return point
    const dx = point.x - previous.x
    const dy = point.y - previous.y
    const length = Math.hypot(dx, dy)
    if (length === 0)
      return roundPointToPrecision(previous)
    const step = Math.PI / 4
    const angle = Math.round(Math.atan2(dy, dx) / step) * step
    return {
      x: roundCoordinate(previous.x + Math.cos(angle) * length),
      y: roundCoordinate(previous.y + Math.sin(angle) * length),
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
    const point = this.draftConstrainedPoint(world, previous, event.shiftKey, event.altKey)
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
    const point = this.snapWorldPoint(this.clientToWorld(event.clientX, event.clientY), event.altKey)
    const dx = point.x - anchor.x
    const dy = point.y - anchor.y
    if (Math.hypot(dx, dy) < 0.25) {
      anchor.out = null
      anchor.in = null
    }
    else {
      anchor.out = {
        x: roundCoordinate(anchor.x + dx),
        y: roundCoordinate(anchor.y + dy),
      }
      anchor.in = {
        x: roundCoordinate(anchor.x - dx),
        y: roundCoordinate(anchor.y - dy),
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
    const point = roundPointToPrecision(this.clientToWorld(event.clientX, event.clientY))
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
    const point = roundPointToPrecision(this.clientToWorld(event.clientX, event.clientY))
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
    if (!this.isNodeMode())
      return
    const context = this.activePathContext()
    if (!context)
      return
    const commands = this.nodeDrag?.previewCommands ?? context.commands
    const highlightGroup = createSvgElement('g')
    highlightGroup.setAttribute('transform', viewBoxTransform(this.view, this.currentViewBox))
    const highlightPath = createSvgElement('path')
    highlightPath.setAttribute('class', 'node-active-path')
    highlightPath.setAttribute('d', serializePathData(commands))
    highlightGroup.append(highlightPath)
    overlay.append(highlightGroup)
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
    rect.setAttribute('class', marquee.target === 'elements'
      ? 'selection-marquee'
      : 'node-marquee')
    rect.setAttribute('x', String(Math.min(start.x, end.x)))
    rect.setAttribute('y', String(Math.min(start.y, end.y)))
    rect.setAttribute('width', String(Math.abs(end.x - start.x)))
    rect.setAttribute('height', String(Math.abs(end.y - start.y)))
    overlay.append(rect)
  }

  private startNodeDrag(event: PointerEvent, handleEl: SVGElement): void {
    if (!this.isNodeMode())
      return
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
      const anchor = getPathAnchorNodes(drag.startCommands).find(item => item.commandIndex === drag.commandIndex)
      const origin = anchor ?? { x: rawX, y: rawY }
      const rawDeltaX = rawX - origin.x
      const rawDeltaY = rawY - origin.y
      let deltaX = roundCoordinate(rawDeltaX)
      let deltaY = roundCoordinate(rawDeltaY)
      let x = origin.x + deltaX
      let y = origin.y + deltaY
      let snappedX: ReturnType<typeof snapPointToTargets>['snappedX'] = null
      let snappedY: ReturnType<typeof snapPointToTargets>['snappedY'] = null
      if (!event.altKey) {
        deltaX = quantizeDeltaToStep(rawDeltaX, this.moveStep)
        deltaY = quantizeDeltaToStep(rawDeltaY, this.moveStep)
        x = origin.x + deltaX
        y = origin.y + deltaY
        const targets = buildPathSnapTargets(drag.startCommands, { excludeCommandIndices: drag.selectedIndices })
        const threshold = Math.min(1, 6 / Math.max(this.view.zoom, 0.01))
        const snapped = snapPointToTargets({ x, y }, targets, threshold)
        x = roundCoordinate(snapped.x)
        y = roundCoordinate(snapped.y)
        snappedX = snapped.snappedX
        snappedY = snapped.snappedY
      }
      drag.snapGuides = {
        x: snappedX && snappedX.kind !== 'grid'
          ? x
          : null,
        y: snappedY && snappedY.kind !== 'grid'
          ? y
          : null,
      }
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
      drag.previewCommands = moveControlHandle(drag.startCommands, drag.commandIndex, side, roundCoordinate(rawX), roundCoordinate(rawY), {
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
    const context = this.isNodeMode()
      ? this.activePathContext()
      : null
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
    this.freehandToleranceEl.value = String(value)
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

  private handleSelectAllElements(): void {
    const ids: string[] = []
    this.rootElement.children.forEach((child, index) => {
      if (child.type !== 'element')
        return
      const id = elementPathId([index])
      if (this.isElementHidden(id) || this.isElementLocked(id))
        return
      ids.push(id)
    })
    this.selection = ids
    this.clearNodeSelection()
    this.lastPointerDown = null
    this.updateSelectionUi()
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
    this.renderKeylines()
    this.renderNodeOverlay()
    this.renderTransformOverlay(this.transformPreviewDocument ?? this.state.document)
  }

  private suppressClickOnce(): void {
    this.suppressNextClick = true
    window.setTimeout(() => {
      this.suppressNextClick = false
    }, 0)
  }

  private showBanner(message: string, kind: BannerKind): void {
    const toast = document.createElement('div')
    toast.className = `toast toast-${kind}`
    toast.dataset.kind = kind
    toast.dataset.role = 'toast'
    toast.setAttribute('role', kind === 'error'
      ? 'alert'
      : 'status')
    toast.textContent = message
    this.toastRegionEl.append(toast)
    while (this.toastRegionEl.children.length > 3)
      this.toastRegionEl.firstElementChild?.remove()
    window.setTimeout(() => {
      if (toast.isConnected)
        toast.remove()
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

function readEditorStorage(): EditorPrefsStorageLike | null {
  try {
    return window.localStorage
  }
  catch {
    return null
  }
}

function parseInspectorTab(value: string | undefined): InspectorTab {
  return value === 'document' || value === 'export'
    ? value
    : 'properties'
}

function creationToolForShortcut(key: string): DrawTool | null {
  switch (key.toLowerCase()) {
    case 'r':
      return 'rect'
    case 'e':
      return 'ellipse'
    case 'l':
      return 'line'
    case 'p':
      return 'pen'
    case 'y':
      return 'polyline'
    case 'b':
      return 'freehand'
    default:
      return null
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

function formatFieldNumber(value: number): string {
  const rounded = Math.round(value * 1e4) / 1e4
  return String(Object.is(rounded, -0)
    ? 0
    : rounded)
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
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
