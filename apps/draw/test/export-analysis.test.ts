import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAttribute, getRootElement, parseSvg } from '@iconsome/svg'
import {
  buildExportReference,
  buildPathExportSnippet,
  buildSvgExportAnalysis,
  measureSvgExportGzip,
  utf8ByteLength,
} from '../src/export-analysis.ts'
import { buildSvgExportContent } from '../src/export.ts'

test('canonical analysis matches canonical export content and reports identical metrics', () => {
  const doc = parseSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">\n  <!-- note -->\n  <path d="M2 2 H 22 V 22 H 2 Z" fill="none" stroke="currentColor"/>\n</svg>')
  const analysis = buildSvgExportAnalysis(doc, 'heart.svg', {
    mode: 'canonical',
    sizePreset: '48',
    fitContent: false,
  })
  assert.equal(analysis.content, buildSvgExportContent(doc, { sizePreset: '48', optimize: true }))
  assert.deepEqual(analysis.metrics.paths, { before: 1, after: 1 })
  assert.deepEqual(analysis.metrics.commands, { before: 5, after: 5 })
  assert.deepEqual(analysis.metrics.decimals, { before: 0, after: 0 })
  assert.deepEqual(analysis.metrics.rawBytes.before, analysis.metrics.rawBytes.after)
  assert.equal(analysis.metrics.rawBytes.after, utf8ByteLength(analysis.content))
  assert.equal(analysis.metrics.bodyRawBytes.after, utf8ByteLength(analysis.body))
})

test('delivery analysis quantizes precision, merges same-style paths and builds Iconify payload', () => {
  const doc = parseSvg([
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">',
    '<path d="M0.12345 0.98765 L10.55555 0.44444 L10.22222 10.88888 L0.66666 10.33333 Z" fill="none" stroke="currentColor"/>',
    '<path d="M12.11111 12.99999 L20.55555 12.44444 L20.22222 20.77777" fill="none" stroke="currentColor"/>',
    '</svg>',
  ].join(''))
  const analysis = buildSvgExportAnalysis(doc, 'icon.svg', {
    mode: 'delivery',
    precision: 2,
    tolerance: 0,
    mergeSameStyle: true,
  })
  assert.equal(analysis.mode, 'delivery')
  assert.equal(analysis.metrics.paths.before, 2)
  assert.equal(analysis.metrics.paths.after, 1)
  assert.ok(analysis.metrics.commands.after <= analysis.metrics.commands.before)
  assert.ok(analysis.metrics.decimals.before >= 4)
  assert.ok(analysis.metrics.decimals.after <= 2)
  assert.ok(analysis.metrics.rawBytes.after < analysis.metrics.rawBytes.before)
  assert.equal(analysis.paths.length, 1)
  assert.match(analysis.paths[0]!.d, /M\.12 \.99/)
  assert.match(analysis.paths[0]!.d, /M12\.11 13/)
  assert.equal(analysis.paths[0]!.markup.startsWith('<path '), true)
  assert.equal((analysis.body.match(/<path /g) ?? []).length, 1)
  assert.equal(analysis.reference, 'custom:icon')
  assert.equal(analysis.iconifyAddCommand, 'pnpm iconify add custom icon icon.svg')
  const icon = JSON.parse(analysis.iconifyJson) as { body: string, width: number, height: number }
  assert.equal(icon.body, analysis.body)
  assert.equal(icon.width, 24)
  assert.equal(icon.height, 24)
})

test('delivery respects mergeSameStyle=false and different styles', () => {
  const sameStyle = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0H4" stroke="currentColor"/><path d="M6 0H10" stroke="currentColor"/></svg>')
  const unmerged = buildSvgExportAnalysis(sameStyle, 'a.svg', { mode: 'delivery', mergeSameStyle: false })
  assert.equal(unmerged.metrics.paths.after, 2)
  const merged = buildSvgExportAnalysis(sameStyle, 'a.svg', { mode: 'delivery', mergeSameStyle: true })
  assert.equal(merged.metrics.paths.after, 1)
  const different = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0H4" stroke="currentColor"/><path d="M6 0H10" fill="currentColor"/></svg>')
  const separate = buildSvgExportAnalysis(different, 'a.svg', { mode: 'delivery', mergeSameStyle: true })
  assert.equal(separate.metrics.paths.after, 2)
})

