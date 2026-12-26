import type { LexiconAnchor, LexiconGlyph, LexiconRole, LexiconSense, NamespaceLexicon } from './schema.ts'

export interface GlyphSemantics {
  prefix: string
  glyph: string
  senses: LexiconSense[]
  roles: LexiconRole[]
  anchors: LexiconAnchor[]
  related: string[]
  /** Lowercased search text aggregated from senses, labels, roles, anchors, tags and relations. */
  searchText: string
}

/** Aggregates semantic fields of a glyph for search, display and composition. */
export function glyphSemantics(lexicon: NamespaceLexicon, glyph: string): GlyphSemantics | undefined {
  const entry = lexicon.glyphs[glyph]
  if (!entry)
    return undefined
  return buildSemantics(lexicon.prefix, glyph, entry)
}

export function findGlyphSemantics(lexicons: readonly NamespaceLexicon[], prefix: string, glyph: string): GlyphSemantics | undefined {
  const lexicon = lexicons.find(item => item.prefix === prefix)
  return lexicon
    ? glyphSemantics(lexicon, glyph)
    : undefined
}

/** Resolves `prefix:name` and returns aggregated semantics for that glyph. */
export function semanticsForReference(lexicons: readonly NamespaceLexicon[], reference: string): GlyphSemantics | undefined {
  const parts = reference.split(':')
  if (parts.length !== 2)
    return undefined
  const [prefix, glyph] = parts
  if (!prefix || !glyph)
    return undefined
  return findGlyphSemantics(lexicons, prefix, glyph)
}

export function semanticSearchText(entry: LexiconGlyph | undefined): string {
  if (!entry)
    return ''
  return collectSearchParts(entry).join(' ').toLowerCase()
}

function buildSemantics(prefix: string, glyph: string, entry: LexiconGlyph): GlyphSemantics {
  const roles = dedupe([
    ...(entry.roles ?? []),
    ...entry.senses.flatMap(sense => sense.roles ?? []),
  ])
  const anchors = dedupe(entry.anchors ?? [])
  const related = dedupe([
    ...(entry.related ?? []),
    ...entry.senses.flatMap(sense => sense.related ?? []),
  ])
  return {
    prefix,
    glyph,
    senses: entry.senses,
    roles,
    anchors,
    related,
    searchText: collectSearchParts(entry).join(' ').toLowerCase(),
  }
}

function collectSearchParts(entry: LexiconGlyph): string[] {
  const parts: string[] = []
  if (entry.roles)
    parts.push(...entry.roles)
  if (entry.anchors)
    parts.push(...entry.anchors)
  if (entry.related)
    parts.push(...entry.related)
  for (const sense of entry.senses) {
    parts.push(sense.id)
    parts.push(...Object.values(sense.labels))
    if (sense.description)
      parts.push(sense.description)
    if (sense.roles)
      parts.push(...sense.roles)
    if (sense.tags)
      parts.push(...sense.tags)
    if (sense.related)
      parts.push(...sense.related)
  }
  return parts.filter(part => part.trim() !== '')
}

function dedupe<T>(values: readonly T[]): T[] {
  return [
    ...new Set(values),
  ]
}
