import type { SvgDocument } from '@iconsome/svg'
import type { DrawWorkspaceState } from './workspace.ts'
import { loadWorkspaceSvg, serializeWorkspace } from './workspace.ts'

export type SvgSourceParseResult
  = | { ok: true, document: SvgDocument }
    | { ok: false, error: string }

/** Parses edited SVG source into a canonical draw document without mutating workspace state. */
export function parseSvgSource(source: string, fileName: string): SvgSourceParseResult {
  try {
    return {
      ok: true,
      document: loadWorkspaceSvg(source, fileName).document,
    }
  }
  catch (error) {
    return {
      ok: false,
      error: error instanceof Error
        ? error.message
        : String(error),
    }
  }
}

/** Serializes the current draw document as canonical editable SVG source. */
export function serializeSvgSource(state: DrawWorkspaceState): string {
  return serializeWorkspace(state)
}
