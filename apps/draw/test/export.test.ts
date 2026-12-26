import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAttribute, getRootElement, parseSvg } from '@iconsome/svg'
import { buildSvgExport, buildSvgExportContent } from '../src/index.ts'

test('buildSvgExportContent adds xmlns, trailing newline and stays parseable', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z" fill="none"/></svg>')
  const content = buildSvgExportContent(doc)
  assert.ok(content.endsWith('\n'))
  assert.equal(content.endsWith('\n\n'), false)

  const reparsed = parseSvg(content)
  const root = getRootElement(reparsed)
  assert.equal(getAttribute(root, 'xmlns'), 'http://www.w3.org/2000/svg')
  assert.equal(getAttribute(root, 'viewBox'), '0 0 24 24')
  const path = root.children[0]
  assert.ok(path && path.type === 'element')
  assert.equal(path.name, 'path')

  assert.equal(getAttribute(getRootElement(doc), 'xmlns'), undefined)
})

test('buildSvgExportContent canonicalizes shapes to path-only SVG', () => {
  const source = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">\n  <circle cx="12" cy="12" r="6" fill="#2563eb"/>\n</svg>'
  const content = buildSvgExportContent(parseSvg(source))
  assert.ok(content.startsWith('<svg'))
  assert.ok(content.includes('<path '))
  assert.equal(content.includes('<circle'), false)
  assert.ok(content.includes('fill="#2563eb"'))
  assert.doesNotThrow(() => parseSvg(content))
})

test('buildSvgExport returns normalized file name and svg metadata', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>')
  const exported = buildSvgExport(doc, 'folder/star')
  assert.equal(exported.fileName, 'star.svg')
  assert.equal(exported.mimeType, 'image/svg+xml')
  assert.equal(exported.content, buildSvgExportContent(doc))
  assert.equal(buildSvgExport(doc, 'star.SVG').fileName, 'star.SVG')
})

test('applies size presets without changing viewBox or source document', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24" width="24" height="24"><path d="M0 0h24v24H0z"/></svg>')
  const content = buildSvgExportContent(doc, { sizePreset: '64' })
  const root = getRootElement(parseSvg(content))
  assert.equal(getAttribute(root, 'width'), '64')
  assert.equal(getAttribute(root, 'height'), '64')
  assert.equal(getAttribute(root, 'viewBox'), '0 0 24 24')
  // Source document is untouched.
  assert.equal(getAttribute(getRootElement(doc), 'width'), '24')
  assert.equal(getAttribute(getRootElement(doc), 'height'), '24')
})

test('crops the viewBox to content bounds when fitContent is enabled', () => {
  const doc = parseSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><circle cx="12" cy="12" r="6"/></svg>')
  const fitted = parseSvg(buildSvgExportContent(doc, { fitContent: true }))
  const root = getRootElement(fitted)
  const viewBox = (getAttribute(root, 'viewBox') ?? '').split(' ').map(Number)
  assert.ok(Math.abs(viewBox[0]! - 6) < 1e-4)
  assert.ok(Math.abs(viewBox[1]! - 6) < 1e-4)
  assert.ok(Math.abs(viewBox[2]! - 12) < 1e-4)
  assert.ok(Math.abs(viewBox[3]! - 12) < 1e-4)
  assert.equal(getAttribute(root, 'width'), '12')
  assert.equal(getAttribute(root, 'height'), '12')

  const sized = parseSvg(buildSvgExportContent(doc, { fitContent: true, sizePreset: '32' }))
  const sizedRoot = getRootElement(sized)
  assert.equal(getAttribute(sizedRoot, 'width'), '32')
  assert.equal(getAttribute(sizedRoot, 'height'), '32')
  assert.equal(getAttribute(sizedRoot, 'viewBox'), getAttribute(root, 'viewBox'))

  // Empty/defs-only content keeps the original viewBox.
  const empty = parseSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs></defs></svg>')
  assert.equal(getAttribute(getRootElement(parseSvg(buildSvgExportContent(empty, { fitContent: true }))), 'viewBox'), '0 0 24 24')
})

test('optimizes export by dropping comments and sorting canonical attributes', () => {
  const doc = parseSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">\n  <!-- remove me -->\n  <path d="M0 0h24v24H0z" stroke-width="2" fill="none"/>\n</svg>')
  const plain = buildSvgExportContent(doc)
  assert.equal(plain.includes('<!-- remove me -->'), false)
  assert.ok(plain.includes('<path d="M0 0 H24 V24 H0 Z" fill="none" stroke-width="2"/>'))
  const optimized = buildSvgExportContent(doc, { optimize: true })
  assert.equal(optimized.includes('<!-- remove me -->'), false)
  assert.ok(optimized.includes('<path d="M0 0 H24 V24 H0 Z" fill="none" stroke-width="2"/>'))
  assert.doesNotThrow(() => parseSvg(optimized))
})

test('buildSvgExport passes export preset options', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>')
  const exported = buildSvgExport(doc, 'icon.svg', { sizePreset: '48', optimize: true })
  assert.equal(exported.fileName, 'icon.svg')
  assert.ok(exported.content.includes('width="48"'))
  assert.ok(exported.content.includes('height="48"'))
})
