import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const metadataPath = resolve(process.argv[2] ?? '')
const manifestPath = resolve(process.argv[3] ?? 'sets/carbon/iconify.json')
const outputPath = resolve(process.argv[4] ?? 'sets/carbon/relations.json')
if (!process.argv[2]) {
  console.error('用法：node scripts/generate-carbon-relations.mjs <@carbon/icons metadata.json> [iconify.json] [out.json]')
  process.exit(2)
}

const metadata = JSON.parse(readFileSync(metadataPath, 'utf8'))
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const iconNames = new Set(Object.keys(manifest.icons))

function normalizeName(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function words(value) {
  return String(value)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(word => word.length >= 2)
}

const keywords = {}
for (const entry of metadata.icons ?? []) {
  const name = normalizeName(entry.name ?? '')
  if (!iconNames.has(name))
    continue
  const tokens = new Set([
    ...words(name),
    ...words(entry.friendlyName ?? ''),
    ...words(entry.category ?? ''),
    ...words(entry.subcategory ?? ''),
  ])
  for (const alias of entry.aliases ?? [])
    for (const token of words(alias))
      tokens.add(token)
  keywords[name] = [...tokens].sort()
}

const output = {
  format: 'iconsome-relation-metadata',
  formatVersion: 1,
  prefix: manifest.prefix,
  source: {
    name: 'IBM Carbon',
    package: '@carbon/icons',
    version: '11.94.0',
    license: 'Apache-2.0',
    url: 'https://github.com/carbon-design-system/carbon/tree/main/packages/icons',
  },
  keywords,
}
writeFileSync(outputPath, `${JSON.stringify(output)}\n`)
console.log(`generated ${Object.keys(keywords).length} relation keyword entries -> ${outputPath}`)
