import { SVG_PACKAGE_NAME } from '@iconsome/svg'

export const DRAW_APP_NAME = '@iconsome/draw' as const
export const DRAW_DEPENDS_ON = [SVG_PACKAGE_NAME] as const

export {
  centerContentInDocument,
  cropDocumentToContent,
  updateDocumentDimensions,
} from './document-ops.ts'
export type { DocumentDimensionUpdate } from './document-ops.ts'

export {
  canActivateNodePath,
  nodeModeEntryMessage,
  resolveEscapeAction,
  resolveModeShortcut,
  resolveNodeModeEntry,
} from './edit-mode.ts'
export type { EditMode, EscapeAction, NodeModeEntry, NodeModeEntryReason, NodeModeTarget } from './edit-mode.ts'

export {
  captureMetaByElement,
  cloneSvgElement,
  getElementMeta,
  pruneElementMeta,
  rebuildMetaFromElementMap,
  setElementMeta,
} from './element-meta.ts'
export type { ElementMeta, ElementMetaMap } from './element-meta.ts'
export {
  appendElement,
  constrainShapeDrag,
  createPathElementFromData,
  createShapeElement,
  DEFAULT_DRAW_STYLE_PRESET,
  deleteElements,
  DRAW_STYLE_PRESETS,
  duplicateElements,
  getDrawStyleAttributes,
  moveElementToIndex,
  reorderElements,
  reorderElementsWithPaths,
  SHAPE_TOOLS,
} from './elements.ts'
export type { DrawStylePreset, DrawTool, DuplicateElementsResult, ElementReorderDirection, ShapeDragResult, ShapeDragTool, ShapeStyle } from './elements.ts'

export {
  buildExportReference,
  buildPathExportSnippet,
  buildSvgExportAnalysis,
  measureSvgExportGzip,
  utf8ByteLength,
} from './export-analysis.ts'
export type {
  ExportAnalysisOptions,
  ExportMetricPair,
  ExportMode,
  IconifyIconPayload,
  SvgExportAnalysis,
  SvgExportGzipMetrics,
  SvgExportMetrics,
  SvgExportPathSnippet,
} from './export-analysis.ts'
export { applySvgExportOptions, buildSvgExport, buildSvgExportContent, computeContentBBox, EXPORT_SIZE_PRESETS } from './export.ts'
export type { ExportSizePreset, SvgExport, SvgExportOptions } from './export.ts'
export {
  canRedo,
  canUndo,
  createHistory,
  DEFAULT_HISTORY_LIMIT,
  pushHistory,
  redoHistory,
  replaceHistoryPresent,
  undoHistory,
} from './history.ts'
export type { HistoryState } from './history.ts'
export { filterIconCatalog, namespaceIconPath, namespaceIconReference, parseIconCatalog } from './icon-browser.ts'
export type { NamespaceCatalogEntry } from './icon-browser.ts'

export { computeMaterialKeylines, MATERIAL_KEYLINE_CORNER_RADIUS, MATERIAL_KEYLINE_GRID } from './keylines.ts'
export type { KeylineCircle, KeylineGrid, KeylineLine, KeylineRect, MaterialKeylines } from './keylines.ts'

export { outlineDocumentStrokes, outlineElements } from './outline.ts'
export type { OutlineDocumentResult, OutlineElementsResult } from './outline.ts'

export {
  deletePathNode,
  findInsertableSegment,
  getPathAnchorNodes,
  getPathControlHandles,
  movePathAnchor,
  movePathControl,
  simplifyPathCommands,
  splitPathSegmentAt,
} from './path-edit.ts'
export type { PathAnchorKind, PathAnchorNode, PathControlHandle, PathControlKind } from './path-edit.ts'
export { EDITABLE_PROPERTIES, getCommonPropertyValue, isValidColorValue, validatePropertyValue } from './properties.ts'
export type { CommonPropertyValue, PropertyDefinition, PropertyValidation, SelectOption } from './properties.ts'
export { alignSelection, distributeSelection, getSelectionBBox, setSelectionBBox, transformSelection, transformSelectionMatrix } from './transform.ts'
export type { DrawAlignMode, DrawTransformOperation } from './transform.ts'
export {
  elementPathId,
  findElementByPath,
  getElementBBoxInRoot,
  parseElementPathId,
  pruneSelection,
  toggleElementSelection,
  updateElementsAttributes,
} from './tree.ts'
export type { ElementPath } from './tree.ts'
export {
  clampZoom,
  createViewState,
  DEFAULT_GRID_SIZE,
  DEFAULT_MAJOR_GRID_FACTOR,
  DEFAULT_VIEW_PADDING,
  fitView,
  MAX_ZOOM,
  MIN_ZOOM,
  panView,
  resizeView,
  toggleGridView,
  viewBoxTransform,
  zoomViewAt,
} from './view.ts'
export type { ViewSize, ViewState } from './view.ts'

export {
  BLANK_VIEW_BOX,
  createBlankIconDocument,
  createBlankIconSvg,
  createNewWorkspaceState,
  DEFAULT_FILE_NAME,
  loadWorkspaceSvg,
  markWorkspaceSaved,
  normalizeFileName,
  parseViewBox,
  resolveDocumentViewBox,
  serializeRootElement,
  serializeWorkspace,
  summarizeDocument,
  SVG_NAMESPACE,
  updateWorkspaceDocument,
} from './workspace.ts'
export type { DocumentSummary, DrawWorkspaceState, ViewBox } from './workspace.ts'
