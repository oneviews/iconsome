import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { normalizeIconSvg } from '../packages/iconify/src/normalize.ts'
import { parsePathData, parsePathStructure, rewindPathToNonzero, serializePathData } from '../packages/svg/src/index.ts'

const sourceIconsPath = process.argv[2]
const sourceMetadataPath = process.argv[3]
const category = process.argv[4] ?? 'Actions'
const setsRoot = resolve(process.argv[5] ?? 'sets')
if (!sourceIconsPath || !sourceMetadataPath) {
  console.error('用法：node scripts/import-material-symbols.mjs <icons.json> <metadata.json> [category=Actions] [setsRoot=sets]')
  process.exit(2)
}

const MATERIAL_PREFIX = 'msl-'
const SOURCE_FAMILY = 'material-symbols-light'
const TARGET_PREFIX = 'one'
const STYLE_SUFFIXES = [
  ['-outline-rounded', 'Outline Rounded'],
  ['-outline-sharp', 'Outline Sharp'],
  ['-outline', 'Outline'],
  ['-rounded', 'Rounded'],
  ['-sharp', 'Sharp'],
]

function styleOf(name) {
  for (const [suffix, style] of STYLE_SUFFIXES) {
    if (name.endsWith(suffix))
      return style
  }
  return 'Regular'
}

function closeAndRewindPath(d) {
  const commands = parsePathData(d)
  const subpaths = parsePathStructure(commands).subpaths
  for (let index = subpaths.length - 1; index >= 0; index--) {
    const subpath = subpaths[index]
    if (subpath.closed)
      continue
    const end = index + 1 < subpaths.length
      ? subpaths[index + 1].startCommandIndex
      : commands.length
    commands.splice(end, 0, { type: 'Z' })
  }
  return rewindPathToNonzero(serializePathData(commands))
}

function normalizeMaterialBody(body) {
  const wrapped = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`
  const normalized = normalizeIconSvg(wrapped)
  const paths = [...normalized.body.matchAll(/<path\b[^>]*\bd="([^"]*)"/g)].map(match => match[1])
  if (paths.length === 0)
    throw new Error('Material icon body has no path')
  const normalizedPaths = paths.map(d => closeAndRewindPath(d))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${normalizedPaths.map(d => `<path d="${d}" fill="currentColor"/>`).join('')}</svg>\n`
  normalizeIconSvg(svg)
  return svg
}

const sourceIcons = JSON.parse(readFileSync(resolve(sourceIconsPath), 'utf8'))
const sourceMetadata = JSON.parse(readFileSync(resolve(sourceMetadataPath), 'utf8'))
const categoryNames = sourceMetadata.categories?.[category]
if (!Array.isArray(categoryNames) || categoryNames.length === 0)
  throw new Error(`source metadata missing category: ${category}`)

