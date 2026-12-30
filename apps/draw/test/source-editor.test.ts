import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAttribute, getRootElement } from '@iconsome/svg'
import { parseSvgSource, serializeSvgSource } from '../src/source-editor.ts'
import { createNewWorkspaceState, loadWorkspaceSvg } from '../src/workspace.ts'

test('parses edited SVG source into a canonical draw document', () => {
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
  assert.equal(serializeSvgSource(loadWorkspaceSvg(serializeSvgSource({
    document: parsed.document,
    fileName: 'edited.svg',
    dirty: false,
  }), 'edited.svg')).includes('M2 2 L30 30'), true)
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

test('serializes the current workspace as editable canonical source', () => {
  const state = createNewWorkspaceState()
  const source = serializeSvgSource(state)
  assert.ok(source.includes('<svg'))
  assert.ok(source.includes('viewBox="0 0 24 24"'))
  assert.equal(parseSvgSource(source, state.fileName).ok, true)
})
