import type {
  FindRelatedOptions,
  RelatedIcon,
  RelationIndex,
  RelationKind,
  RelationMode,
} from '@iconsome/iconify/relation-types'
import { countRowBits, decodeVisualRows, visualDiceSimilarity } from '@iconsome/iconify/relation-visual'

const STYLE_MODIFIERS = new Set([
  'alt',
  'filled',
  'monochrome',
  'mono',
  'outline',
  'outlined',
  'regular',
  'rounded',
  'sharp',
  'solid',
])

const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['add', 'plus', 'create', 'new'],
  [
    'remove',
    'minus',
    'delete',
    'trash',
    'bin',
  ],
  ['close', 'cancel', 'dismiss', 'clear'],
  [
    'check',
    'checkmark',
    'tick',
    'confirm',
    'done',
    'valid',
    'validation',
    'approved',
  ],
  [
    'search',
    'find',
    'magnify',
    'magnifier',
  ],
  [
    'user',
    'person',
    'account',
    'profile',
    'avatar',
  ],
  [
    'settings',
    'gear',
    'cog',
    'configure',
    'configuration',
  ],
  ['home', 'house'],
  ['mail', 'email', 'envelope'],
  ['edit', 'pencil', 'write'],
  ['warning', 'caution', 'alert'],
  [
    'error',
    'danger',
    'critical',
    'failure',
  ],
  [
    'information',
    'info',
    'help',
    'question',
  ],
  ['arrow', 'chevron', 'caret'],
  ['image', 'picture', 'photo'],
  ['file', 'document', 'doc'],
  ['folder', 'directory'],
  ['lock', 'secure', 'security'],
  ['unlock', 'unlocked'],
  ['show', 'visible', 'eye', 'view'],
  ['hide', 'hidden'],
  ['refresh', 'reload', 'sync', 'restart'],
  ['copy', 'duplicate', 'clone'],
  ['link', 'chain', 'url'],
  ['calendar', 'date'],
  ['time', 'clock', 'schedule'],
  ['chart', 'graph', 'analytics'],
  ['notification', 'bell'],
  ['play', 'resume'],
  ['undo', 'back', 'return'],
  ['redo', 'forward'],
  ['menu', 'hamburger'],
]

const SYNONYM_MAP = new Map<string, string>()
for (const group of SYNONYM_GROUPS) {
  const canonical = group[0]!
  for (const word of group)
    SYNONYM_MAP.set(word, canonical)
}

const NAME_TOKEN_WEIGHT = 1.5
const KEYWORD_TOKEN_WEIGHT = 0.8
const DEFAULT_MIN_SEMANTIC = 0.24
const DEFAULT_MIN_VISUAL = 0.48

interface SemanticVector {
  weights: Map<string, number>
  norm: number
}

interface VisualVector {
  rows: Uint16Array
  pop: number
}

function stemToken(token: string): string {
  let value = token
  if (value === 'email' || value === 'emails')
    value = 'mail'
  if (value.startsWith('un') && value.length >= 5 && value !== 'union' && value !== 'unique' && value !== 'under')
    value = value.slice(2)
  if (value.length <= 3)
    return value
  if (value.endsWith('ies') && value.length >= 5)
    return `${value.slice(0, -3)}y`
  if (value.endsWith('ing') && value.length >= 6)
    value = value.slice(0, -3)
  else if (value.endsWith('ed') && value.length >= 5)
    value = value.slice(0, -2)
  else if (value.endsWith('es') && value.length >= 5)
    value = value.slice(0, -2)
  else if (value.endsWith('s') && !value.endsWith('ss') && value.length >= 4)
    value = value.slice(0, -1)
  return value
}

export function canonicalRelationToken(rawToken: string): string {
  const lower = rawToken.trim().toLowerCase()
  if (lower === '')
    return ''
  const stemmed = stemToken(lower)
  return SYNONYM_MAP.get(stemmed) ?? SYNONYM_MAP.get(lower) ?? stemmed
}

function splitTokens(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map(token => token.trim())
    .filter(token => token.length >= 2)
}

