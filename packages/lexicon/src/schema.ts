export const LEXICON_FILENAME = 'lexicon.json' as const
export const LEXICON_PACKAGE_NAME = '@iconsome/lexicon' as const

export const LEXICON_ROLES = [
  'semantic',
  'radical',
  'marker',
  'component',
  'action',
  'object',
  'symbol',
] as const

export const LEXICON_ANCHORS = [
  'center',
  'top-left',
  'top',
  'top-right',
  'right',
  'bottom-right',
  'bottom',
  'bottom-left',
  'left',
] as const

export type LexiconRole = typeof LEXICON_ROLES[number]
export type LexiconAnchor = typeof LEXICON_ANCHORS[number]

export const LEXICON_PREFIX_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
export const LEXICON_GLYPH_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const LEXICON_SENSE_ID_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/
export const LEXICON_LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/
export const LEXICON_REFERENCE_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/

export interface LexiconSense {
  /** Stable semantic identifier, e.g. `emotion.love` / `ui.favorite`. */
  id: string
  /** Localized labels keyed by locale (`zh`, `en`, `zh-CN`, ...). */
  labels: Record<string, string>
  description?: string
  roles?: LexiconRole[]
  tags?: string[]
  /** Related sense IDs or `prefix:name` glyph references. */
  related?: string[]
}

export interface LexiconGlyph {
  senses: LexiconSense[]
  roles?: LexiconRole[]
  anchors?: LexiconAnchor[]
  related?: string[]
}

/** Optional semantic sidecar for `sets/<prefix>/lexicon.json` (Iconify JSON stays unchanged). */
export interface NamespaceLexicon {
  prefix: string
  version?: string
  glyphs: Record<string, LexiconGlyph>
}

export function isLexiconRole(value: unknown): value is LexiconRole {
  return typeof value === 'string' && (LEXICON_ROLES as readonly string[]).includes(value)
}

export function isLexiconAnchor(value: unknown): value is LexiconAnchor {
  return typeof value === 'string' && (LEXICON_ANCHORS as readonly string[]).includes(value)
}
