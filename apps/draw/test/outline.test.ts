import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAttribute, getRootElement, parseSvg } from '@iconsome/svg'
import { buildSvgExportAnalysis } from '../src/export-analysis.ts'
import { buildSvgExportContent } from '../src/export.ts'
import { outlineDocumentStrokes, outlineElements } from '../src/outline.ts'

const SOURCE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path id="line" d="M4 12 H20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path id="solid" d="M0 0 H10 V10 H0 Z" fill="currentColor"/><path id="mixed" d="M2 2 H8 V8 H2 Z" fill="#2563eb" stroke="#2563eb" stroke-width="2"/></svg>'

test('outlines selected stroked path elements in place', () => {
  const doc = parseSvg(SOURCE)
  const result = outlineElements(doc, [
    [0],
    [1],
  ])
  assert.ok(result)
  assert.equal(result.outlinedCount, 1)
  const root = getRootElement(result.document)
  const line = root.children[0]!
  assert.ok(line.type === 'element')
  assert.equal(getAttribute(line, 'fill'), 'currentColor')
  assert.equal(getAttribute(line, 'stroke'), undefined)
  assert.equal(getAttribute(line, 'stroke-width'), undefined)
  assert.equal(getAttribute(line, 'stroke-linecap'), undefined)
  assert.ok(getAttribute(line, 'd')?.endsWith(' Z'))
  const solid = root.children[1]!
  assert.ok(solid.type === 'element')
  assert.equal(getAttribute(solid, 'd'), 'M0 0 H10 V10 H0 Z')
  assert.equal(getAttribute(solid, 'fill'), 'currentColor')

  assert.equal(outlineElements(doc, [
    [1],
  ]), null)
  assert.equal(outlineElements(doc, []), null)
})

test('outlines document stroked paths for export without mutating the source', () => {
  const doc = parseSvg(SOURCE)
  const result = outlineDocumentStrokes(doc)
  assert.equal(result.changed, true)
  const root = getRootElement(result.document)
  const mixed = root.children[2]!
  assert.ok(mixed.type === 'element')
  assert.equal(getAttribute(mixed, 'stroke'), undefined)
  assert.equal(getAttribute(mixed, 'fill'), '#2563eb')
  assert.equal(outlineDocumentStrokes(result.document).changed, false)

  const original = getRootElement(doc).children[0]!
  assert.ok(original.type === 'element')
  assert.equal(getAttribute(original, 'stroke'), 'currentColor')

  const defaultExport = buildSvgExportContent(doc)
  assert.ok(defaultExport.includes('stroke="currentColor"'))
  const outlinedExport = buildSvgExportContent(doc, { outlineStrokes: true })
  assert.equal(outlinedExport.includes('stroke='), false)
  assert.ok(outlinedExport.includes('fill="currentColor"'))

  const analysis = buildSvgExportAnalysis(doc, 'line-icon.svg', {
    mode: 'canonical',
    outlineStrokes: true,
  })
  assert.equal(analysis.content.includes('stroke='), false)
  assert.ok(analysis.metrics.paths.after >= 1)
  assert.ok(analysis.metrics.rawBytes.after > 0)
})
