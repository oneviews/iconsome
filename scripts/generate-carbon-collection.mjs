import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const metadataPath = resolve(process.argv[2] ?? '')
const manifestPath = resolve(process.argv[3] ?? 'sets/carbon/iconify.json')
const outputPath = resolve(process.argv[4] ?? 'sets/carbon/collection.json')
if (!process.argv[2]) {
  console.error('用法：node scripts/generate-carbon-collection.mjs <@carbon/icons metadata.json> [iconify.json] [out.json]')
  process.exit(2)
}

const metadata = JSON.parse(readFileSync(metadataPath, 'utf8'))
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))

function normalizeName(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const categories = {}
for (const entry of metadata.icons ?? []) {
  const name = normalizeName(entry.name ?? '')
  const icon = manifest.icons?.[name]
  if (!icon || icon.hidden === true)
    continue
  const category = typeof entry.category === 'string' && entry.category.trim() !== ''
    ? entry.category.trim()
    : 'Uncategorized'
  const list = categories[category] ?? []
  list.push(name)
  categories[category] = list
}
for (const list of Object.values(categories))
  list.sort()

const output = {
  format: 'iconsome-collection-metadata',
  formatVersion: 1,
  prefix: manifest.prefix,
  source: {
    name: 'IBM Carbon',
    package: '@carbon/icons',
    version: '11.94.0',
    license: 'Apache-2.0',
    url: 'https://github.com/carbon-design-system/carbon/tree/main/packages/icons',
  },
  categories: Object.fromEntries(Object.entries(categories).sort(([a], [b]) => a.localeCompare(b))),
  variants: [
    { name: 'Regular', default: true },
    { name: 'Filled', suffix: '-filled' },
  ],
}
writeFileSync(outputPath, `${JSON.stringify(output)}\n`)
const total = Object.values(categories).reduce((sum, list) => sum + list.length, 0)
console.log(`generated ${Object.keys(categories).length} categories, ${total} icons -> ${outputPath}`)
