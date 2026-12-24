import { SVG_PACKAGE_NAME } from '@iconsome/svg'

export const DRAW_APP_NAME = '@iconsome/draw' as const
export const DRAW_DEPENDS_ON = [SVG_PACKAGE_NAME] as const

export {
  elementPathId,
  findElementByPath,
  getElementBBoxInRoot,
  parseElementPathId,
  pruneSelection,
  toggleElementSelection,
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
