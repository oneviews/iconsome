import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXAMPLE_ICONIFY_JSON } from '@iconsome/iconify/example'
import { getRootElement, parseSvg } from '@iconsome/svg'
import { createEmptyComposition, NamespaceRegistry } from '@iconsome/weave'
import { computeExportRasterSize, suggestPngFileName } from '../src/file.ts'
import { buildCompositionPngSource, exportCompositionPng, PngExportError } from '../src/png-export.ts'
import { ComposeState } from '../src/state.ts'

const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON])

function createSampleState(): ComposeState {
  const state = new ComposeState({ width: 48, height: 48 })
  state.addIcon('example:check', { id: 'check', x: 4, y: 6 })
  return state
}

test('computes PNG raster sizes and file names from export presets', () => {
  assert.deepEqual(computeExportRasterSize(48, 48, 'original'), { width: 48, height: 48 })
  assert.deepEqual(computeExportRasterSize(48, 48, '24'), { width: 24, height: 24 })
  assert.deepEqual(computeExportRasterSize(48, 24, '24'), { width: 24, height: 12 })
  assert.deepEqual(computeExportRasterSize(48, 32, '16'), { width: 16, height: 11 })
  assert.equal(suggestPngFileName('my combo'), 'my combo.png')
  assert.equal(suggestPngFileName('my combo', 'original'), 'my combo.png')
  assert.equal(suggestPngFileName('my combo', '24'), 'my combo-24.png')
})

test('builds PNG export sources with preset pixel size and rejects empty compositions', () => {
  const state = createSampleState()
  const source = buildCompositionPngSource(state.document, registry, { sizePreset: '24' })
  assert.deepEqual(source.pixelSize, { width: 24, height: 24 })
  const root = getRootElement(parseSvg(source.svg))
  assert.equal(root.attributes.find(attribute => attribute.name === 'width')?.value, '24')
  assert.equal(root.attributes.find(attribute => attribute.name === 'height')?.value, '24')
  assert.equal(root.attributes.find(attribute => attribute.name === 'viewBox')?.value, '0 0 48 48')
  assert.equal(source.svg.includes('data-layer-id'), false)

  const empty = createEmptyComposition({ width: 24, height: 24 })
  assert.throws(
    () => buildCompositionPngSource(empty, registry),
    error => error instanceof PngExportError && error.code === 'EMPTY_COMPOSITION',
  )
})

test('rejects PNG export for empty compositions before rasterizing', async () => {
  const empty = createEmptyComposition({ width: 24, height: 24 })
  await assert.rejects(
    exportCompositionPng(empty, registry, { sizePreset: '16' }),
    error => error instanceof PngExportError && error.code === 'EMPTY_COMPOSITION',
  )
})