const targetDirectory = join(setsRoot, TARGET_PREFIX)
const manifestPath = join(targetDirectory, 'iconify.json')
const iconsDirectory = join(targetDirectory, 'icons')
const glyphsPath = join(targetDirectory, 'glyphs.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
if (manifest.prefix !== TARGET_PREFIX)
  throw new Error(`unexpected target prefix: ${manifest.prefix}`)
mkdirSync(iconsDirectory, { recursive: true })

const selectedNames = [...new Set(categoryNames)].sort()
const selectedSet = new Set(selectedNames)
for (const name of selectedNames) {
  if (!sourceIcons.icons?.[name])
    throw new Error(`missing source icon: ${name}`)
}

const existingIconNames = new Set(Object.keys(manifest.icons ?? {}).filter(name => !name.startsWith(MATERIAL_PREFIX)))
const existingAliasNames = new Set(Object.keys(manifest.aliases ?? {}).filter(name => !name.startsWith(MATERIAL_PREFIX)))
const existingNames = new Set([...existingIconNames, ...existingAliasNames])

function migratedName(name) {
  return `${MATERIAL_PREFIX}${name}`
}

const sourceAliases = []
for (const [aliasName, alias] of Object.entries(sourceIcons.aliases ?? {})) {
  const parent = typeof alias === 'string' ? alias : alias?.parent
  if (!selectedSet.has(parent))
    continue
  sourceAliases.push([aliasName, alias])
}
sourceAliases.sort(([a], [b]) => a.localeCompare(b))

const migratedNames = new Set(selectedNames.map(migratedName))
const aliasNames = new Set(sourceAliases.map(([aliasName]) => migratedName(aliasName)))
for (const name of [...migratedNames, ...aliasNames]) {
  if (existingNames.has(name))
    throw new Error(`name collision with existing one namespace: ${name}`)
}
for (const name of aliasNames) {
  if (migratedNames.has(name))
    throw new Error(`alias conflicts with migrated icon: ${name}`)
}

const aliasesByParent = new Map()
const nextAliases = { ...(manifest.aliases ?? {}) }
for (const key of Object.keys(nextAliases)) {
  if (key.startsWith(MATERIAL_PREFIX))
    delete nextAliases[key]
}
for (const [aliasName, alias] of sourceAliases) {
  const parent = typeof alias === 'string' ? alias : alias.parent
  const targetName = migratedName(aliasName)
  const targetParent = migratedName(parent)
  nextAliases[targetName] = typeof alias === 'string'
    ? { parent: targetParent }
    : { ...alias, parent: targetParent }
  const list = aliasesByParent.get(targetParent) ?? []
  list.push(targetName)
  aliasesByParent.set(targetParent, list)
}

let imported = 0
for (const name of selectedNames) {
  const targetName = migratedName(name)
  const svg = normalizeMaterialBody(sourceIcons.icons[name].body)
  writeFileSync(join(iconsDirectory, `${targetName}.svg`), svg)
  imported++
}

manifest.aliases = nextAliases
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

const glyphsDocument = existsSync(glyphsPath)
  ? JSON.parse(readFileSync(glyphsPath, 'utf8'))
  : {
      format: 'iconsome-glyph-metadata',
      formatVersion: 1,
      prefix: TARGET_PREFIX,
      glyphs: {},
    }
if (glyphsDocument.format !== 'iconsome-glyph-metadata' || glyphsDocument.formatVersion !== 1 || glyphsDocument.prefix !== TARGET_PREFIX)
  throw new Error('existing glyphs.json has an unsupported format')
const glyphs = {}
for (const name of existingIconNames) {
  const existing = glyphsDocument.glyphs?.[name]
  glyphs[name] = existing ?? {
    source: 'icons-assets',
    sourceName: name,
    family: TARGET_PREFIX,
    category: 'General',
    style: 'Regular',
    lineWidth: 1,
    license: 'Unspecified',
  }
}
for (const name of selectedNames) {
  const targetName = migratedName(name)
  const aliases = (aliasesByParent.get(targetName) ?? []).sort()
  glyphs[targetName] = {
    source: SOURCE_FAMILY,
    sourceName: name,
    family: SOURCE_FAMILY,
    category,
    style: styleOf(name),
    lineWidth: 1,
    license: 'Apache-2.0',
    ...(aliases.length > 0
      ? { aliases }
      : {}),
  }
}
const sortedGlyphs = Object.fromEntries(Object.entries(glyphs).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(glyphsPath, `${JSON.stringify({
  format: 'iconsome-glyph-metadata',
  formatVersion: 1,
  prefix: TARGET_PREFIX,
  glyphs: sortedGlyphs,
}, null, 2)}\n`)

console.log(`imported ${imported} ${category} icons + ${sourceAliases.length} aliases as ${MATERIAL_PREFIX}* into sets/${TARGET_PREFIX}`)
console.log(`glyphs metadata: ${Object.keys(sortedGlyphs).length} canonical icons`)
console.log(`source: ${sourceIcons.prefix ?? SOURCE_FAMILY} ${sourceIcons.info?.version ?? ''}`.trim())