test('delivery applies RDP tolerance and keeps zero tolerance exact', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0L2 0.2L4 0L6 0.2L8 0L10 0" fill="none" stroke="currentColor"/></svg>')
  const simplified = buildSvgExportAnalysis(doc, 'line.svg', { mode: 'delivery', precision: 2, tolerance: 0.5 })
  const exact = buildSvgExportAnalysis(doc, 'line.svg', { mode: 'delivery', precision: 2, tolerance: 0 })
  assert.ok(simplified.metrics.commands.after < exact.metrics.commands.after)
  assert.ok(simplified.metrics.commands.after < simplified.metrics.commands.before)
})

test('Iconify payload translates non-zero viewBox origin and uses viewBox dimensions', () => {
  const doc = parseSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 4 16 16"><path d="M5 5H19V19H5Z" fill="currentColor"/></svg>')
  const analysis = buildSvgExportAnalysis(doc, 'box.svg', { mode: 'delivery', precision: 2, tolerance: 0 })
  const icon = JSON.parse(analysis.iconifyJson) as { body: string, width: number, height: number }
  assert.equal(icon.width, 16)
  assert.equal(icon.height, 16)
  assert.match(icon.body, /M1 1H15V15H1Z/)
})

test('buildPathExportSnippet supports canonical and delivery modes', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0.0000 0.0000 L10.0000 0.0000" stroke="currentColor"/></svg>')
  const path = getRootElement(doc).children[0]!
  assert.ok(path.type === 'element')
  const canonical = buildPathExportSnippet(path, { mode: 'canonical' })
  assert.equal(canonical.d, 'M0 0 L10 0')
  assert.match(canonical.markup, /stroke="currentColor"/)
  const delivery = buildPathExportSnippet(path, { mode: 'delivery', precision: 2, tolerance: 0 })
  assert.equal(delivery.d, 'M0 0H10')
  assert.ok(delivery.markup.startsWith('<path d="M0 0H10"'))
})

test('measureSvgExportGzip returns real compressed byte counts', async () => {
  const doc = parseSvg(`<svg viewBox="0 0 24 24">${'<path d="M1 1H23V23H1Z" fill="currentColor"/>'.repeat(12)}</svg>`)
  const analysis = buildSvgExportAnalysis(doc, 'dup.svg', { mode: 'delivery', mergeSameStyle: true })
  const gzip = await measureSvgExportGzip(analysis)
  assert.ok(gzip.gzipBytes.before > 0)
  assert.ok(gzip.gzipBytes.after > 0)
  assert.ok(gzip.gzipBytes.after < gzip.gzipBytes.before)
  assert.ok(gzip.bodyGzipBytes.after > 0)
})

test('buildExportReference sanitizes file names and preserves source prefixes', () => {
  assert.deepEqual(buildExportReference('heart.svg', 'interface'), {
    prefix: 'interface',
    name: 'heart',
    reference: 'interface:heart',
  })
  assert.deepEqual(buildExportReference('My Icon (1).SVG', null), {
    prefix: 'custom',
    name: 'my-icon-1',
    reference: 'custom:my-icon-1',
  })
  assert.equal(buildExportReference('', 'bad prefix').reference, 'custom:icon')
})

test('analysis validates delivery precision and tolerance', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0H4"/></svg>')
  assert.throws(() => buildSvgExportAnalysis(doc, 'a.svg', { mode: 'delivery', precision: 1.5 }), /导出精度/)
  assert.throws(() => buildSvgExportAnalysis(doc, 'a.svg', { mode: 'delivery', tolerance: -1 }), /RDP 容差/)
  assert.equal(getAttribute(getRootElement(parseSvg(buildSvgExportAnalysis(doc, 'a.svg').content)), 'viewBox'), '0 0 24 24')
})
