import { SVG_PACKAGE_NAME } from '@iconsome/svg'

export const DRAW_APP_NAME = '@iconsome/draw' as const
export const DRAW_DEPENDS_ON = [SVG_PACKAGE_NAME] as const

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
  serializeRootElement,
  serializeWorkspace,
  summarizeDocument,
  SVG_NAMESPACE,
  updateWorkspaceDocument,
} from './workspace.ts'
export type { DocumentSummary, DrawWorkspaceState, ViewBox } from './workspace.ts'
