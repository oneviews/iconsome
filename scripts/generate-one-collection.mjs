import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const manifestPath = resolve(process.argv[2] ?? 'sets/one/iconify.json')
const outputPath = resolve(process.argv[3] ?? 'sets/one/collection.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const icons = Object.entries(manifest.icons ?? {})
  .filter(([, icon]) => !icon || icon.hidden !== true)
  .map(([name]) => name)
  .sort()
const category = typeof manifest.info?.category === 'string' && manifest.info.category.trim() !== ''
  ? manifest.info.category.trim()
  : 'General'
const output = {
  format: 'iconsome-collection-metadata',
  formatVersion: 1,
  prefix: manifest.prefix,
  source: {
    name: typeof manifest.info?.name === 'string' && manifest.info.name.trim() !== ''
      ? manifest.info.name.trim()
      : String(manifest.prefix),
  },
  categories: {
    [category]: icons,
  },
  variants: [
    { name: 'Regular', default: true },
  ],
}
writeFileSync(outputPath, `${JSON.stringify(output)}\n`)
console.log(`generated 1 category (${category}), ${icons.length} icons -> ${outputPath}`)
