import type { SvgDocument } from '@iconsome/svg'
import { normalizeSvg, serializeSvg } from '@iconsome/svg'
import { normalizeFileName } from './workspace.ts'

export interface SvgExport {
  fileName: string
  content: string
  mimeType: 'image/svg+xml'
}

export function buildSvgExportContent(document: SvgDocument): string {
  const normalized = normalizeSvg(document, { ensureSvgNamespace: true })
  const content = serializeSvg(normalized)
  return content.endsWith('\n')
    ? content
    : `${content}\n`
}

export function buildSvgExport(document: SvgDocument, fileName: string): SvgExport {
  return {
    fileName: normalizeFileName(fileName),
    content: buildSvgExportContent(document),
    mimeType: 'image/svg+xml',
  }
}