/** Tokenizes an icon name into canonical semantic tokens, dropping style modifiers. */
export function tokenizeRelationName(name: string): string[] {
  const withoutPrefix = name.includes(':')
    ? name.slice(name.lastIndexOf(':') + 1)
    : name
  const result = new Set<string>()
  for (const token of splitTokens(withoutPrefix)) {
    if (STYLE_MODIFIERS.has(token))
      continue
    const canonical = canonicalRelationToken(token)
    if (canonical.length >= 2)
      result.add(canonical)
  }
  return [...result]
}

/** Tokenizes metadata keywords into canonical semantic tokens. */
export function tokenizeRelationKeywords(keywords: readonly string[]): string[] {
  const result = new Set<string>()
  for (const keyword of keywords) {
    for (const token of splitTokens(keyword)) {
      if (STYLE_MODIFIERS.has(token))
        continue
      const canonical = canonicalRelationToken(token)
      if (canonical.length >= 2)
        result.add(canonical)
    }
  }
  return [...result]
}

function compareStrings(a: string, b: string): number {
  return a === b
    ? 0
    : a < b
      ? -1
      : 1
}

function classifyKind(semantic: number, visual: number): RelationKind {
  if (semantic >= 0.45 && visual >= 0.56)
    return 'both'
  return semantic >= visual
    ? 'semantic'
    : 'visual'
}

/** Semantic + visual relation engine over a precomputed namespace relation index. */
export class RelationEngine {
  readonly prefix: string
  readonly glyphNames: readonly string[]
  readonly aliases: ReadonlyMap<string, string>
  private readonly semanticVectors = new Map<string, SemanticVector>()
  private readonly visualVectors = new Map<string, VisualVector>()
  private readonly cache = new Map<string, RelatedIcon[]>()

  constructor(index: RelationIndex) {
    this.prefix = index.prefix
    this.glyphNames = Object.keys(index.glyphs).sort(compareStrings)
    this.aliases = new Map(Object.entries(index.aliases ?? {}))
    const tokenWeights = new Map<string, Map<string, number>>()
    const documentFrequency = new Map<string, number>()

    for (const name of this.glyphNames) {
      const descriptor = index.glyphs[name]!
      const weights = new Map<string, number>()
      for (const token of tokenizeRelationName(name))
        weights.set(token, NAME_TOKEN_WEIGHT)
      for (const token of tokenizeRelationKeywords(descriptor.keywords)) {
        if (!weights.has(token))
          weights.set(token, KEYWORD_TOKEN_WEIGHT)
      }
      tokenWeights.set(name, weights)
      for (const token of new Set(weights.keys()))
        documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1)

      try {
        const rows = decodeVisualRows(descriptor.visual)
        this.visualVectors.set(name, {
          rows,
          pop: countRowBits(rows),
        })
      }
      catch {
        this.visualVectors.set(name, {
          rows: new Uint16Array(16),
          pop: 0,
        })
      }
    }

