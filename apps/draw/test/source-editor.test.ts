import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAttribute, getRootElement } from '@iconsome/svg'
import { formatSvgDocument, highlightSvgSource, parseSvgSource, serializeSvgSource } from '../src/source-editor.ts'
import { createNewWorkspaceState, loadWorkspaceSvg } from '../src/workspace.ts'

test('parses edited SVG source into a canonical draw document and formatted source', () => {
  const parsed = parseSvgSource(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M2 2 L30 30" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    'edited.svg',
  )
  assert.equal(parsed.ok, true)
  if (!parsed.ok)
    return
  const root = getRootElement(parsed.document)
  assert.equal(getAttribute(root, 'viewBox'), '0 0 32 32')
  assert.equal(root.children.length, 1)
  assert.equal(parsed.formatted.includes('\n  <path '), true)
  assert.equal(parsed.formatted.endsWith('</svg>'), true)
  const reparsed = parseSvgSource(parsed.formatted, 'edited.svg')
  assert.equal(reparsed.ok, true)
})

test('reports SVG source errors without throwing', () => {
  const invalid = parseSvgSource('<svg><path></svg>', 'broken.svg')
  assert.equal(invalid.ok, false)
  if (!invalid.ok)
    assert.ok(invalid.error.length > 0)

  const unsupported = parseSvgSource('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text>hi</text></svg>', 'text.svg')
  assert.equal(unsupported.ok, false)
  if (!unsupported.ok)
    assert.match(unsupported.error, /SVG 规范化失败/)
})

test('serializes the current workspace as formatted editable source', () => {
  const state = createNewWorkspaceState()
  const source = serializeSvgSource(state)
  assert.ok(source.includes('<svg'))
  assert.ok(source.includes('viewBox="0 0 24 24"'))
  assert.equal(parseSvgSource(source, state.fileName).ok, true)

  const loaded = loadWorkspaceSvg(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2 H22 V22 H2 Z" fill="currentColor"/><path d="M6 6 H18 V18 H6 Z" fill="currentColor"/></svg>',
    'two.svg',
  )
  const formatted = serializeSvgSource(loaded)
  assert.equal(formatted.split('\n').length, 4)
  assert.match(formatted, /\n {2}<path d="M2 2 H22 V22 H2 Z" fill="currentColor"\/>/)
  assert.match(formatted, /\n {2}<path d="M6 6 H18 V18 H6 Z" fill="currentColor"\/>/)
  assert.equal(formatSvgDocument(loaded.document), formatted)
})

test('highlights SVG tags, attributes, values, punctuation and comments safely', () => {
  const html = highlightSvgSource('<!-- c -->\n<svg viewBox="0 0 24 24"><path d="M0 0" fill="currentColor"/></svg>')
  assert.ok(html.includes('class="source-tok-comment"'))
  assert.ok(html.includes('&lt;!-- c --&gt;'))
  assert.ok(html.includes('class="source-tok-tag"'))
  assert.ok(html.includes('>svg<'))
  assert.ok(html.includes('class="source-tok-attr"'))
  assert.ok(html.includes('>viewBox<'))
  assert.ok(html.includes('class="source-tok-string"'))
  assert.ok(html.includes('>"0 0 24 24"<'))
  assert.ok(html.includes('class="source-tok-punct"'))
  assert.equal(html.includes('<script>'), false)
  const escaped = highlightSvgSource('<svg><path d="1 < 2 &amp; 3"/></svg>')
  assert.ok(escaped.includes('1 &lt; 2 &amp;amp; 3'))
  assert.equal(escaped.includes('<path'), false)
})
