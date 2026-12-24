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

test('buildSvgExportContent preserves existing xmlns, prolog and child content', () => {
  const source = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">\n  <circle cx="12" cy="12" r="6" fill="#2563eb"/>\n</svg>'
  const content = buildSvgExportContent(parseSvg(source))
  assert.ok(content.startsWith('<?xml version="1.0" encoding="UTF-8"?>'))
  assert.ok(content.includes('<circle cx="12" cy="12" r="6" fill="#2563eb"/>'))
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