    const total = Math.max(1, this.glyphNames.length)
    for (const name of this.glyphNames) {
      const baseWeights = tokenWeights.get(name)!
      const weighted = new Map<string, number>()
      let norm = 0
      for (const [token, base] of baseWeights) {
        const frequency = documentFrequency.get(token) ?? 1
        const weight = base * Math.log(1 + total / (1 + frequency))
        weighted.set(token, weight)
        norm += weight * weight
      }
      this.semanticVectors.set(name, {
        weights: weighted,
        norm: Math.sqrt(norm),
      })
    }
  }

  resolveGlyphName(input: string): string | null {
    const trimmed = input.trim()
    if (trimmed === '')
      return null
    const separator = trimmed.indexOf(':')
    let name: string
    if (separator >= 0) {
      const prefix = trimmed.slice(0, separator)
      if (prefix !== this.prefix)
        return null
      name = trimmed.slice(separator + 1)
    }
    else {
      name = trimmed
    }
    const resolved = this.aliases.get(name) ?? name
    return this.semanticVectors.has(resolved)
      ? resolved
      : null
  }

  semanticSimilarity(queryName: string, candidateName: string): number {
    const query = this.semanticVectors.get(queryName)
    const candidate = this.semanticVectors.get(candidateName)
    if (!query || !candidate || query.norm === 0 || candidate.norm === 0)
      return 0
    let dot = 0
    for (const [token, weight] of query.weights) {
      const other = candidate.weights.get(token)
      if (other !== undefined)
        dot += weight * other
    }
    return Math.max(0, Math.min(1, dot / (query.norm * candidate.norm)))
  }

  visualSimilarity(queryName: string, candidateName: string): number {
    const query = this.visualVectors.get(queryName)
    const candidate = this.visualVectors.get(candidateName)
    if (!query || !candidate)
      return 0
    return visualDiceSimilarity(query.rows, query.pop, candidate.rows, candidate.pop)
  }

  findRelated(input: string, options: FindRelatedOptions = {}): RelatedIcon[] {
    const queryName = this.resolveGlyphName(input)
    if (!queryName)
      return []
    const limit = Math.max(0, options.limit ?? 20)
    if (limit === 0)
      return []
    const mode: RelationMode = options.mode ?? 'all'
    const minSemantic = options.minSemanticScore ?? (mode === 'visual'
      ? 0
      : DEFAULT_MIN_SEMANTIC)
    const minVisual = options.minVisualScore ?? (mode === 'semantic'
      ? 1.1
      : DEFAULT_MIN_VISUAL)
    const cacheKey = options.filterNames
      ? null
      : `${queryName}|${mode}|${limit}|${minSemantic}|${minVisual}`
    if (cacheKey) {
      const cached = this.cache.get(cacheKey)
      if (cached)
        return cached
    }
    const results: RelatedIcon[] = []
    for (const candidate of this.glyphNames) {
      if (candidate === queryName)
        continue
      if (options.filterNames && !options.filterNames.has(candidate))
        continue
      const semantic = mode === 'visual'
        ? 0
        : this.semanticSimilarity(queryName, candidate)
      const visual = mode === 'semantic'
        ? 0
        : this.visualSimilarity(queryName, candidate)
      const semanticQualified = semantic >= minSemantic
      const visualQualified = visual >= minVisual
      if (!semanticQualified && !visualQualified)
        continue
      let score = 0
      if (mode === 'semantic') {
        score = semantic
      }
      else if (mode === 'visual') {
        score = visual
      }
      else {
        score = (semanticQualified
          ? semantic * 0.65
          : 0) + (visualQualified
          ? visual * 0.35
          : 0)
      }
      results.push({
        name: candidate,
        reference: `${this.prefix}:${candidate}`,
        score,
        semanticScore: semantic,
        visualScore: visual,
        kind: mode === 'semantic'
          ? 'semantic'
          : mode === 'visual'
            ? 'visual'
            : classifyKind(semantic, visual),
      })
    }
    if (results.length === 0 && mode !== 'semantic' && options.minSemanticScore === undefined && options.minVisualScore === undefined) {
      const fallback: RelatedIcon[] = []
      for (const candidate of this.glyphNames) {
        if (candidate === queryName)
          continue
        if (options.filterNames && !options.filterNames.has(candidate))
          continue
        const visual = this.visualSimilarity(queryName, candidate)
        if (visual <= 0.02)
          continue
        fallback.push({
          name: candidate,
          reference: `${this.prefix}:${candidate}`,
          score: mode === 'visual'
            ? visual
            : visual * 0.35,
          semanticScore: 0,
          visualScore: visual,
          kind: 'visual',
        })
      }
      fallback.sort((a, b) => b.visualScore - a.visualScore || compareStrings(a.name, b.name))
      const limitedFallback = fallback.slice(0, limit)
      if (cacheKey)
        this.cache.set(cacheKey, limitedFallback)
      return limitedFallback
    }
    results.sort((a, b) => b.score - a.score || compareStrings(a.name, b.name))
    const limited = results.slice(0, limit)
    if (cacheKey)
      this.cache.set(cacheKey, limited)
    return limited
  }
}

export function createRelationEngine(index: RelationIndex): RelationEngine {
  return new RelationEngine(index)
}
