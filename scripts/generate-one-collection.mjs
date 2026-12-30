import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const manifestPath = resolve(process.argv[2] ?? 'sets/one/iconify.json')
const outputPath = resolve(process.argv[3] ?? 'sets/one/collection.json')
const glyphsPath = join(dirname(manifestPath), 'glyphs.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const glyphs = existsSync(glyphsPath)
  ? JSON.parse(readFileSync(glyphsPath, 'utf8')).glyphs ?? {}
  : {}
const visible = Object.entries(manifest.icons ?? {})
  .filter(([, icon]) => !icon || icon.hidden !== true)
  .map(([name]) => name)
const categories = {}
for (const name of visible.sort()) {
  const category = typeof glyphs[name]?.category === 'string' && glyphs[name].category.trim() !== ''
    ? glyphs[name].category.trim()
    : 'General'
  const list = categories[category] ?? []
  list.push(name)
  categories[category] = list
}
const output = {
  format: 'iconsome-collection-metadata',
  formatVersion: 1,
  prefix: manifest.prefix,
  source: {
    name: typeof manifest.info?.name === 'string' && manifest.info.name.trim() !== ''
      ? manifest.info.name.trim()
      : String(manifest.prefix),
  },
  categories: Object.fromEntries(Object.entries(categories).sort(([a], [b]) => a.localeCompare(b))),
  variants: [
    { name: 'Regular', default: true },
    { name: 'Rounded', suffix: '-rounded' },
    { name: 'Sharp', suffix: '-sharp' },
    { name: 'Outline', suffix: '-outline' },
    { name: 'Outline Rounded', suffix: '-outline-rounded' },
    { name: 'Outline Sharp', suffix: '-outline-sharp' },
  ],
}
writeFileSync(outputPath, `${JSON.stringify(output)}\n`)
const total = Object.values(categories).reduce((sum, list) => sum + list.length, 0)
console.log(`generated ${Object.keys(categories).length} categories, ${total} icons -> ${outputPath}`)
