import type { IconifyJSON } from '@iconsome/iconify/schema'
import type { NamespaceLexicon } from '@iconsome/lexicon'
import type { SiteThemePreference, ThemeStorageLike } from '@iconsome/ui'
import type { BooleanOperation, CompositionDocument, CompositionReferenceReport, IconLayer, Layer, LayerTransform, ReferenceSnapshot } from '@iconsome/weave'
import type { AlignMode, ArrangeBox, DistributeAxis, LayerOffset } from './arrange.ts'
import type { FileHandleLike } from './browser-files.ts'
import type { IconEntry } from './catalog.ts'
import type { DerivedRegistry } from './derived-store.ts'
import type { ExportSizePreset } from './file.ts'
import type { SnapGuide } from './guides.ts'
import type { ComposeKeylineLayer, ComposeViewPrefs } from './view-prefs.ts'
import type { ComposeCanvasTransform } from './view.ts'
import { ExpressionError } from '@iconsome/expression'
import { applyMatrix, computeMaterialKeylines } from '@iconsome/svg'
import {
  applySiteThemeToDocument,
  loadSiteThemePreference,
  mountWorkbenchNav,
  nextSiteThemePreference,
  resolveSiteTheme,
  saveSiteThemePreference,
  siteThemeLabel,
} from '@iconsome/ui'
import {
  createReferenceSnapshots,
  DEFAULT_ICON_HEIGHT,
  DEFAULT_ICON_WIDTH,
  findLayer,
  inspectCompositionReferences,
  layerWorldMatrix,
  removeLayer,
  reResolveCompositionReferences,
  serializeComposition,
  synthesizeComposition,
  updateLayer,
} from '@iconsome/weave'
import { alignBoxes, distributeBoxes } from './arrange.ts'
import {
  COMPOSE_FILE_TYPE,
  copyBlobToClipboard,
  copyTextToClipboard,
  DERIVED_MANIFEST_FILE_TYPE,
  downloadBlob,
  openTextFile,
  saveTextFile,
  SVG_FILE_TYPE,
} from './browser-files.ts'
import { NamespaceCatalog } from './catalog.ts'
import {
  buildLocalDerivedArtifact,
  loadLocalDerivedRegistry,
  LOCAL_DERIVED_MANIFEST_FILE_NAME,
  LOCAL_DERIVED_NAMESPACE_FILE_NAME,
  mergeLocalDerivedNamespaces,
  mergeLocalDerivedRegistries,
  parseLocalDerivedManifest,
  saveLocalDerivedRegistry,
  serializeLocalDerivedManifest,
  serializeLocalDerivedNamespace,
} from './derived-store.ts'
import { composeDocumentToExpression, expressionToComposeDocument } from './expression.ts'
import {
  createComposeFile,
  EXPORT_SIZE_PRESETS,
  exportCompositionSvg,
  normalizeCompositionName,
  parseComposeFile,
  serializeComposeFile,
  suggestComposeFileName,
  suggestPngFileName,
  suggestSvgFileName,
} from './file.ts'
import { computeGuideSnap } from './guides.ts'
import {
  computeRotationDelta,
  computeScaleFactor,
  createTransformHandleBase,
  rotateHandleTransform,
  scaleHandleTransform,
} from './handles.ts'
import { parseComposeLaunch } from './launch.ts'
import { exportCompositionPng } from './png-export.ts'
import { renderComposeShortcutsHtml } from './shortcuts.ts'
import { ComposeState } from './state.ts'
import {
  loadComposeViewPrefs,
  saveComposeViewPrefs,
} from './view-prefs.ts'
import {
  clampComposeView,
  COMPOSE_CANVAS_GRID_SIZE,
  COMPOSE_CANVAS_MAJOR_GRID_FACTOR,
  COMPOSE_GRID_SIZE,
  computeComposeCanvasTransform,
  createComposeView,
  formatZoomPercent,
  MAX_COMPOSE_ZOOM,
  MIN_COMPOSE_ZOOM,
  panComposeViewBy,
  snapPointToGrid,
  snapToGrid,
  visibleRect,
  zoomComposeViewAt,
} from './view.ts'

export interface ComposeAppOptions {
  namespaces: IconifyJSON[]
  lexicons?: readonly NamespaceLexicon[]
  document?: CompositionDocument
  width?: number
  height?: number
}

export interface ComposeAppHandle {
  state: ComposeState
}

interface DragPreview {
  updates: Array<{ layerId: string, x: number, y: number }>
}

interface TransformHandleDrag {
  pointerId: number
  mode: 'scale' | 'rotate'
  layerId: string
  baseTransform: LayerTransform
  startPoint: { x: number, y: number }
  center: { x: number, y: number }
  previewTransform: LayerTransform | null
  moved: boolean
}

interface CanvasBox {
  x: number
  y: number
  width: number
  height: number
}

type BannerKind = 'info' | 'error'

const SVG_NS = 'http://www.w3.org/2000/svg'
const REFERENCE_MIME = 'text/iconsome-reference'
const VIEW_ZOOM_STEP = 1.25

const SHELL_HTML = `
<div class="compose-app">
  <header class="toolbar">
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">◈</span>
      <span class="brand-name">iconsome <strong>compose</strong></span>
    </div>
    <span class="app-switcher-slot" data-role="app-switcher"></span>
    <div class="toolbar-actions" role="toolbar" aria-label="工具栏">
      <button type="button" class="tool-button" data-action="undo" title="撤销（Ctrl/Cmd+Z）" disabled>撤销</button>
      <button type="button" class="tool-button" data-action="redo" title="重做（Ctrl/Cmd+Shift+Z）" disabled>重做</button>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <button type="button" class="tool-button" data-action="open" title="打开组合文件（Ctrl/Cmd+O）">打开</button>
      <button type="button" class="tool-button primary" data-action="save" title="保存组合文件（Ctrl/Cmd+S）">保存</button>
      <div class="export-toolbar-group" role="group" aria-label="导出与复制">
        <label class="dimension-field export-size-field">
          <span>导出尺寸</span>
          <select data-role="export-size" aria-label="导出尺寸预设">
            <option value="original">原始</option>
            <option value="16">16</option>
            <option value="24">24</option>
            <option value="32">32</option>
            <option value="48">48</option>
            <option value="64">64</option>
          </select>
        </label>
        <button type="button" class="tool-button" data-action="export-svg" title="导出最终 SVG 文件">导出 SVG</button>
        <button type="button" class="tool-button" data-action="copy-svg" title="复制 SVG 源码">复制源码</button>
        <button type="button" class="tool-button" data-action="export-png" title="按导出尺寸导出 PNG 图片">导出 PNG</button>
        <button type="button" class="tool-button" data-action="copy-png" title="按导出尺寸复制 PNG 到剪贴板">复制 PNG</button>
      </div>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <label class="dimension-field">
        <span>画布</span>
        <input type="number" data-role="canvas-width" min="1" step="1" aria-label="画布宽度" />
        <span aria-hidden="true">×</span>
        <input type="number" data-role="canvas-height" min="1" step="1" aria-label="画布高度" />
      </label>
    </div>
    <div class="doc-indicator">
      <input class="doc-name-input" type="text" data-role="composition-name" aria-label="组合名称" maxlength="80" />
      <span class="doc-state" data-role="doc-state"></span>
      <span class="doc-state" data-role="layer-count"></span>
    </div>
    <button type="button" class="mini-button shortcut-help-button" data-action="open-shortcuts" title="快捷键速查（?）" aria-haspopup="dialog">快捷键 ?</button>
    <button type="button" class="mini-button theme-toggle" data-role="theme-toggle" aria-label="切换主题">主题：跟随系统</button>
  </header>
  <div class="banner" data-role="banner" role="status" hidden></div>
  <div class="reference-bar" data-role="reference-bar" role="status" hidden></div>
  <main class="workspace">
    <aside class="panel browser-panel" aria-label="命名空间浏览器">
      <div class="panel-header">
        <div class="panel-heading"><h1 class="panel-title">命名空间</h1></div>
      </div>
      <div class="browser-controls">
        <label class="field-label">
          <span>命名空间</span>
          <select data-role="namespace-select" aria-label="选择命名空间"></select>
        </label>
        <label class="field-label">
          <span>搜索图标</span>
          <input type="search" data-role="icon-search" placeholder="按名称或语义搜索…" autocomplete="off" aria-label="搜索图标" />
        </label>
        <div class="browser-meta" data-role="browser-meta"></div>
      </div>
      <div class="icon-grid" data-role="icon-grid" aria-label="图标列表"></div>
    </aside>
    <section class="canvas-panel" aria-label="画布">
      <div class="panel-header">
        <div class="panel-heading">
          <h1 class="panel-title">画布</h1>
          <span class="panel-hint" data-role="canvas-hint">点击图标或拖入画布放置；Cmd/Ctrl+滚轮缩放，拖空白处平移</span>
        </div>
        <div class="canvas-view-controls" role="group" aria-label="画布视图">
          <button type="button" class="mini-button" data-view-action="zoom-out" title="缩小（Ctrl/Cmd+-）" aria-label="缩小">−</button>
          <span class="zoom-level" data-role="zoom-level" aria-live="polite">100%</span>
          <button type="button" class="mini-button" data-view-action="zoom-in" title="放大（Ctrl/Cmd++）" aria-label="放大">+</button>
          <button type="button" class="mini-button" data-view-action="fit" title="适应画布（Ctrl/Cmd+0）">适应</button>
          <button type="button" class="mini-button is-active" data-view-action="toggle-grid" title="显示/隐藏网格" aria-pressed="true">网格</button>
          <span class="keyline-menu-wrap">
            <button type="button" class="mini-button is-active" data-view-action="toggle-keylines" title="显示/隐藏 Material Design 3 keylines 辅助线" aria-pressed="true">辅助线</button>
            <button type="button" class="mini-button keyline-menu-trigger" data-action="toggle-keyline-menu" title="辅助线子层设置" aria-label="辅助线子层设置" aria-haspopup="true" aria-expanded="false" aria-controls="compose-keyline-menu">▾</button>
            <div class="menu keyline-menu" id="compose-keyline-menu" data-role="keyline-menu" role="group" aria-label="辅助线子层" hidden>
              <label class="menu-check"><input type="checkbox" data-keyline-layer="liveArea" checked /><span>外框与对角辅助线</span></label>
              <label class="menu-check"><input type="checkbox" data-keyline-layer="shapes" checked /><span>Keyline 形状</span></label>
              <label class="menu-check"><input type="checkbox" data-keyline-layer="centerLines" checked /><span>8 / 12 / 16 网格线</span></label>
              <span class="menu-hint">Material Design 3 keylines · 仅视觉参考</span>
            </div>
          </span>
          <button type="button" class="mini-button snap-toggle" data-view-action="toggle-snap" title="网格吸附（4 单位）" aria-pressed="true">吸附 4</button>
          <button type="button" class="mini-button inspector-toggle" data-action="toggle-inspector" aria-pressed="true" title="显示/隐藏图层面板">图层</button>
        </div>
      </div>
      <section class="expression-panel" data-role="expression-panel" aria-label="造字表达式">
        <div class="expression-header">
          <label class="expression-label" for="expression-input">表达式</label>
          <span class="expression-hint" data-role="expression-hint">画布 ↔ 规范表达式双向同步</span>
          <div class="expression-actions" role="group" aria-label="表达式操作">
            <button type="button" class="mini-button primary" data-expression-action="apply" title="应用表达式到画布（Ctrl/Cmd+Enter）">应用</button>
            <button type="button" class="mini-button" data-expression-action="copy" title="复制当前规范表达式">复制表达式</button>
            <button type="button" class="mini-button" data-expression-action="share" title="复制带 expr 参数的分享链接">分享链接</button>
            <button type="button" class="mini-button" data-expression-action="derived" title="保存为派生字到本地 local 命名空间">保存为派生字</button>
          </div>
        </div>
        <textarea id="expression-input" class="expression-input" data-role="expression-input" rows="2" spellcheck="false" aria-label="造字表达式" placeholder="例如：overlay(carbon:checkmark, carbon:favorite)"></textarea>
        <div class="expression-examples" aria-label="表达式示例">
          <span>示例</span>
          <button type="button" class="mini-button" data-expression-example="overlay(carbon:checkmark, carbon:favorite)">overlay 叠加</button>
          <button type="button" class="mini-button" data-expression-example="row(carbon:checkmark, carbon:favorite, gap=2)">row 横排</button>
          <button type="button" class="mini-button" data-expression-example="column(carbon:checkmark, carbon:favorite, gap=2)">column 竖排</button>
        </div>
        <div class="expression-derived-row">
          <label class="derived-name-field">
            <span>派生字名称</span>
            <input type="text" data-role="derived-name" placeholder="heart-check" maxlength="64" autocomplete="off" aria-label="派生字名称" />
          </label>
          <span class="expression-hint">保存到 local 命名空间，可在 Compose 与站点继续使用</span>
          <span class="derived-io-actions" role="group" aria-label="派生字资产">
            <button type="button" class="mini-button" data-derived-action="export-manifest" title="导出 local 派生字清单（iconsome-derived v1）">导出清单</button>
            <button type="button" class="mini-button" data-derived-action="export-namespace" title="导出 local 命名空间（Iconify JSON）">导出命名空间</button>
            <button type="button" class="mini-button" data-derived-action="import" title="从 local 派生字清单 JSON 导入并合并">导入派生字</button>
          </span>
        </div>
        <div class="expression-error" data-role="expression-error" role="alert" hidden></div>
      </section>
      <div class="canvas-stage" data-role="canvas-stage" tabindex="0" aria-label="组合画布">
        <svg class="viewport-svg" data-role="viewport" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="组合画布"></svg>
      </div>
    </section>
    <aside class="panel inspector-panel" aria-label="图层与属性">
      <div class="panel-header">
        <div class="panel-heading"><h1 class="panel-title">图层</h1></div>
        <div class="layer-actions" data-role="layer-actions" role="group" aria-label="图层排序">
          <button type="button" class="mini-button" data-layer-action="up" title="上移一层">↑</button>
          <button type="button" class="mini-button" data-layer-action="down" title="下移一层">↓</button>
          <button type="button" class="mini-button" data-layer-action="top" title="置于顶层">⤒</button>
          <button type="button" class="mini-button" data-layer-action="bottom" title="置于底层">⤓</button>
        </div>
      </div>
      <div class="layer-list" data-role="layer-list"></div>
      <div class="inspector-section">
        <h2 class="section-title">变换</h2>
        <div class="inspector-empty" data-role="inspector-empty">选择一个图层以编辑变换</div>
        <div class="layer-properties" data-role="layer-properties" hidden>
          <label class="layer-prop-row"><span>名称</span><input type="text" maxlength="80" data-layer-field="name" aria-label="图层名称" /></label>
          <label class="layer-prop-row"><span>不透明度</span><input type="number" min="0" max="1" step="0.05" data-layer-field="opacity" aria-label="图层不透明度" /></label>
          <div class="layer-prop-toggles">
            <label><input type="checkbox" data-layer-field="visible" /> 显示</label>
            <label><input type="checkbox" data-layer-field="locked" /> 锁定</label>
          </div>
        </div>
        <div class="transform-grid" data-role="transform-controls" hidden>
          <label><span>X</span><input type="number" step="1" data-field="x" /></label>
          <label><span>Y</span><input type="number" step="1" data-field="y" /></label>
          <label><span>缩放 X</span><input type="number" step="0.1" data-field="scaleX" /></label>
          <label><span>缩放 Y</span><input type="number" step="0.1" data-field="scaleY" /></label>
          <label><span>旋转 °</span><input type="number" step="15" data-field="rotation" /></label>
        </div>
        <div class="transform-actions" data-role="transform-actions" hidden>
          <button type="button" class="mini-button" data-action="rotate-left" title="逆时针旋转 90°">↺ 90°</button>
          <button type="button" class="mini-button" data-action="rotate-right" title="顺时针旋转 90°">↻ 90°</button>
          <button type="button" class="mini-button" data-action="flip-h" title="水平翻转">水平翻转</button>
          <button type="button" class="mini-button" data-action="flip-v" title="垂直翻转">垂直翻转</button>
          <button type="button" class="mini-button" data-action="duplicate" title="复制图层（Ctrl/Cmd+D）">复制</button>
          <button type="button" class="mini-button" data-action="outline-selected" title="将描边轮廓化为填充路径">轮廓化</button>
          <button type="button" class="mini-button" data-action="ungroup" title="取消分组（Ctrl/Cmd+Shift+G）" hidden>取消分组</button>
          <button type="button" class="mini-button danger" data-action="delete-selected" title="删除图层（Delete）">删除</button>
        </div>
        <div class="multi-actions" data-role="multi-actions" hidden>
          <div class="action-group" role="group" aria-label="对齐">
            <span class="action-label">对齐</span>
            <button type="button" class="mini-button" data-align="left" title="左对齐">左</button>
            <button type="button" class="mini-button" data-align="center-x" title="水平居中">中</button>
            <button type="button" class="mini-button" data-align="right" title="右对齐">右</button>
            <button type="button" class="mini-button" data-align="top" title="顶对齐">上</button>
            <button type="button" class="mini-button" data-align="middle" title="垂直居中">中</button>
            <button type="button" class="mini-button" data-align="bottom" title="底对齐">下</button>
          </div>
          <div class="action-group" role="group" aria-label="分布与组合">
            <span class="action-label">分布</span>
            <button type="button" class="mini-button" data-distribute="horizontal" title="水平等距分布（需 3+ 图层）">水平</button>
            <button type="button" class="mini-button" data-distribute="vertical" title="垂直等距分布（需 3+ 图层）">垂直</button>
            <button type="button" class="mini-button" data-action="group" title="分组（Ctrl/Cmd+G）">分组</button>
          </div>
          <div class="action-group" role="group" aria-label="布尔运算">
            <span class="action-label">布尔</span>
            <button type="button" class="mini-button" data-action="boolean-union" title="并集">并集</button>
            <button type="button" class="mini-button" data-action="boolean-subtract" title="减去（底层减上层）">减去</button>
            <button type="button" class="mini-button" data-action="boolean-intersect" title="交集">交集</button>
          </div>
        </div>
        <div class="selected-meta" data-role="selected-meta"></div>
      </div>
    </aside>
  </main>
  <dialog class="ui-dialog confirm-dialog" data-role="confirm-dialog" aria-labelledby="compose-confirm-title">
    <h2 id="compose-confirm-title" class="ui-dialog__title" data-role="confirm-title"></h2>
    <p class="confirm-message" data-role="confirm-message"></p>
    <div class="ui-dialog__actions">
      <button type="button" class="mini-button" data-action="confirm-cancel">取消</button>
      <button type="button" class="mini-button danger" data-role="confirm-ok" data-action="confirm-ok">确认</button>
    </div>
  </dialog>
  ${renderComposeShortcutsHtml()}
  <div class="compose-tooltip" data-role="compose-tooltip" role="tooltip" aria-hidden="true" hidden></div>
</div>
`

