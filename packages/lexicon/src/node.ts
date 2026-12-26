import type { NamespaceLexicon } from './schema.ts'
import type { LexiconValidationIssue, ValidateLexiconOptions } from './validate.ts'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { LEXICON_FILENAME } from './schema.ts'
import { validateNamespaceLexicon } from './validate.ts'

export interface LexiconSetValidationIssue extends LexiconValidationIssue {
  namespace?: string
}

export interface LexiconSetsValidationResult {
  valid: boolean
  issues: LexiconSetValidationIssue[]
  lexicons: NamespaceLexicon[]
}

export class LexiconLoadError extends Error {
  readonly issues: LexiconSetValidationIssue[]

  constructor(message: string, issues: LexiconSetValidationIssue[] = []) {
    super(message)
    this.name = 'LexiconLoadError'
    this.issues = issues
  }
}

/** Reads and validates a single `sets/<prefix>/lexicon.json`; returns null when the sidecar does not exist. */
export function loadNamespaceLexicon(directory: string, options: { displayPath?: string } = {}): NamespaceLexicon | null {
  const resolved = resolve(directory)
  const display = options.displayPath ?? directory
  const file = join(resolved, LEXICON_FILENAME)
  if (!existsSync(file))
    return null
  const result = validateLexiconDirectory(resolved, display)
  if (!result.lexicon) {
    const details = result.issues.map(issue => `${issue.path}: ${issue.message}`).join('; ')
    throw new LexiconLoadError(`语义词典加载失败：${details}`, result.issues)
  }
  return result.lexicon
}

/** Loads all optional `sets/<prefix>/lexicon.json` sidecars and fails on invalid files. */
export function loadSetsLexicons(setsRoot: string, options: { displayPath?: string } = {}): NamespaceLexicon[] {
  const result = validateSetsLexicons(setsRoot, options)
  if (!result.valid) {
    const details = result.issues.map(issue => `${issue.namespace ?? 'sets'}/${issue.path}: ${issue.message}`).join('; ')
    throw new LexiconLoadError(`语义词典校验失败：${details}`, result.issues)
  }
  return result.lexicons
}

export function validateSetsLexicons(setsRoot: string, options: { displayPath?: string } = {}): LexiconSetsValidationResult {
  const resolved = resolve(setsRoot)
  const displayRoot = options.displayPath ?? setsRoot
  const issues: LexiconSetValidationIssue[] = []
  const lexicons: NamespaceLexicon[] = []
  if (!existsSync(resolved) || !statSync(resolved).isDirectory()) {
    issues.push({
      code: 'sets-not-found',
      namespace: displayRoot,
      path: '',
      message: `sets 目录不存在：${displayRoot}`,
    })
    return { valid: false, issues, lexicons }
  }
  const entries = readdirSync(resolved, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules')
    .sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    const directory = join(resolved, entry.name)
    if (!existsSync(join(directory, LEXICON_FILENAME)))
      continue
    const result = validateLexiconDirectory(directory, `${displayRoot}/${entry.name}`)
    if (result.lexicon)
      lexicons.push(result.lexicon)
    issues.push(...result.issues)
  }
  return {
    valid: issues.length === 0,
    issues,
    lexicons,
  }
}

function validateLexiconDirectory(directory: string, display: string): { lexicon: NamespaceLexicon | null, issues: LexiconSetValidationIssue[] } {
  const directoryName = basename(resolve(directory))
  const file = join(directory, LEXICON_FILENAME)
  const issues: LexiconSetValidationIssue[] = []
  let data: unknown
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  }
  catch (error) {
    issues.push({
      code: 'invalid-json',
      namespace: display,
      path: LEXICON_FILENAME,
      message: `无法解析 JSON：${error instanceof Error
        ? error.message
        : String(error)}`,
    })
    return { lexicon: null, issues }
  }
  const validGlyphs = readValidGlyphs(directory)
  const validationOptions: ValidateLexiconOptions = {
    expectedPrefix: directoryName,
    ...(validGlyphs
      ? { validGlyphs }
      : {}),
  }
  const validationIssues = validateNamespaceLexicon(data, validationOptions)
  for (const issue of validationIssues)
    issues.push({ ...issue, namespace: display })
  return {
    lexicon: issues.length === 0
      ? data as NamespaceLexicon
      : null,
    issues,
  }
}

function readValidGlyphs(directory: string): Set<string> | undefined {
  const manifestPath = join(directory, 'iconify.json')
  if (!existsSync(manifestPath))
    return undefined
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { icons?: Record<string, unknown>, aliases?: Record<string, unknown> }
    const names = new Set<string>()
    if (typeof manifest.icons === 'object' && manifest.icons) {
      for (const name of Object.keys(manifest.icons))
        names.add(name)
    }
    if (typeof manifest.aliases === 'object' && manifest.aliases) {
      for (const name of Object.keys(manifest.aliases))
        names.add(name)
    }
    return names
  }
  catch {
    return undefined
  }
}