export function mountComposeApp(root: HTMLElement, options: ComposeAppOptions): ComposeAppHandle {
  root.innerHTML = SHELL_HTML

  const banner = queryElement<HTMLElement>(root, '[data-role="banner"]')
  const referenceBar = queryElement<HTMLElement>(root, '[data-role="reference-bar"]')
  const namespaceSelect = queryElement<HTMLSelectElement>(root, '[data-role="namespace-select"]')
  const searchInput = queryElement<HTMLInputElement>(root, '[data-role="icon-search"]')
  const browserMeta = queryElement<HTMLElement>(root, '[data-role="browser-meta"]')
  const iconGrid = queryElement<HTMLElement>(root, '[data-role="icon-grid"]')
  const workspace = queryElement<HTMLElement>(root, 'main.workspace')
  const inspectorToggleButton = queryElement<HTMLButtonElement>(root, '[data-action="toggle-inspector"]')
  const canvasStage = queryElement<HTMLElement>(root, '[data-role="canvas-stage"]')
  const viewportSvg = queryElement<SVGSVGElement>(root, '[data-role="viewport"]')
  const expressionInput = queryElement<HTMLTextAreaElement>(root, '[data-role="expression-input"]')
  const expressionError = queryElement<HTMLElement>(root, '[data-role="expression-error"]')
  const derivedNameInput = queryElement<HTMLInputElement>(root, '[data-role="derived-name"]')
  const derivedIoActions = queryElement<HTMLElement>(root, '.derived-io-actions')
  const expressionActions = queryElement<HTMLElement>(root, '.expression-actions')
  const viewControls = queryElement<HTMLElement>(root, '.canvas-view-controls')
  const zoomLevel = queryElement<HTMLElement>(root, '[data-role="zoom-level"]')
  const zoomInButton = queryElement<HTMLButtonElement>(root, '[data-view-action="zoom-in"]')
  const zoomOutButton = queryElement<HTMLButtonElement>(root, '[data-view-action="zoom-out"]')
  const snapToggle = queryElement<HTMLButtonElement>(root, '[data-view-action="toggle-snap"]')
  const gridToggleButton = queryElement<HTMLButtonElement>(root, '[data-view-action="toggle-grid"]')
  const keylinesToggleButton = queryElement<HTMLButtonElement>(root, '[data-view-action="toggle-keylines"]')
  const keylineMenu = queryElement<HTMLElement>(root, '[data-role="keyline-menu"]')
  const keylineMenuTrigger = queryElement<HTMLButtonElement>(root, '[data-action="toggle-keyline-menu"]')
  const composeTooltip = queryElement<HTMLElement>(root, '[data-role="compose-tooltip"]')
  const layerList = queryElement<HTMLElement>(root, '[data-role="layer-list"]')
  const layerCount = queryElement<HTMLElement>(root, '[data-role="layer-count"]')
  const canvasWidthInput = queryElement<HTMLInputElement>(root, '[data-role="canvas-width"]')
  const canvasHeightInput = queryElement<HTMLInputElement>(root, '[data-role="canvas-height"]')
  const undoButton = queryElement<HTMLButtonElement>(root, '[data-action="undo"]')
  const redoButton = queryElement<HTMLButtonElement>(root, '[data-action="redo"]')
  const openButton = queryElement<HTMLButtonElement>(root, '[data-action="open"]')
  const saveButton = queryElement<HTMLButtonElement>(root, '[data-action="save"]')
  const exportSizeSelect = queryElement<HTMLSelectElement>(root, '[data-role="export-size"]')
  const exportButton = queryElement<HTMLButtonElement>(root, '[data-action="export-svg"]')
  const copyButton = queryElement<HTMLButtonElement>(root, '[data-action="copy-svg"]')
  const exportPngButton = queryElement<HTMLButtonElement>(root, '[data-action="export-png"]')
  const copyPngButton = queryElement<HTMLButtonElement>(root, '[data-action="copy-png"]')
  const nameInput = queryElement<HTMLInputElement>(root, '[data-role="composition-name"]')
  const docState = queryElement<HTMLElement>(root, '[data-role="doc-state"]')
  const inspectorEmpty = queryElement<HTMLElement>(root, '[data-role="inspector-empty"]')
  const transformControls = queryElement<HTMLElement>(root, '[data-role="transform-controls"]')
  const transformActions = queryElement<HTMLElement>(root, '[data-role="transform-actions"]')
  const multiActions = queryElement<HTMLElement>(root, '[data-role="multi-actions"]')
  const layerActions = queryElement<HTMLElement>(root, '[data-role="layer-actions"]')
  const ungroupButton = queryElement<HTMLButtonElement>(root, '[data-action="ungroup"]')
  const selectedMeta = queryElement<HTMLElement>(root, '[data-role="selected-meta"]')
  const layerProperties = queryElement<HTMLElement>(root, '[data-role="layer-properties"]')
  const layerNameInput = queryElement<HTMLInputElement>(root, '[data-layer-field="name"]')
  const layerOpacityInput = queryElement<HTMLInputElement>(root, '[data-layer-field="opacity"]')
  const layerVisibleInput = queryElement<HTMLInputElement>(root, '[data-layer-field="visible"]')
  const layerLockedInput = queryElement<HTMLInputElement>(root, '[data-layer-field="locked"]')
  const themeToggle = queryElement<HTMLButtonElement>(root, '[data-role="theme-toggle"]')
  const confirmDialog = queryElement<HTMLDialogElement>(root, '[data-role="confirm-dialog"]')
  const confirmTitle = queryElement<HTMLElement>(root, '[data-role="confirm-title"]')
  const confirmMessage = queryElement<HTMLElement>(root, '[data-role="confirm-message"]')
  const confirmOkButton = queryElement<HTMLButtonElement>(root, '[data-role="confirm-ok"]')
  const shortcutDialog = queryElement<HTMLDialogElement>(root, '[data-role="shortcut-dialog"]')
  const expressionExamples = queryElement<HTMLElement>(root, '.expression-examples')
  const prefersDarkQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null
  let themePreference: SiteThemePreference = loadSiteThemePreference(readThemeStorage())
  mountWorkbenchNav(queryElement<HTMLElement>(root, '[data-role="app-switcher"]'), 'compose', document)
  let confirmCallback: (() => void) | null = null
  let tooltipTarget: HTMLElement | null = null
  let canvasPrefs: ComposeViewPrefs = loadComposeViewPrefs(readThemeStorage())

  function openConfirm(options: { title: string, message: string, confirmLabel: string, onConfirm: () => void }): void {
    confirmTitle.textContent = options.title
    confirmMessage.textContent = options.message
    confirmOkButton.textContent = options.confirmLabel
    confirmCallback = options.onConfirm
    if (typeof confirmDialog.showModal === 'function') {
      if (!confirmDialog.open)
        confirmDialog.showModal()
      confirmDialog.querySelector<HTMLElement>('[data-action="confirm-cancel"]')?.focus()
    }
    else {
      confirmDialog.setAttribute('open', '')
    }
  }

  function closeConfirm(confirmed: boolean): void {
    const callback = confirmCallback
    confirmCallback = null
    if (typeof confirmDialog.close === 'function') {
      if (confirmDialog.open)
        confirmDialog.close()
    }
    else if (confirmDialog.hasAttribute('open')) {
      confirmDialog.removeAttribute('open')
    }
    if (confirmed && callback)
      callback()
  }

  function openShortcuts(): void {
    if (typeof shortcutDialog.showModal === 'function') {
      if (!shortcutDialog.open)
        shortcutDialog.showModal()
      shortcutDialog.querySelector<HTMLElement>('[data-action="close-shortcuts"]')?.focus()
    }
    else {
      shortcutDialog.setAttribute('open', '')
    }
  }

  function closeShortcuts(): void {
    if (typeof shortcutDialog.close === 'function') {
      if (shortcutDialog.open)
        shortcutDialog.close()
    }
    else if (shortcutDialog.hasAttribute('open')) {
      shortcutDialog.removeAttribute('open')
    }
    root.querySelector<HTMLElement>('[data-action="open-shortcuts"]')?.focus()
  }

  function readThemeStorage(): ThemeStorageLike | null {
    try {
      return window.localStorage
    }
    catch {
      return null
    }
  }

  function setKeylineMenuOpen(open: boolean): void {
    keylineMenu.hidden = !open
    keylineMenuTrigger.setAttribute('aria-expanded', String(open))
    if (open)
      keylineMenu.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus()
  }

  function tooltipAnchorFromEvent(event: Event): HTMLElement | null {
    const target = event.target instanceof Element
      ? event.target
      : null
    return target?.closest<HTMLElement>('[data-tooltip]') ?? null
  }

  function showComposeTooltip(anchor: HTMLElement): void {
    const text = anchor.dataset.tooltip?.trim() ?? ''
    if (!text) {
      hideComposeTooltip()
      return
    }
    tooltipTarget = anchor
    composeTooltip.textContent = text
    composeTooltip.hidden = false
    composeTooltip.setAttribute('aria-hidden', 'false')
    const rect = anchor.getBoundingClientRect()
    const tipRect = composeTooltip.getBoundingClientRect()
    const margin = 8
    const left = Math.min(
      Math.max(margin, rect.left + rect.width / 2 - tipRect.width / 2),
      Math.max(margin, window.innerWidth - tipRect.width - margin),
    )
    let top = rect.top - tipRect.height - 8
    if (top < margin)
      top = Math.min(rect.bottom + 8, window.innerHeight - tipRect.height - margin)
    composeTooltip.style.left = `${Math.round(left)}px`
    composeTooltip.style.top = `${Math.max(margin, Math.round(top))}px`
  }

  function hideComposeTooltip(): void {
    if (tooltipTarget === null && composeTooltip.hidden)
      return
    tooltipTarget = null
    composeTooltip.hidden = true
    composeTooltip.setAttribute('aria-hidden', 'true')
    composeTooltip.textContent = ''
  }

  function handleTooltipPointerOver(event: PointerEvent): void {
    if (event.pointerType === 'touch')
      return
    const anchor = tooltipAnchorFromEvent(event)
    if (!anchor || tooltipTarget === anchor)
      return
    showComposeTooltip(anchor)
  }

  function handleTooltipPointerOut(event: PointerEvent): void {
    const anchor = tooltipAnchorFromEvent(event)
    if (!anchor || tooltipTarget !== anchor)
      return
    const related = event.relatedTarget
    if (related instanceof Node && anchor.contains(related))
      return
    hideComposeTooltip()
  }

  function handleTooltipFocusIn(event: FocusEvent): void {
    const anchor = tooltipAnchorFromEvent(event)
    if (anchor)
      showComposeTooltip(anchor)
  }

  function handleTooltipFocusOut(event: FocusEvent): void {
    const anchor = tooltipAnchorFromEvent(event)
    if (anchor && tooltipTarget === anchor)
      hideComposeTooltip()
  }

  function applyTheme(): void {
    const resolved = resolveSiteTheme(themePreference, prefersDarkQuery?.matches ?? false)
    applySiteThemeToDocument(document.documentElement, resolved)
    const label = siteThemeLabel(themePreference)
    themeToggle.textContent = label
    themeToggle.setAttribute('aria-label', `${label}，点击切换主题`)
    themeToggle.setAttribute('aria-pressed', String(themePreference !== 'system'))
    themeToggle.title = '切换主题（跟随系统 / 浅色 / 深色）'
  }

  themeToggle.addEventListener('click', () => {
    themePreference = nextSiteThemePreference(themePreference)
    saveSiteThemePreference(themePreference, readThemeStorage())
    applyTheme()
  })
  prefersDarkQuery?.addEventListener('change', () => {
    if (themePreference === 'system')
      applyTheme()
  })
  confirmDialog.addEventListener('click', (event) => {
    const target = event.target instanceof Element
      ? event.target
      : null
    const action = target?.closest('[data-action]')?.getAttribute('data-action')
    if (action === 'confirm-cancel' || event.target === confirmDialog)
      closeConfirm(false)
    else if (action === 'confirm-ok')
      closeConfirm(true)
  })
  confirmDialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    closeConfirm(false)
  })
  shortcutDialog.addEventListener('click', (event) => {
    const target = event.target instanceof Element
      ? event.target
      : null
    const action = target?.closest('[data-action]')?.getAttribute('data-action')
    if (action === 'close-shortcuts' || event.target === shortcutDialog)
      closeShortcuts()
  })
  shortcutDialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    closeShortcuts()
  })
  root.querySelector<HTMLElement>('[data-action="open-shortcuts"]')?.addEventListener('click', () => openShortcuts())
  keylineMenuTrigger.addEventListener('click', (event) => {
    event.stopPropagation()
    setKeylineMenuOpen(keylineMenu.hidden === true)
  })
  keylineMenu.addEventListener('click', (event) => {
    event.stopPropagation()
  })
  keylineMenu.addEventListener('change', (event) => {
    const input = event.target
    if (!(input instanceof HTMLInputElement))
      return
    const layer = input.getAttribute('data-keyline-layer')
    if (layer !== 'liveArea' && layer !== 'shapes' && layer !== 'centerLines')
      return
    const keylineLayer: ComposeKeylineLayer = layer
    canvasPrefs = {
      ...canvasPrefs,
      keylineLayers: {
        ...canvasPrefs.keylineLayers,
        [keylineLayer]: input.checked,
      },
    }
    renderCanvas()
    persistCanvasPrefs()
  })
  document.addEventListener('click', (event) => {
    if (keylineMenu.hidden)
      return
    const target = event.target instanceof Element
      ? event.target
      : null
    if (!target?.closest('.keyline-menu-wrap'))
      setKeylineMenuOpen(false)
  })
  root.addEventListener('pointerover', handleTooltipPointerOver)
  root.addEventListener('pointerout', handleTooltipPointerOut)
  root.addEventListener('focusin', handleTooltipFocusIn)
  root.addEventListener('focusout', handleTooltipFocusOut)
  window.addEventListener('resize', hideComposeTooltip)
  expressionExamples.addEventListener('click', (event) => {
    const button = (event.target instanceof Element
      ? event.target
      : null)?.closest<HTMLElement>('[data-expression-example]')
    const example = button?.getAttribute('data-expression-example')
    if (!example)
      return
    expressionInput.value = example
    expressionInput.focus()
    showExpressionError(null)
  })

  const baseNamespaces = options.namespaces
  const baseLexicons = options.lexicons ?? []
  let localDerivedRegistry: DerivedRegistry
  let localDerivedLoadError: string | null = null
  try {
    localDerivedRegistry = loadLocalDerivedRegistry(readThemeStorage())
  }
  catch (error) {
    localDerivedRegistry = loadLocalDerivedRegistry(null)
    localDerivedLoadError = `本地派生字清单无法加载：${errorMessage(error)}`
  }
  let catalog: NamespaceCatalog
  try {
    catalog = new NamespaceCatalog(
      mergeLocalDerivedNamespaces(baseNamespaces, buildLocalDerivedArtifact(localDerivedRegistry)),
      baseLexicons,
    )
  }
  catch (error) {
    showBanner(`命名空间加载失败：${errorMessage(error)}`)
    try {
      catalog = new NamespaceCatalog(baseNamespaces, baseLexicons)
    }
    catch {
      catalog = new NamespaceCatalog([])
    }
  }
  if (localDerivedLoadError)
    showBanner(localDerivedLoadError)
  else if (catalog.listNamespaces().length === 0)
    showBanner('未找到可用的命名空间数据（sets/<prefix>/iconify.json）')

  function rebuildCatalog(): void {
    catalog = new NamespaceCatalog(
      mergeLocalDerivedNamespaces(baseNamespaces, buildLocalDerivedArtifact(localDerivedRegistry)),
      baseLexicons,
    )
  }

  let state: ComposeState
  try {
    state = new ComposeState({
      document: options.document,
      width: options.width ?? 48,
      height: options.height ?? 48,
    })
  }
  catch (error) {
    showBanner(`组合文档加载失败：${errorMessage(error)}`)
    state = new ComposeState({ width: options.width ?? 48, height: options.height ?? 48 })
  }

  function requestDeleteSelected(): void {
    const layers = state.selectedLayers
    if (layers.length === 0)
      return
    const names = layers.slice(0, 3).map(layer => layer.name).join('、')
    const suffix = layers.length > 3
      ? ` 等 ${layers.length} 个图层`
      : ''
    openConfirm({
      title: '删除选中图层',
      message: `将删除 ${names}${suffix}，可通过撤销恢复。`,
      confirmLabel: '确认删除',
      onConfirm: () => state.deleteSelected(),
    })
  }

  let dragPreview: DragPreview | null = null
  let transformHandleDrag: TransformHandleDrag | null = null
  let transformPreview: { layerId: string, transform: LayerTransform } | null = null
  let dragCleanup: (() => void) | null = null
  let view = createComposeView()
  let snapEnabled = true
  let dragGuides: SnapGuide[] = []
  let fileHandle: FileHandleLike | null = null
  let savedSnapshot: string | null = null
  let referenceSnapshots: Record<string, ReferenceSnapshot> = {}
  let referenceReport: CompositionReferenceReport = {
    entries: [],
    missing: [],
    changed: [],
    hasIssues: false,
    issueLayerIds: [],
  }
  let expressionText = ''
  let expressionSnapshot: string | null = serializeComposition(state.document)

  function refreshReferenceReport(): void {
    referenceReport = inspectCompositionReferences(state.document, catalog.registry, referenceSnapshots)
  }

  function forgetSnapshot(layerId: string): void {
    if (Object.hasOwn(referenceSnapshots, layerId))
      delete referenceSnapshots[layerId]
  }

  function showExpressionError(error: unknown | null): void {
    if (error === null) {
      expressionError.hidden = true
      expressionError.textContent = ''
      expressionInput.removeAttribute('aria-invalid')
      return
    }
    if (error instanceof ExpressionError) {
      expressionError.textContent = `[${error.code}] ${error.message}`
      if (error.offset !== null) {
        const position = Math.min(error.offset, expressionInput.value.length)
        expressionInput.selectionStart = position
        expressionInput.selectionEnd = position
      }
    }
    else {
      expressionError.textContent = errorMessage(error)
    }
    expressionError.hidden = false
    expressionInput.setAttribute('aria-invalid', 'true')
  }

  function updateExpressionUrl(expression: string, force = false): void {
    const trimmed = expression.trim()
    if (trimmed === '' && !force)
      return
    const url = new URL(window.location.href)
    if (!force && !url.searchParams.has('expr'))
      return
    if (trimmed === '')
      url.searchParams.delete('expr')
    else
      url.searchParams.set('expr', trimmed)
    url.searchParams.delete('namespace')
    url.searchParams.delete('add')
    window.history.replaceState(null, '', url.toString())
  }

  function syncExpressionFromDocument(force = false): void {
    const snapshot = serializeComposition(state.document)
    if (!force && snapshot === expressionSnapshot)
      return
    expressionSnapshot = snapshot
    try {
      const expression = composeDocumentToExpression(state.document)
      expressionText = expression
      expressionInput.value = expression
      showExpressionError(null)
      updateExpressionUrl(expression)
    }
    catch (error) {
      showExpressionError(error)
    }
  }

  function applyExpressionText(source: string): boolean {
    const trimmed = source.trim()
    if (trimmed === '') {
      showExpressionError(new Error('表达式不能为空'))
      return false
    }
    try {
      const imported = expressionToComposeDocument(trimmed, {
        registry: catalog.registry,
        lexicons: baseLexicons,
      })
      const snapshot = serializeComposition(imported.document)
      expressionSnapshot = snapshot
      expressionText = imported.source
      expressionInput.value = imported.source
      showExpressionError(null)
      referenceSnapshots = {}
      fileHandle = null
      savedSnapshot = null
      view = createComposeView()
      state.load(imported.document, state.name)
      renderStatePanels()
      updateExpressionUrl(expressionText, true)
      showBanner(`已应用表达式：${expressionText}`, 'info')
      return true
    }
    catch (error) {
      showExpressionError(error)
      showBanner(`表达式求值失败：${errorMessage(error)}`)
      return false
    }
  }

  async function handleExpressionApply(): Promise<void> {
    applyExpressionText(expressionInput.value)
  }

  async function handleExpressionCopy(): Promise<void> {
    try {
      const expression = expressionInput.value.trim() || expressionText.trim()
      await copyTextToClipboard(expression)
      showBanner('已复制规范表达式', 'info')
    }
    catch (error) {
      showBanner(`复制表达式失败：${errorMessage(error)}`)
    }
  }

  async function handleExpressionShare(): Promise<void> {
    try {
      const expression = expressionInput.value.trim() || expressionText.trim()
      const url = new URL(window.location.href)
      url.searchParams.delete('namespace')
      url.searchParams.delete('add')
      if (expression === '')
        url.searchParams.delete('expr')
      else
        url.searchParams.set('expr', expression)
      window.history.replaceState(null, '', url.toString())
      await copyTextToClipboard(url.toString())
      showBanner('已复制表达式分享链接', 'info')
    }
    catch (error) {
      showBanner(`生成分享链接失败：${errorMessage(error)}`)
    }
  }

  function handleExportDerivedManifest(): void {
    try {
      const content = serializeLocalDerivedManifest(localDerivedRegistry)
      downloadBlob(new Blob([content], { type: 'application/json' }), LOCAL_DERIVED_MANIFEST_FILE_NAME)
      showBanner(`已导出派生字清单：${LOCAL_DERIVED_MANIFEST_FILE_NAME}（${localDerivedRegistry.size} 个派生字）`, 'info')
    }
    catch (error) {
      showBanner(`导出派生字清单失败：${errorMessage(error)}`)
    }
  }

  function handleExportDerivedNamespace(): void {
    try {
      const content = serializeLocalDerivedNamespace(localDerivedRegistry)
      downloadBlob(new Blob([content], { type: 'application/json' }), LOCAL_DERIVED_NAMESPACE_FILE_NAME)
      showBanner(`已导出派生字命名空间：${LOCAL_DERIVED_NAMESPACE_FILE_NAME}（${localDerivedRegistry.size} 个派生字）`, 'info')
    }
    catch (error) {
      showBanner(`导出派生字命名空间失败：${errorMessage(error)}`)
    }
  }

  async function handleImportDerived(): Promise<void> {
    try {
      const opened = await openTextFile(DERIVED_MANIFEST_FILE_TYPE)
      if (!opened)
        return
      const incoming = parseLocalDerivedManifest(opened.text)
      const storage = readThemeStorage()
      const current = loadLocalDerivedRegistry(storage)
      const result = mergeLocalDerivedRegistries(current, incoming)
      if (result.added.length === 0 && result.updated.length === 0) {
        const summary = [`没有可导入的新派生字（${result.unchanged.length} 个已存在，${result.conflicts.length} 个与现有定义冲突）`]
        if (result.conflicts.length > 0)
          summary.push(`冲突：${formatDerivedNames(result.conflicts)}`)
        showBanner(summary.join('；'), 'info')
        return
      }
      if (!saveLocalDerivedRegistry(storage, result.registry))
        throw new Error('无法写入本地存储（localStorage 不可用或被禁用）')
      localDerivedRegistry = result.registry
      rebuildCatalog()
      renderNamespaceOptions()
      namespaceSelect.value = 'local'
      searchInput.value = ''
      renderIconGrid()
      renderStatePanels()
      const summary = [`已导入派生字：新增 ${result.added.length}，更新 ${result.updated.length}`]
      if (result.unchanged.length > 0)
        summary.push(`已存在 ${result.unchanged.length}`)
      if (result.conflicts.length > 0)
        summary.push(`跳过冲突 ${result.conflicts.length}（${formatDerivedNames(result.conflicts)}）`)
      showBanner(summary.join('，'), 'info')
    }
    catch (error) {
      showBanner(`导入派生字失败：${errorMessage(error)}`)
    }
  }

  function formatDerivedNames(names: readonly string[]): string {
    const visible = names.slice(0, 5).join(', ')
    return names.length > 5
      ? `${visible} 等 ${names.length} 个`
      : visible
  }

  async function handleSaveDerived(): Promise<void> {
    const expression = expressionInput.value.trim() || expressionText.trim()
    if (expression === '') {
      showExpressionError(new Error('没有可保存的表达式'))
      return
    }
    const name = derivedNameInput.value.trim()
    if (name === '') {
      showExpressionError(new Error('请填写派生字名称（小写字母、数字与连字符）'))
      derivedNameInput.focus()
      return
    }
    try {
      const storage = readThemeStorage()
      const nextRegistry = loadLocalDerivedRegistry(storage)
      const record = nextRegistry.register(name, expression, {
        registry: catalog.registry,
        lexicons: baseLexicons,
      })
      if (!saveLocalDerivedRegistry(storage, nextRegistry))
        throw new Error('无法写入本地存储（localStorage 不可用或被禁用）')
      localDerivedRegistry = nextRegistry
      rebuildCatalog()
      showExpressionError(null)
      derivedNameInput.value = ''
      renderNamespaceOptions()
      const prefix = record.reference.split(':')[0]!
      if (catalog.listNamespaces().some(namespace => namespace.prefix === prefix)) {
        namespaceSelect.value = prefix
        searchInput.value = ''
        renderIconGrid()
      }
      renderStatePanels()
      showBanner(`已保存派生字 ${record.reference}，可在 local 命名空间继续组合`, 'info')
    }
    catch (error) {
      showBanner(`保存派生字失败：${errorMessage(error)}`)
    }
  }

  function renderReferenceBar(): void {
    if (!referenceReport.hasIssues) {
      referenceBar.hidden = true
      referenceBar.innerHTML = ''
      return
    }
    const summary: string[] = []
    if (referenceReport.missing.length > 0)
      summary.push(`${referenceReport.missing.length} 个图层引用失效`)
    if (referenceReport.changed.length > 0)
      summary.push(`${referenceReport.changed.length} 个图层引用已更新`)
    const details = referenceReport.entries
      .filter(entry => entry.stale)
      .map(entry => `${entry.layerId}（${entry.reference}）：${entry.message}`)
      .join('；')
    referenceBar.innerHTML = `<div class="reference-message"><strong>引用变更提示：</strong>${escapeHtml(summary.join('，'))}<span class="reference-details">${escapeHtml(details)}</span></div><button type="button" class="mini-button" data-action="refresh-references">重新解析</button>`
    referenceBar.hidden = false
  }

  function showBanner(message: string, kind: BannerKind = 'error'): void {
    banner.textContent = message
    banner.classList.toggle('info', kind === 'info')
    banner.hidden = false
  }

  function currentFileSnapshot(): string {
    const file = createComposeFile(state.name, state.document, {
      references: referenceSnapshots,
      ...(expressionText.trim() === ''
        ? {}
        : { expression: expressionText }),
    })
    return serializeComposeFile(file, { pretty: false })
  }

  function updateDocState(): void {
    if (savedSnapshot === null) {
      docState.textContent = '未保存'
      return
    }
    docState.textContent = savedSnapshot === currentFileSnapshot()
      ? '已保存'
      : '未保存'
  }

  function hideBanner(): void {
    banner.hidden = true
    banner.textContent = ''
  }

  function currentPrefix(): string {
    return namespaceSelect.value
  }

  function renderNamespaceOptions(): void {
    const namespaces = catalog.listNamespaces()
    namespaceSelect.innerHTML = namespaces.map(namespace => `<option value="${escapeHtml(namespace.prefix)}">${escapeHtml(namespace.prefix)} — ${escapeHtml(namespace.name)} (${namespace.iconCount + namespace.aliasCount})</option>`).join('')
    if (namespaces.length > 0)
      namespaceSelect.value = namespaces[0]!.prefix
    namespaceSelect.disabled = namespaces.length === 0
  }

  function renderIconGrid(): void {
    hideComposeTooltip()
    const prefix = currentPrefix()
    const query = searchInput.value
    if (!prefix) {
      browserMeta.textContent = ''
      iconGrid.innerHTML = '<p class="empty-hint">暂无可用命名空间</p>'
      return
    }
    const entries = catalog.search(prefix, query)
    const namespace = catalog.getNamespace(prefix)
    const total = Object.keys(namespace?.icons ?? {}).length + Object.keys(namespace?.aliases ?? {}).length
    browserMeta.textContent = query.trim()
      ? `匹配 ${entries.length} / ${total} 个图标`
      : `共 ${total} 个图标`
    if (entries.length === 0) {
      iconGrid.innerHTML = `<p class="empty-hint">${query.trim()
        ? '没有匹配的图标'
        : '该命名空间暂无图标'}</p>`
      return
    }
    iconGrid.innerHTML = entries.map(entry => renderIconItem(entry)).join('')
  }

  function renderIconItem(entry: IconEntry): string {
    const tooltip = entry.isAlias
      ? `${entry.reference}（${formatNumber(entry.width)}×${formatNumber(entry.height)}）· 别名 → ${entry.canonicalName}`
      : `${entry.reference}（${formatNumber(entry.width)}×${formatNumber(entry.height)}）`
    const badge = entry.isAlias
      ? '<span class="icon-badge" aria-hidden="true">别名</span>'
      : ''
    return `<button type="button" class="icon-item" draggable="true" data-reference="${escapeHtml(entry.reference)}" data-tooltip="${escapeHtml(tooltip)}" aria-label="${escapeHtml(tooltip)}">
      <span class="icon-preview" aria-hidden="true">${entry.svg}</span>
      ${badge}
    </button>`
  }

  function previewDocument(): CompositionDocument {
    let document = state.document
    if (dragPreview) {
      for (const update of dragPreview.updates) {
        try {
          document = updateLayer(document, update.layerId, {
            transform: {
              x: update.x,
              y: update.y,
            },
          })
        }
        catch {
          // Keep rendering the rest of the preview when a layer cannot be updated.
        }
      }
    }
    if (transformPreview) {
      try {
        document = updateLayer(document, transformPreview.layerId, {
          transform: transformPreview.transform,
        })
      }
      catch {
        // Keep rendering when the preview layer cannot be updated.
      }
    }
    return document
  }

  function renderCanvas(): void {
    const document = previewDocument()
    const renderDocument = omitUnresolvedLayers(document)
    let body: string
    try {
      body = synthesizeComposition(renderDocument, catalog.registry, { layerIds: true }).body
    }
    catch (error) {
      showBanner(`合成失败：${errorMessage(error)}`)
      return
    }
    const svg = viewportSvg
    svg.replaceChildren()

    const defs = createSvgElement('defs')
    defs.append(
      createGridPattern('compose-grid-minor', COMPOSE_CANVAS_GRID_SIZE, 'grid-minor-line'),
      createGridPattern('compose-grid-major', COMPOSE_CANVAS_GRID_SIZE * COMPOSE_CANVAS_MAJOR_GRID_FACTOR, 'grid-major-line'),
    )
    svg.append(defs)

    const world = createSvgElement('g')
    world.setAttribute('data-role', 'world')

    const artboard = createSvgElement('rect')
    artboard.setAttribute('class', 'artboard-bg')
    setSvgRect(artboard, 0, 0, document.width, document.height)
    world.append(artboard)

    const gridLayer = createSvgElement('g')
    gridLayer.setAttribute('class', 'grid-layer')
    gridLayer.setAttribute('aria-hidden', 'true')
    gridLayer.setAttribute('pointer-events', 'none')
    const minorRect = createSvgElement('rect')
    setSvgRect(minorRect, 0, 0, document.width, document.height)
    minorRect.setAttribute('fill', 'url(#compose-grid-minor)')
    const majorRect = createSvgElement('rect')
    setSvgRect(majorRect, 0, 0, document.width, document.height)
    majorRect.setAttribute('fill', 'url(#compose-grid-major)')
    gridLayer.append(minorRect, majorRect)
    world.append(gridLayer)

    const keylineLayer = createSvgElement('g')
    keylineLayer.setAttribute('class', 'keyline-layer')
    keylineLayer.setAttribute('data-role', 'keylines')
    keylineLayer.setAttribute('aria-hidden', 'true')
    keylineLayer.setAttribute('pointer-events', 'none')
    if (canvasPrefs.showKeylines)
      appendKeylineMarkup(keylineLayer, document)
    world.append(keylineLayer)

    const content = createSvgElement('g')
    content.setAttribute('class', 'icon-content')
    content.setAttribute('data-role', 'content')
    content.innerHTML = body
    world.append(content)
    svg.append(world)

    appendIssueOverlays(world, document)

    const selectionLayer = createSvgElement('g')
    selectionLayer.setAttribute('class', 'selection-layer')
    selectionLayer.setAttribute('data-role', 'selection')
    world.append(selectionLayer)
    renderSelectionLayer(selectionLayer, renderDocument)

    const snapGuidesLayer = createSvgElement('g')
    snapGuidesLayer.setAttribute('class', 'snap-guides-layer')
    svg.append(snapGuidesLayer)

    const transformOverlay = createSvgElement('g')
    transformOverlay.setAttribute('class', 'transform-overlay')
    svg.append(transformOverlay)

    applyCanvasView(document)
  }

  function omitUnresolvedLayers(composition: CompositionDocument): CompositionDocument {
    let result = composition
    for (const entry of referenceReport.missing) {
      if (!findLayer(result, entry.layerId))
        continue
      try {
        result = removeLayer(result, entry.layerId)
      }
      catch {
        // Keep rendering the rest of the composition when a layer cannot be removed.
      }
    }
    return result
  }

  function appendKeylineMarkup(parent: SVGGElement, composition: CompositionDocument): void {
    const keylines = computeMaterialKeylines({
      minX: 0,
      minY: 0,
      width: composition.width,
      height: composition.height,
    })
    if (!keylines)
      return
    const appendRect = (target: SVGElement, rect: { x: number, y: number, width: number, height: number, cornerRadius?: number }, className: string): void => {
      const element = createSvgElement('rect')
      element.setAttribute('class', className)
      setSvgRect(element, rect.x, rect.y, rect.width, rect.height)
      if (rect.cornerRadius && rect.cornerRadius > 0) {
        element.setAttribute('rx', String(rect.cornerRadius))
        element.setAttribute('ry', String(rect.cornerRadius))
      }
      element.setAttribute('vector-effect', 'non-scaling-stroke')
      target.append(element)
    }
    const appendCircle = (target: SVGElement, circle: { cx: number, cy: number, r: number }, className: string): void => {
      const element = createSvgElement('circle')
      element.setAttribute('class', className)
      element.setAttribute('cx', String(circle.cx))
      element.setAttribute('cy', String(circle.cy))
      element.setAttribute('r', String(circle.r))
      element.setAttribute('vector-effect', 'non-scaling-stroke')
      target.append(element)
    }
    const appendLine = (target: SVGElement, x1: number, y1: number, x2: number, y2: number, className: string): void => {
      const element = createSvgElement('line')
      element.setAttribute('class', className)
      element.setAttribute('x1', String(x1))
      element.setAttribute('y1', String(y1))
      element.setAttribute('x2', String(x2))
      element.setAttribute('y2', String(y2))
      element.setAttribute('vector-effect', 'non-scaling-stroke')
      target.append(element)
    }

    if (canvasPrefs.keylineLayers.liveArea) {
      const frameLayer = createSvgElement('g')
      frameLayer.setAttribute('class', 'keyline-frame-layer')
      appendRect(frameLayer, keylines.frame, 'keyline-frame')
      for (const diagonal of keylines.diagonals)
        appendLine(frameLayer, diagonal.x1, diagonal.y1, diagonal.x2, diagonal.y2, 'keyline-diagonal')
      parent.append(frameLayer)
    }
    if (canvasPrefs.keylineLayers.shapes) {
      const shapesLayer = createSvgElement('g')
      shapesLayer.setAttribute('class', 'keyline-shapes-layer')
      appendRect(shapesLayer, keylines.horizontalRect, 'keyline-shape keyline-horizontal-rect')
      appendRect(shapesLayer, keylines.verticalRect, 'keyline-shape keyline-vertical-rect')
      appendRect(shapesLayer, keylines.square, 'keyline-shape keyline-square')
      appendCircle(shapesLayer, keylines.circle, 'keyline-shape keyline-circle')
      appendCircle(shapesLayer, keylines.innerCircle, 'keyline-shape keyline-inner-circle')
      parent.append(shapesLayer)
    }
    if (canvasPrefs.keylineLayers.centerLines) {
      const gridLayer = createSvgElement('g')
      gridLayer.setAttribute('class', 'keyline-grid-layer')
      for (const line of keylines.grid.vertical)
        appendLine(gridLayer, line.x1, line.y1, line.x2, line.y2, 'keyline-grid-line')
      for (const line of keylines.grid.horizontal)
        appendLine(gridLayer, line.x1, line.y1, line.x2, line.y2, 'keyline-grid-line')
      parent.append(gridLayer)
    }
  }

  function currentCanvasMetrics(composition: CompositionDocument): ComposeCanvasTransform {
    return computeComposeCanvasTransform(
      view,
      composition.width,
      composition.height,
      canvasStage.clientWidth,
      canvasStage.clientHeight,
    )
  }

  function worldToViewport(metrics: ComposeCanvasTransform, x: number, y: number): { x: number, y: number } {
    return {
      x: metrics.translateX + x * metrics.scale,
      y: metrics.translateY + y * metrics.scale,
    }
  }

  function applyCanvasView(composition: CompositionDocument): void {
    view = clampComposeView(view, composition.width, composition.height)
    const metrics = currentCanvasMetrics(composition)
    const world = viewportSvg.querySelector<SVGGElement>('[data-role="world"]')
    if (world) {
      world.setAttribute(
        'transform',
        `translate(${formatNumber(metrics.translateX)} ${formatNumber(metrics.translateY)}) scale(${formatNumber(metrics.scale)}) translate(0 0)`,
      )
    }
    const gridStrokeWidth = 1 / metrics.scale
    for (const line of viewportSvg.querySelectorAll('.grid-minor-line, .grid-major-line'))
      line.setAttribute('stroke-width', String(gridStrokeWidth))
    viewportSvg.classList.toggle('is-grid-hidden', !canvasPrefs.showGrid)
    renderTransformOverlay(composition, metrics)
    renderSnapGuides(composition, metrics)
    updateViewControls()
  }

  function updateViewControls(): void {
    zoomLevel.textContent = formatZoomPercent(view.zoom)
    zoomInButton.disabled = view.zoom >= MAX_COMPOSE_ZOOM
    zoomOutButton.disabled = view.zoom <= MIN_COMPOSE_ZOOM
    snapToggle.setAttribute('aria-pressed', String(snapEnabled))
    snapToggle.classList.toggle('active', snapEnabled)
    gridToggleButton.setAttribute('aria-pressed', String(canvasPrefs.showGrid))
    gridToggleButton.classList.toggle('is-active', canvasPrefs.showGrid)
    keylinesToggleButton.setAttribute('aria-pressed', String(canvasPrefs.showKeylines))
    keylinesToggleButton.classList.toggle('is-active', canvasPrefs.showKeylines)
    for (const input of root.querySelectorAll<HTMLInputElement>('[data-keyline-layer]')) {
      const layer = input.getAttribute('data-keyline-layer')
      if (layer === 'liveArea' || layer === 'shapes' || layer === 'centerLines')
        input.checked = canvasPrefs.keylineLayers[layer]
    }
  }

  function persistCanvasPrefs(): void {
    saveComposeViewPrefs(canvasPrefs, readThemeStorage())
  }

  function refreshCanvasView(): void {
    applyCanvasView(state.document)
  }

  function zoomViewAtAnchor(factor: number, anchor?: { x: number, y: number }): void {
    const composition = state.document
    const rect = visibleRect(view, composition.width, composition.height)
    const point = anchor ?? {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
    }
    view = zoomComposeViewAt(view, composition.width, composition.height, point, factor)
    refreshCanvasView()
  }

  function resetCanvasView(): void {
    view = createComposeView()
    refreshCanvasView()
  }

  function layerCanvasBBox(svg: SVGSVGElement, composition: CompositionDocument, layerId: string): CanvasBox | null {
    const layerElement = [
      ...svg.querySelectorAll('[data-layer-id]'),
    ]
      .find(element => element.getAttribute('data-layer-id') === layerId) as SVGGraphicsElement | undefined
    if (!layerElement)
      return null
    let localBox: DOMRect
    try {
      localBox = layerElement.getBBox()
    }
    catch {
      return null
    }
    const matrix = layerWorldMatrix(composition, layerId)
    const corners = [
      { x: localBox.x, y: localBox.y },
      { x: localBox.x + localBox.width, y: localBox.y },
      { x: localBox.x + localBox.width, y: localBox.y + localBox.height },
      { x: localBox.x, y: localBox.y + localBox.height },
    ].map(point => applyMatrix(matrix, point))
    const minX = Math.min(...corners.map(point => point.x))
    const minY = Math.min(...corners.map(point => point.y))
    const maxX = Math.max(...corners.map(point => point.x))
    const maxY = Math.max(...corners.map(point => point.y))
    return {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    }
  }

  function layerLocalCenter(svg: SVGSVGElement, layerId: string): { x: number, y: number } | null {
    const layerElement = [
      ...svg.querySelectorAll('[data-layer-id]'),
    ]
      .find(element => element.getAttribute('data-layer-id') === layerId) as SVGGraphicsElement | undefined
    if (!layerElement)
      return null
    try {
      const box = layerElement.getBBox()
      return {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
      }
    }
    catch {
      return null
    }
  }

  function appendIssueOverlays(parent: SVGElement, composition: CompositionDocument): void {
    const issues = referenceReport.entries.filter(entry => entry.stale)
    if (issues.length === 0)
      return
    const overlay = createSvgElement('g')
    overlay.setAttribute('class', 'issue-overlay')
    overlay.setAttribute('pointer-events', 'none')
    for (const entry of issues) {
      const box = layerCanvasBBox(viewportSvg, composition, entry.layerId)
        ?? missingLayerCanvasBBox(composition, entry.layerId)
      if (!box)
        continue
      const outline = createSvgElement('rect')
      outline.setAttribute('class', `issue-outline ${entry.status === 'changed'
        ? 'changed'
        : 'missing'}`)
      outline.setAttribute('x', String(box.x - 1.25))
      outline.setAttribute('y', String(box.y - 1.25))
      outline.setAttribute('width', String(box.width + 2.5))
      outline.setAttribute('height', String(box.height + 2.5))
      overlay.append(outline)
    }
    if (overlay.childElementCount > 0)
      parent.append(overlay)
  }

  function missingLayerCanvasBBox(composition: CompositionDocument, layerId: string): CanvasBox | null {
    if (!findLayer(composition, layerId))
      return null
    const matrix = layerWorldMatrix(composition, layerId)
    const corners = [
      { x: 0, y: 0 },
      { x: DEFAULT_ICON_WIDTH, y: 0 },
      { x: DEFAULT_ICON_WIDTH, y: DEFAULT_ICON_HEIGHT },
      { x: 0, y: DEFAULT_ICON_HEIGHT },
    ].map(point => applyMatrix(matrix, point))
    const minX = Math.min(...corners.map(point => point.x))
    const minY = Math.min(...corners.map(point => point.y))
    const maxX = Math.max(...corners.map(point => point.x))
    const maxY = Math.max(...corners.map(point => point.y))
    return {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    }
  }

  function renderSelectionLayer(layer: SVGElement, composition: CompositionDocument): void {
    layer.replaceChildren()
    for (const layerId of state.selectedIds) {
      const box = layerCanvasBBox(viewportSvg, composition, layerId)
      if (!box)
        continue
      const hitArea = createSvgElement('rect')
      hitArea.setAttribute('class', 'selection-hit')
      setSvgRect(hitArea, box.x, box.y, box.width, box.height)
      hitArea.setAttribute('data-drag-layer-id', layerId)
      layer.append(hitArea)

      const selectionBox = createSvgElement('rect')
      selectionBox.setAttribute('class', 'selection-box')
      setSvgRect(selectionBox, box.x, box.y, box.width, box.height)
      layer.append(selectionBox)
    }
  }

  function renderSnapGuides(composition: CompositionDocument, metrics: ComposeCanvasTransform): void {
    const layer = viewportSvg.querySelector<SVGGElement>('.snap-guides-layer')
    if (!layer)
      return
    layer.replaceChildren()
    if (dragGuides.length === 0)
      return
    const topLeft = worldToViewport(metrics, 0, 0)
    const bottomRight = worldToViewport(metrics, composition.width, composition.height)
    for (const guide of dragGuides) {
      const line = createSvgElement('line')
      line.setAttribute('class', 'element-snap-guide')
      if (guide.axis === 'x') {
        const x = worldToViewport(metrics, guide.position, 0).x
        line.setAttribute('x1', String(x))
        line.setAttribute('y1', String(topLeft.y))
        line.setAttribute('x2', String(x))
        line.setAttribute('y2', String(bottomRight.y))
      }
      else {
        const y = worldToViewport(metrics, 0, guide.position).y
        line.setAttribute('x1', String(topLeft.x))
        line.setAttribute('y1', String(y))
        line.setAttribute('x2', String(bottomRight.x))
        line.setAttribute('y2', String(y))
      }
      layer.append(line)
    }
  }

  function renderTransformOverlay(composition: CompositionDocument, metrics: ComposeCanvasTransform): void {
    const overlay = viewportSvg.querySelector<SVGGElement>('.transform-overlay')
    if (!overlay)
      return
    overlay.replaceChildren()
    if (state.selectedIds.length === 0 || state.selectedLayers.some(layer => layer.locked))
      return
    const boxes = state.selectedIds
      .map(layerId => layerCanvasBBox(viewportSvg, composition, layerId))
      .filter((box): box is CanvasBox => box !== null)
    if (boxes.length === 0)
      return
    const minX = Math.min(...boxes.map(box => box.x))
    const minY = Math.min(...boxes.map(box => box.y))
    const maxX = Math.max(...boxes.map(box => box.x + box.width))
    const maxY = Math.max(...boxes.map(box => box.y + box.height))
    const width = maxX - minX
    const height = maxY - minY
    if (width <= 0 || height <= 0)
      return
    const single = state.selectedIds.length === 1
    const primary = single
      ? findLayer(composition, state.selectedIds[0]!)
      : undefined
    const interactive = Boolean(primary) && primary?.locked !== true && primary?.visible !== false
    const corners: Array<[string, number, number]> = [
      ['nw', minX, minY],
      ['ne', maxX, minY],
      ['se', maxX, maxY],
      ['sw', minX, maxY],
    ]
    for (const [handle, x, y] of corners) {
      const point = worldToViewport(metrics, x, y)
      const rect = createSvgElement('rect')
      rect.setAttribute('class', `transform-handle${interactive ? ' is-interactive' : ''}`)
      rect.setAttribute('data-handle', handle)
      if (interactive)
        rect.setAttribute('data-transform-handle', 'scale')
      rect.setAttribute('x', String(point.x - 4))
      rect.setAttribute('y', String(point.y - 4))
      rect.setAttribute('width', '8')
      rect.setAttribute('height', '8')
      overlay.append(rect)
    }
    const topCenter = worldToViewport(metrics, minX + width / 2, minY)
    const rotatePoint = { x: topCenter.x, y: topCenter.y - 24 }
    const line = createSvgElement('line')
    line.setAttribute('class', 'transform-rotate-line')
    line.setAttribute('x1', String(topCenter.x))
    line.setAttribute('y1', String(topCenter.y))
    line.setAttribute('x2', String(rotatePoint.x))
    line.setAttribute('y2', String(rotatePoint.y))
    overlay.append(line)
    const rotateHandle = createSvgElement('circle')
    rotateHandle.setAttribute('class', `transform-handle transform-rotate-handle${interactive ? ' is-interactive' : ''}`)
    rotateHandle.setAttribute('data-handle', 'rotate')
    if (interactive)
      rotateHandle.setAttribute('data-transform-handle', 'rotate')
    rotateHandle.setAttribute('cx', String(rotatePoint.x))
    rotateHandle.setAttribute('cy', String(rotatePoint.y))
    rotateHandle.setAttribute('r', '5')
    overlay.append(rotateHandle)
  }

  function renderLayerList(): void {
    const document = state.document
    if (document.layers.length === 0) {
      layerList.innerHTML = '<div class="ui-empty"><strong>画布为空</strong><span>从左侧选择图标或拖入画布开始组合。</span></div>'
      return
    }
    // Paint order is bottom → top; show top layers first.
    layerList.innerHTML = [...document.layers].reverse().map(layer => renderLayerRow(layer)).join('')
  }

  function renderLayerRow(layer: Layer): string {
    const selected = state.isSelected(layer.id)
    const issue = referenceReport.entries.find(entry => entry.layerId === layer.id && entry.stale)
    const issueClass = issue
      ? issueClassOf(issue.status)
      : ''
    const issueBadge = issue
      ? `<span class="layer-issue-badge">${issue.status === 'changed'
        ? '已更新'
        : '失效'}</span>`
      : ''
    const rowTitle = issue
      ? ` title="${escapeHtml(issue.message)}"`
      : ''
    const badge = layer.type === 'icon'
      ? '图标'
      : layer.type === 'group'
        ? '分组'
        : '内联'
    const subtitle = layer.type === 'icon'
      ? (layer as IconLayer).reference
      : layer.type === 'group'
        ? `${layer.children.length} 个子图层`
        : `${formatNumber(layer.width)}×${formatNumber(layer.height)}`
    const hiddenMark = layer.visible
      ? ''
      : ' <span class="layer-hidden" title="已隐藏">隐藏</span>'
    const lockedMark = layer.locked
      ? ' <span class="layer-locked" title="已锁定">锁定</span>'
      : ''
    const layerId = escapeHtml(layer.id)
    return `<div class="layer-row${selected ? ' selected' : ''}${issueClass}" data-layer-id="${layerId}" role="button" tabindex="0" aria-pressed="${selected}"${rowTitle}>
      <span class="layer-type">${badge}</span>
      <span class="layer-text">
        <span class="layer-name">${escapeHtml(layer.name)}${hiddenMark}${lockedMark}${issueBadge}</span>
        <span class="layer-subtitle">${escapeHtml(subtitle)}</span>
      </span>
      <span class="layer-toggles">
        <button type="button" class="layer-toggle${layer.visible ? '' : ' is-off'}" data-layer-toggle="visible" data-layer-id="${layerId}" aria-pressed="${layer.visible}" title="${layer.visible ? '隐藏图层' : '显示图层'}">${layer.visible ? '显' : '隐'}</button>
        <button type="button" class="layer-toggle${layer.locked ? ' is-active' : ''}" data-layer-toggle="locked" data-layer-id="${layerId}" aria-pressed="${layer.locked}" title="${layer.locked ? '解锁图层' : '锁定图层'}">${layer.locked ? '锁' : '解'}</button>
      </span>
    </div>`
  }

  function renderLayerActions(): void {
    for (const button of layerActions.querySelectorAll<HTMLButtonElement>('button[data-layer-action]')) {
      const action = button.getAttribute('data-layer-action')
      const direction = action === 'up' || action === 'down' || action === 'top' || action === 'bottom'
        ? action
        : null
      button.disabled = direction === null
        ? true
        : !state.canReorderSelected(direction)
    }
  }

  function renderInspector(): void {
    const layer = state.selectedLayer
    if (!layer) {
      inspectorEmpty.hidden = false
      layerProperties.hidden = true
      transformControls.hidden = true
      transformActions.hidden = true
      multiActions.hidden = true
      selectedMeta.textContent = ''
      return
    }
    inspectorEmpty.hidden = true
    layerProperties.hidden = false
    transformControls.hidden = false
    transformActions.hidden = false
    ungroupButton.hidden = layer.type !== 'group'
    const selectedCount = state.selectedIds.length
    multiActions.hidden = selectedCount < 2
    layerNameInput.disabled = layer.locked
    layerOpacityInput.disabled = layer.locked
    layerVisibleInput.disabled = layer.locked
    layerLockedInput.disabled = false
    if (document.activeElement !== layerNameInput)
      layerNameInput.value = layer.name
    if (document.activeElement !== layerOpacityInput)
      layerOpacityInput.value = formatNumber(layer.opacity, 3)
    layerVisibleInput.checked = layer.visible
    layerLockedInput.checked = layer.locked
    for (const input of transformControls.querySelectorAll<HTMLInputElement>('input'))
      input.disabled = layer.locked
    for (const button of transformActions.querySelectorAll<HTMLButtonElement>('button'))
      button.disabled = layer.locked
    const hasLocked = state.selectedLayers.some(item => item.locked)
    for (const button of multiActions.querySelectorAll<HTMLButtonElement>('button'))
      button.disabled = hasLocked || (button.hasAttribute('data-distribute') && selectedCount < 3)
    const transform = layer.transform
    for (const field of [
      'x',
      'y',
      'scaleX',
      'scaleY',
      'rotation',
    ] as const) {
      const input = transformControls.querySelector<HTMLInputElement>(`[data-field="${field}"]`)
      if (input && document.activeElement !== input)
        input.value = formatNumber(transform[field], 3)
    }
    const detail = layer.type === 'icon'
      ? ` · ${(layer as IconLayer).reference}`
      : layer.type === 'group'
        ? ` · ${layer.children.length} 个子图层`
        : ` · ${formatNumber(layer.width)}×${formatNumber(layer.height)}`
    selectedMeta.textContent = selectedCount > 1
      ? `已选 ${selectedCount} 个图层 · 主选 ${layer.id}${detail}`
      : `图层 ${layer.id}${detail}`
  }

  function renderStatePanels(): void {
    refreshReferenceReport()
    renderReferenceBar()
    undoButton.disabled = !state.canUndo
    redoButton.disabled = !state.canRedo
    renderCanvas()
    renderLayerList()
    renderLayerActions()
    renderInspector()
    syncExpressionFromDocument()
    updateDocState()
    const doc = state.document
    layerCount.textContent = `${doc.layers.length} 个图层 · ${formatNumber(doc.width)}×${formatNumber(doc.height)}`
    if (document.activeElement !== canvasWidthInput)
      canvasWidthInput.value = formatNumber(doc.width)
    if (document.activeElement !== canvasHeightInput)
      canvasHeightInput.value = formatNumber(doc.height)
    if (document.activeElement !== nameInput)
      nameInput.value = state.name
  }

  function updateSelectedField(field: keyof LayerTransform, rawValue: string): void {
    const layer = state.selectedLayer
    if (!layer)
      return
    const raw = Number(rawValue)
    if (!Number.isFinite(raw) || ((field === 'scaleX' || field === 'scaleY') && raw === 0)) {
      renderInspector()
      return
    }
    const value = snapEnabled && (field === 'x' || field === 'y')
      ? snapToGrid(raw, COMPOSE_GRID_SIZE)
      : raw
    state.updateSelectedTransform({ [field]: value })
  }

  function clientToCanvas(clientX: number, clientY: number): { x: number, y: number } | null {
    const bounds = viewportSvg.getBoundingClientRect()
    if (bounds.width <= 0 || bounds.height <= 0)
      return null
    const metrics = currentCanvasMetrics(state.document)
    return {
      x: (clientX - bounds.left - metrics.translateX) / metrics.scale,
      y: (clientY - bounds.top - metrics.translateY) / metrics.scale,
    }
  }

  function startTransformHandleDrag(event: PointerEvent, mode: 'scale' | 'rotate'): void {
    const layer = state.selectedLayer
    if (!layer || layer.locked || state.selectedIds.length !== 1)
      return
    const localCenter = layerLocalCenter(viewportSvg, layer.id)
    const startPoint = clientToCanvas(event.clientX, event.clientY)
    if (!localCenter || !startPoint)
      return
    const center = applyMatrix(layerWorldMatrix(state.document, layer.id), localCenter)
    const baseTransform = createTransformHandleBase(localCenter, center, layer.transform)
    const drag: TransformHandleDrag = {
      pointerId: event.pointerId,
      mode,
      layerId: layer.id,
      baseTransform,
      startPoint,
      center,
      previewTransform: null,
      moved: false,
    }
    transformHandleDrag = drag
    event.preventDefault()

    const handleMove = (moveEvent: PointerEvent): void => {
      if (!transformHandleDrag || transformHandleDrag.pointerId !== moveEvent.pointerId)
        return
      const point = clientToCanvas(moveEvent.clientX, moveEvent.clientY)
      if (!point)
        return
      if (!drag.moved && Math.hypot(point.x - startPoint.x, point.y - startPoint.y) < 0.15)
        return
      drag.moved = true
      const next = mode === 'scale'
        ? scaleHandleTransform(baseTransform, computeScaleFactor(center, startPoint, point))
        : rotateHandleTransform(baseTransform, computeRotationDelta(center, startPoint, point, moveEvent.shiftKey ? 15 : 0))
      drag.previewTransform = next
      transformPreview = {
        layerId: drag.layerId,
        transform: next,
      }
      renderCanvas()
    }

    const handleUp = (): void => {
      cleanup()
      const preview = drag.previewTransform
      transformHandleDrag = null
      transformPreview = null
      if (drag.moved && preview) {
        if (!state.updateSelectedTransform(preview))
          renderCanvas()
      }
      else {
        renderCanvas()
      }
    }

    function cleanup(): void {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleUp)
      dragCleanup = null
    }

    dragCleanup?.()
    dragCleanup = cleanup
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleUp)
  }

  function startLayerDrag(event: PointerEvent, layerId: string, options: { collapseOnClick?: boolean } = {}): void {
    const startPoint = clientToCanvas(event.clientX, event.clientY)
    if (!startPoint)
      return
    const activeIds = (state.isSelected(layerId)
      ? state.selectedIds
      : [layerId]).filter(id => !state.isLayerLocked(id))
    const starts = activeIds
      .map((id) => {
        const layer = findLayer(state.document, id)
        return layer
          ? { layerId: id, x: layer.transform.x, y: layer.transform.y }
          : null
      })
      .filter((entry): entry is { layerId: string, x: number, y: number } => entry !== null)
    if (starts.length === 0)
      return
    const primary = starts.find(entry => entry.layerId === layerId) ?? starts[0]!
    const startBox = layerCanvasBBox(viewportSvg, state.document, layerId)
    const staticBoxes = state.document.layers
      .filter(layer => !state.isSelected(layer.id))
      .map(layer => layerCanvasBBox(viewportSvg, state.document, layer.id))
      .filter((box): box is CanvasBox => box !== null)
    let moved = false

    const handleMove = (moveEvent: PointerEvent): void => {
      const point = clientToCanvas(moveEvent.clientX, moveEvent.clientY)
      if (!point)
        return
      let dx = point.x - startPoint.x
      let dy = point.y - startPoint.y
      if (!moved && Math.hypot(dx, dy) < 0.15)
        return
      moved = true
      if (snapEnabled) {
        const snapped = snapPointToGrid({
          x: primary.x + dx,
          y: primary.y + dy,
        }, COMPOSE_GRID_SIZE)
        dx = snapped.x - primary.x
        dy = snapped.y - primary.y
      }
      const guideSnap = computeGuideSnap(startBox, staticBoxes, { dx, dy }, state.document.width, state.document.height)
      dx += guideSnap.adjustmentX
      dy += guideSnap.adjustmentY
      dragGuides = guideSnap.guides
      dragPreview = {
        updates: starts.map(start => ({
          layerId: start.layerId,
          x: round(start.x + dx, 3),
          y: round(start.y + dy, 3),
        })),
      }
      renderCanvas()
    }

    const handleUp = (): void => {
      cleanup()
      const preview = dragPreview
      dragPreview = null
      dragGuides = []
      if (moved && preview) {
        const offsets: LayerOffset[] = preview.updates.map((update, index) => {
          const start = starts[index]!
          return {
            id: update.layerId,
            dx: update.x - start.x,
            dy: update.y - start.y,
          }
        })
        if (!state.applyLayerOffsets(offsets))
          renderCanvas()
      }
      else {
        if (options.collapseOnClick && state.selectedIds.length > 1 && state.isSelected(layerId))
          state.select(layerId)
        else
          renderCanvas()
      }
    }

    function cleanup(): void {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleUp)
      dragCleanup = null
    }

    dragCleanup?.()
    dragCleanup = cleanup
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleUp)
  }

  function startCanvasPan(event: PointerEvent): void {
    const bounds = viewportSvg.getBoundingClientRect()
    if (bounds.width <= 0 || bounds.height <= 0)
      return
    const metrics = currentCanvasMetrics(state.document)
    const startClientX = event.clientX
    const startClientY = event.clientY
    const startView = view
    let moved = false
    event.preventDefault()
    canvasStage.classList.add('panning')

    const handleMove = (moveEvent: PointerEvent): void => {
      if (!moved && Math.hypot(moveEvent.clientX - startClientX, moveEvent.clientY - startClientY) < 2)
        return
      moved = true
      const dx = (moveEvent.clientX - startClientX) / metrics.scale
      const dy = (moveEvent.clientY - startClientY) / metrics.scale
      view = panComposeViewBy(startView, state.document.width, state.document.height, dx, dy)
      applyCanvasView(state.document)
    }

    const handleUp = (): void => {
      cleanup()
    }

    function cleanup(): void {
      canvasStage.classList.remove('panning')
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleUp)
      dragCleanup = null
    }

    dragCleanup?.()
    dragCleanup = cleanup
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleUp)
  }

  function addIconAtCenter(reference: string): void {
    const entry = catalog.getIcon(reference)
    if (!entry)
      return
    const document = state.document
    const offset = (document.layers.length % 4) * 3
    const x = round((document.width - entry.width) / 2 + offset, 3)
    const y = round((document.height - entry.height) / 2 + offset, 3)
    hideBanner()
    try {
      const layerId = state.addIcon(reference, { x, y })
      forgetSnapshot(layerId)
      renderStatePanels()
    }
    catch (error) {
      showBanner(`无法添加图标：${errorMessage(error)}`)
    }
  }

  async function handleSave(): Promise<void> {
    try {
      const references = createReferenceSnapshots(state.document, catalog.registry)
      const file = createComposeFile(state.name, state.document, {
        references,
        ...(expressionText.trim() === ''
          ? {}
          : { expression: expressionText }),
      })
      const snapshot = serializeComposeFile(file, { pretty: false })
      const text = serializeComposeFile(file, { pretty: true })
      const saved = await saveTextFile({
        text,
        suggestedName: suggestComposeFileName(file.name),
        type: COMPOSE_FILE_TYPE,
        handle: fileHandle,
      })
      if (!saved)
        return
      fileHandle = saved.handle
      savedSnapshot = snapshot
      referenceSnapshots = references
      renderStatePanels()
      showBanner(`已保存组合「${file.name}」到 ${saved.name}`, 'info')
    }
    catch (error) {
      showBanner(`保存组合失败：${errorMessage(error)}`)
    }
  }

  async function handleOpen(): Promise<void> {
    try {
      const opened = await openTextFile(COMPOSE_FILE_TYPE)
      if (!opened)
        return
      const file = parseComposeFile(opened.text)
      const references = file.references ?? createReferenceSnapshots(file.composition, catalog.registry)
      referenceSnapshots = references
      fileHandle = opened.handle
      state.load(file.composition, file.name)
      view = createComposeView()
      savedSnapshot = serializeComposeFile(
        createComposeFile(file.name, file.composition, {
          references,
          ...(file.expression === undefined
            ? {}
            : { expression: file.expression }),
        }),
        { pretty: false },
      )
      expressionSnapshot = serializeComposition(state.document)
      if (file.expression !== undefined) {
        expressionText = file.expression
      }
      else {
        try {
          expressionText = composeDocumentToExpression(state.document)
        }
        catch (error) {
          expressionText = ''
          showExpressionError(error)
        }
      }
      expressionInput.value = expressionText
      if (file.expression !== undefined)
        showExpressionError(null)
      updateDocState()
      renderStatePanels()
      showBanner(`已打开组合「${file.name}」`, 'info')
    }
    catch (error) {
      showBanner(`打开组合失败：${errorMessage(error)}`)
    }
  }

  function handleRefreshReferences(): void {
    const result = reResolveCompositionReferences(state.document, catalog.registry)
    referenceSnapshots = result.snapshots
    renderStatePanels()
    if (result.unresolvedLayerIds.length > 0) {
      showBanner(`已重新解析可用引用并保留图层变换；仍有 ${result.unresolvedLayerIds.length} 个引用失效：${result.unresolvedLayerIds.join(', ')}`)
    }
    else {
      showBanner('已重新解析全部引用，图层变换保持不变', 'info')
    }
  }

  function currentExportSizePreset(): ExportSizePreset {
    const raw = exportSizeSelect.value
    return (EXPORT_SIZE_PRESETS as readonly string[]).includes(raw)
      ? raw as ExportSizePreset
      : 'original'
  }

  async function handleExportSvg(): Promise<void> {
    try {
      const sizePreset = currentExportSizePreset()
      const svg = exportCompositionSvg(state.document, catalog.registry, { sizePreset })
      const saved = await saveTextFile({
        text: svg,
        suggestedName: suggestSvgFileName(state.name, sizePreset),
        type: SVG_FILE_TYPE,
      })
      if (!saved)
        return
      showBanner(`已导出 SVG：${saved.name}`, 'info')
    }
    catch (error) {
      showBanner(`导出 SVG 失败：${errorMessage(error)}`)
    }
  }

  async function handleCopySvg(): Promise<void> {
    try {
      const sizePreset = currentExportSizePreset()
      const svg = exportCompositionSvg(state.document, catalog.registry, { sizePreset })
      await copyTextToClipboard(svg)
      const sizeLabel = sizePreset === 'original'
        ? '原始尺寸'
        : `${sizePreset}px`
      showBanner(`已复制 SVG 源码到剪贴板（${sizeLabel}）`, 'info')
    }
    catch (error) {
      showBanner(`复制 SVG 失败：${errorMessage(error)}`)
    }
  }

  async function handleExportPng(): Promise<void> {
    try {
      const sizePreset = currentExportSizePreset()
      const { blob, pixelSize } = await exportCompositionPng(state.document, catalog.registry, { sizePreset })
      const fileName = suggestPngFileName(state.name, sizePreset)
      downloadBlob(blob, fileName)
      showBanner(`已导出 PNG：${fileName}（${pixelSize.width}×${pixelSize.height}）`, 'info')
    }
    catch (error) {
      showBanner(`导出 PNG 失败：${errorMessage(error)}`)
    }
  }

  async function handleCopyPng(): Promise<void> {
    try {
      const sizePreset = currentExportSizePreset()
      const { blob, pixelSize } = await exportCompositionPng(state.document, catalog.registry, { sizePreset })
      await copyBlobToClipboard(blob, 'image/png')
      showBanner(`已复制 PNG 到剪贴板（${pixelSize.width}×${pixelSize.height}）`, 'info')
    }
    catch (error) {
      showBanner(`复制 PNG 失败：${errorMessage(error)}`)
    }
  }

  function selectedLayerBoxes(): ArrangeBox[] {
    const boxes: ArrangeBox[] = []
    for (const layerId of state.selectedIds) {
      const box = layerCanvasBBox(viewportSvg, state.document, layerId)
      if (box) {
        boxes.push({
          id: layerId,
          ...box,
        })
      }
    }
    return boxes
  }

  function applyAlign(mode: AlignMode): void {
    const boxes = selectedLayerBoxes()
    if (boxes.length < 2)
      return
    const offsets = alignBoxes(boxes, mode)
    state.applyLayerOffsets(offsets)
  }

  function applyDistribute(axis: DistributeAxis): void {
    const boxes = selectedLayerBoxes()
    if (boxes.length < 3)
      return
    const offsets = distributeBoxes(boxes, axis)
    state.applyLayerOffsets(offsets)
  }

  function runBoolean(operation: BooleanOperation): void {
    try {
      const layerId = state.booleanSelected(operation, catalog.registry)
      if (!layerId) {
        showBanner('无法计算布尔运算：请选择至少两个包含闭合路径的图层，且结果非空（描边图层请先使用「轮廓化」）')
        return
      }
      forgetSnapshot(layerId)
    }
    catch (error) {
      showBanner(`布尔运算失败：${errorMessage(error)}`)
    }
  }

  function runOutline(): void {
    if (state.selectedIds.length === 0) {
      showBanner('请选择包含描边的图标或内联图层')
      return
    }
    try {
      const layerIds = state.outlineSelected(catalog.registry)
      if (!layerIds || layerIds.length === 0) {
        showBanner('无法轮廓化：选中图层没有可展开的描边（或已锁定 / 仅包含分组）')
        return
      }
      for (const layerId of layerIds)
        forgetSnapshot(layerId)
      showBanner(`已轮廓化 ${layerIds.length} 个图层`, 'info')
    }
    catch (error) {
      showBanner(`轮廓化失败：${errorMessage(error)}`)
    }
  }

  // --- Event wiring ---

  expressionActions.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest<HTMLElement>('button[data-expression-action]')
    const action = button?.getAttribute('data-expression-action')
    if (action === 'apply')
      void handleExpressionApply()
    else if (action === 'copy')
      void handleExpressionCopy()
    else if (action === 'share')
      void handleExpressionShare()
    else if (action === 'derived')
      void handleSaveDerived()
  })
  derivedIoActions.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest<HTMLElement>('button[data-derived-action]')
    const action = button?.getAttribute('data-derived-action')
    if (action === 'export-manifest')
      handleExportDerivedManifest()
    else if (action === 'export-namespace')
      handleExportDerivedNamespace()
    else if (action === 'import')
      void handleImportDerived()
  })
  expressionInput.addEventListener('input', () => {
    if (!expressionError.hidden)
      showExpressionError(null)
  })
  expressionInput.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      void handleExpressionApply()
    }
  })

  namespaceSelect.addEventListener('change', () => {
    renderIconGrid()
  })

  searchInput.addEventListener('input', () => {
    renderIconGrid()
  })

  iconGrid.addEventListener('click', (event) => {
    const item = (event.target as Element | null)?.closest('.icon-item')
    const reference = item?.getAttribute('data-reference')
    if (!reference)
      return
    hideComposeTooltip()
    addIconAtCenter(reference)
  })
  iconGrid.addEventListener('scroll', hideComposeTooltip, { passive: true })

  iconGrid.addEventListener('dragstart', (event) => {
    const item = (event.target as Element | null)?.closest('.icon-item')
    const reference = item?.getAttribute('data-reference')
    if (!reference || !event.dataTransfer)
      return
    event.dataTransfer.setData(REFERENCE_MIME, reference)
    event.dataTransfer.setData('text/plain', reference)
    event.dataTransfer.effectAllowed = 'copy'
  })

  canvasStage.addEventListener('dragover', (event) => {
    event.preventDefault()
    if (event.dataTransfer)
      event.dataTransfer.dropEffect = 'copy'
  })

  canvasStage.addEventListener('drop', (event) => {
    event.preventDefault()
    const reference = event.dataTransfer?.getData(REFERENCE_MIME) || event.dataTransfer?.getData('text/plain') || ''
    if (!reference)
      return
    const entry = catalog.getIcon(reference)
    const point = clientToCanvas(event.clientX, event.clientY)
    if (!entry || !point)
      return
    hideBanner()
    try {
      const layerId = state.addIcon(reference, {
        x: round(point.x - entry.width / 2, 3),
        y: round(point.y - entry.height / 2, 3),
      })
      forgetSnapshot(layerId)
      renderStatePanels()
    }
    catch (error) {
      showBanner(`无法添加图标：${errorMessage(error)}`)
    }
  })

  canvasStage.addEventListener('pointerdown', (event) => {
    const target = event.target as Element | null
    if (event.button === 1) {
      startCanvasPan(event)
      return
    }
    const transformHandle = target?.closest<HTMLElement>('[data-transform-handle]')
    if (transformHandle && event.button === 0) {
      const mode = transformHandle.getAttribute('data-transform-handle')
      if (mode === 'scale' || mode === 'rotate')
        startTransformHandleDrag(event, mode)
      return
    }
    const layerElement = target?.closest('[data-layer-id]')
    const dragElement = target?.closest('[data-drag-layer-id]')
    const layerId = layerElement?.getAttribute('data-layer-id') ?? dragElement?.getAttribute('data-drag-layer-id')
    const additive = event.shiftKey || event.metaKey || event.ctrlKey
    if (!layerId) {
      if (!additive)
        state.select(null)
      if (event.button === 0)
        startCanvasPan(event)
      return
    }
    if (state.isLayerLocked(layerId))
      return
    if (additive) {
      state.select(layerId, { additive: true })
      return
    }
    const collapseOnClick = state.selectedIds.length > 1 && state.isSelected(layerId)
    if (!state.isSelected(layerId))
      state.select(layerId)
    if (event.button === 0)
      startLayerDrag(event, layerId, { collapseOnClick })
  })

  canvasStage.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey)
      return
    event.preventDefault()
    const point = clientToCanvas(event.clientX, event.clientY)
    if (!point)
      return
    const factor = Math.exp(-event.deltaY * 0.0015)
    zoomViewAtAnchor(factor, point)
  }, { passive: false })

  viewControls.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest('button[data-view-action]')
    const action = button?.getAttribute('data-view-action')
    switch (action) {
      case 'zoom-in':
        zoomViewAtAnchor(VIEW_ZOOM_STEP)
        break
      case 'zoom-out':
        zoomViewAtAnchor(1 / VIEW_ZOOM_STEP)
        break
      case 'fit':
        resetCanvasView()
        break
      case 'toggle-snap':
        snapEnabled = !snapEnabled
        updateViewControls()
        break
      case 'toggle-grid':
        canvasPrefs = {
          ...canvasPrefs,
          showGrid: !canvasPrefs.showGrid,
        }
        updateViewControls()
        renderCanvas()
        persistCanvasPrefs()
        break
      case 'toggle-keylines':
        canvasPrefs = {
          ...canvasPrefs,
          showKeylines: !canvasPrefs.showKeylines,
        }
        updateViewControls()
        renderCanvas()
        persistCanvasPrefs()
        break
    }
  })

  layerList.addEventListener('click', (event) => {
    const target = event.target as Element | null
    const toggle = target?.closest<HTMLButtonElement>('button[data-layer-toggle]')
    if (toggle) {
      const layerId = toggle.getAttribute('data-layer-id')
      const kind = toggle.getAttribute('data-layer-toggle')
      const layer = layerId
        ? findLayer(state.document, layerId)
        : undefined
      if (layer && kind === 'visible')
        state.updateLayerProperties(layer.id, { visible: !layer.visible })
      else if (layer && kind === 'locked')
        state.updateLayerProperties(layer.id, { locked: !layer.locked })
      return
    }
    const row = target?.closest('.layer-row')
    const layerId = row?.getAttribute('data-layer-id')
    if (!layerId)
      return
    const additive = event.shiftKey || event.metaKey || event.ctrlKey
    state.select(layerId, { additive })
  })

  layerList.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ')
      return
    if ((event.target as Element | null)?.closest('button'))
      return
    const row = (event.target as Element | null)?.closest('.layer-row')
    const layerId = row?.getAttribute('data-layer-id')
    if (layerId) {
      event.preventDefault()
      state.select(layerId)
    }
  })

  layerProperties.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement | null
    const field = input?.getAttribute('data-layer-field')
    const layer = state.selectedLayer
    if (!input || !layer || !field)
      return
    if (field === 'name') {
      if (!state.updateSelectedLayerProperties({ name: input.value }))
        input.value = layer.name
    }
    else if (field === 'opacity') {
      const value = Number(input.value)
      if (!state.updateSelectedLayerProperties({ opacity: value }))
        input.value = formatNumber(layer.opacity, 3)
    }
    else if (field === 'visible') {
      state.updateSelectedLayerProperties({ visible: input.checked })
    }
    else if (field === 'locked') {
      state.updateSelectedLayerProperties({ locked: input.checked })
    }
  })

  transformControls.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement | null
    const field = input?.getAttribute('data-field')
    if (input && (field === 'x' || field === 'y' || field === 'scaleX' || field === 'scaleY' || field === 'rotation'))
      updateSelectedField(field, input.value)
  })

  transformActions.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest('button[data-action]')
    const action = button?.getAttribute('data-action')
    switch (action) {
      case 'rotate-left':
        state.rotateSelectedBy(-90)
        break
      case 'rotate-right':
        state.rotateSelectedBy(90)
        break
      case 'flip-h':
        state.flipSelected('horizontal')
        break
      case 'flip-v':
        state.flipSelected('vertical')
        break
      case 'duplicate': {
        const duplicatedId = state.duplicateSelected()
        if (duplicatedId) {
          forgetSnapshot(duplicatedId)
          renderStatePanels()
        }
        break
      }
      case 'outline-selected':
        runOutline()
        break
      case 'ungroup':
        if (!state.ungroupSelected())
          showBanner('请选择一个分组图层以取消分组')
        break
      case 'delete-selected':
        requestDeleteSelected()
        break
    }
  })

  multiActions.addEventListener('click', (event) => {
    const target = event.target as Element | null
    const button = target?.closest<HTMLElement>('button[data-align], button[data-distribute], button[data-action]')
    if (!button)
      return
    const align = button.getAttribute('data-align')
    if (align === 'left' || align === 'center-x' || align === 'right' || align === 'top' || align === 'middle' || align === 'bottom') {
      applyAlign(align)
      return
    }
    const distribute = button.getAttribute('data-distribute')
    if (distribute === 'horizontal' || distribute === 'vertical') {
      applyDistribute(distribute)
      return
    }
    const action = button.getAttribute('data-action')
    if (action === 'group') {
      if (!state.groupSelected())
        showBanner('请选择同一层级的至少两个图层以分组')
      return
    }
    if (action === 'boolean-union')
      runBoolean('union')
    else if (action === 'boolean-subtract')
      runBoolean('subtract')
    else if (action === 'boolean-intersect')
      runBoolean('intersect')
  })

  layerActions.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest<HTMLElement>('button[data-layer-action]')
    const action = button?.getAttribute('data-layer-action')
    if (action === 'up' || action === 'down' || action === 'top' || action === 'bottom')
      state.reorderSelected(action)
  })

  inspectorToggleButton.addEventListener('click', () => {
    const collapsed = workspace.classList.toggle('is-inspector-collapsed')
    inspectorToggleButton.setAttribute('aria-pressed', String(!collapsed))
  })

  undoButton.addEventListener('click', () => {
    state.undo()
  })

  redoButton.addEventListener('click', () => {
    state.redo()
  })

  openButton.addEventListener('click', () => {
    void handleOpen()
  })
  saveButton.addEventListener('click', () => {
    void handleSave()
  })
  exportButton.addEventListener('click', () => {
    void handleExportSvg()
  })
  copyButton.addEventListener('click', () => {
    void handleCopySvg()
  })
  exportPngButton.addEventListener('click', () => {
    void handleExportPng()
  })
  copyPngButton.addEventListener('click', () => {
    void handleCopyPng()
  })

  referenceBar.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest('[data-action="refresh-references"]')
    if (button)
      handleRefreshReferences()
  })

  nameInput.addEventListener('input', () => {
    state.setName(nameInput.value)
  })
  nameInput.addEventListener('change', () => {
    const normalized = normalizeCompositionName(nameInput.value)
    state.setName(normalized)
    nameInput.value = state.name
  })

  const commitCanvasSize = (): void => {
    const width = Number(canvasWidthInput.value)
    const height = Number(canvasHeightInput.value)
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      renderStatePanels()
      return
    }
    view = createComposeView()
    state.setCanvasSize(width, height)
  }
  canvasWidthInput.addEventListener('change', commitCanvasSize)
  canvasHeightInput.addEventListener('change', commitCanvasSize)

  window.addEventListener('keydown', (event) => {
    if (shortcutDialog.open) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeShortcuts()
      }
      return
    }
    if (confirmDialog.open)
      return
    if (!keylineMenu.hidden && event.key === 'Escape') {
      event.preventDefault()
      setKeylineMenuOpen(false)
      keylineMenuTrigger.focus()
      return
    }
    const target = event.target as HTMLElement | null
    const isEditing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
    if (!isEditing && event.key === '?' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault()
      openShortcuts()
      return
    }
    const mod = event.metaKey || event.ctrlKey
    if (mod && event.key.toLowerCase() === 's') {
      event.preventDefault()
      void handleSave()
      return
    }
    if (mod && event.key.toLowerCase() === 'o') {
      event.preventDefault()
      void handleOpen()
      return
    }
    if (isEditing)
      return
    if (mod && (event.key === '+' || event.key === '=')) {
      event.preventDefault()
      zoomViewAtAnchor(VIEW_ZOOM_STEP)
      return
    }
    if (mod && (event.key === '-' || event.key === '_')) {
      event.preventDefault()
      zoomViewAtAnchor(1 / VIEW_ZOOM_STEP)
      return
    }
    if (mod && event.key === '0') {
      event.preventDefault()
      resetCanvasView()
      return
    }
    if (mod && event.key.toLowerCase() === 'd') {
      event.preventDefault()
      const duplicatedId = state.duplicateSelected()
      if (duplicatedId) {
        forgetSnapshot(duplicatedId)
        renderStatePanels()
      }
      return
    }
    if (mod && event.key.toLowerCase() === 'g') {
      event.preventDefault()
      if (event.shiftKey) {
        if (!state.ungroupSelected())
          showBanner('请选择一个分组图层以取消分组')
      }
      else if (!state.groupSelected()) {
        showBanner('请选择同一层级的至少两个图层以分组')
      }
      return
    }
    if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      if (event.shiftKey)
        state.redo()
      else
        state.undo()
      return
    }
    if (mod && event.key.toLowerCase() === 'y') {
      event.preventDefault()
      state.redo()
      return
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (state.selectedId) {
        event.preventDefault()
        requestDeleteSelected()
      }
      return
    }
    if (event.key === 'Escape') {
      state.select(null)
      return
    }
    const step = event.shiftKey
      ? 10
      : 1
    if (state.selectedId && event.key === 'ArrowLeft' && !mod) {
      event.preventDefault()
      state.moveSelectedBy(-step, 0)
    }
    else if (state.selectedId && event.key === 'ArrowRight' && !mod) {
      event.preventDefault()
      state.moveSelectedBy(step, 0)
    }
    else if (state.selectedId && event.key === 'ArrowUp' && !mod) {
      event.preventDefault()
      state.moveSelectedBy(0, -step)
    }
    else if (state.selectedId && event.key === 'ArrowDown' && !mod) {
      event.preventDefault()
      state.moveSelectedBy(0, step)
    }
  })

  const resizeObserver = new ResizeObserver(() => {
    refreshCanvasView()
  })
  resizeObserver.observe(canvasStage)

  state.subscribe(renderStatePanels)
  const launch = parseComposeLaunch(window.location.search)
  const namespaces = catalog.listNamespaces()
  renderNamespaceOptions()
  if (launch.namespace && namespaces.some(namespace => namespace.prefix === launch.namespace))
    namespaceSelect.value = launch.namespace
  renderIconGrid()
  if (!launch.expression)
    syncExpressionFromDocument(true)
  renderStatePanels()
  if (launch.expression) {
    applyExpressionText(launch.expression)
  }
  else if (launch.reference) {
    const entry = catalog.getIcon(launch.reference)
    if (!entry) {
      showBanner(`无法从链接添加图标：未找到 ${launch.reference}`)
    }
    else {
      if (namespaces.some(namespace => namespace.prefix === entry.prefix)) {
        namespaceSelect.value = entry.prefix
        renderIconGrid()
      }
      addIconAtCenter(launch.reference)
    }
  }
  applyTheme()

  return { state }
}

function queryElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element)
    throw new Error(`Missing element ${selector}`)
  return element
}

function createSvgElement<K extends keyof SVGElementTagNameMap>(name: K): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NS, name)
}

function setSvgRect(rect: SVGRectElement, x: number, y: number, width: number, height: number): void {
  rect.setAttribute('x', String(x))
  rect.setAttribute('y', String(y))
  rect.setAttribute('width', String(width))
  rect.setAttribute('height', String(height))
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function issueClassOf(status: string): string {
  return status === 'changed'
    ? ' changed'
    : ' missing'
}

function formatNumber(value: number, digits = 4): string {
  const normalized = Object.is(value, -0)
    ? 0
    : value
  return String(Number(normalized.toFixed(digits)))
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
