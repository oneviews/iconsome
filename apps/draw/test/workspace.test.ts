import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAttribute, getRootElement, parseSvg, SvgParseError } from '@iconsome/svg'
import {
  createBlankIconSvg,
  createNewWorkspaceState,
  loadWorkspaceSvg,
  markWorkspaceSaved,
  normalizeFileName,
  parseViewBox,
  serializeRootElement,
  serializeWorkspace,
  summarizeDocument,
  updateWorkspaceDocument,
} from '../src/index.ts'

const ICON_SOURCE = `<?xml version="1.0" encoding="UTF-8"?>
<!-- sample icon -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <g fill="none" stroke="currentColor">
    <path d="M4 24h40"/>
    <circle cx="24" cy="24" r="8"/>
  </g>
</svg>
`

test('new workspace starts with a blank 24x24 icon', () => {
  const state = createNewWorkspaceState()
  assert.equal(state.fileName, 'untitled.svg')
  assert.equal(state.dirty, false)

  const root = getRootElement(state.document)
  assert.equal(root.name, 'svg')
  assert.equal(getAttribute(root, 'viewBox'), '0 0 24 24')
  assert.equal(getAttribute(root, 'width'), '24')
  assert.equal(getAttribute(root, 'height'), '24')
  assert.equal(getAttribute(root, 'xmlns'), 'http://www.w3.org/2000/svg')
  assert.equal(root.children.length, 0)

  const svg = serializeWorkspace(state)
  assert.equal(svg, createBlankIconSvg())
  assert.doesNotThrow(() => parseSvg(svg))

  assert.deepEqual(summarizeDocument(state.document), {
    viewBox: '0 0 24 24',
    width: 24,
    height: 24,
    elementCount: 0,
  })
})

test('normalizeFileName adds an .svg extension and drops directories', () => {
  assert.equal(normalizeFileName('logo'), 'logo.svg')
  assert.equal(normalizeFileName('logo.SVG'), 'logo.SVG')
  assert.equal(normalizeFileName('  star  '), 'star.svg')
  assert.equal(normalizeFileName(''), 'untitled.svg')
  assert.equal(normalizeFileName('   '), 'untitled.svg')
  assert.equal(normalizeFileName('~/icons/arrow'), 'arrow.svg')
  assert.equal(normalizeFileName('C:\\icons\\check.svg'), 'check.svg')
})

test('parseViewBox accepts valid values and rejects invalid ones', () => {
  assert.deepEqual(parseViewBox('0 0 24 24'), {
    minX: 0,
    minY: 0,
    width: 24,
    height: 24,
  })
  assert.deepEqual(parseViewBox('-2, -3, 10, 20'), {
    minX: -2,
    minY: -3,
    width: 10,
    height: 20,
  })
  assert.equal(parseViewBox(undefined), null)
  assert.equal(parseViewBox(''), null)
  assert.equal(parseViewBox('0 0 24'), null)
  assert.equal(parseViewBox('0 0 0 24'), null)
  assert.equal(parseViewBox('0 0 -4 4'), null)
  assert.equal(parseViewBox('0 0 a b'), null)
})

test('loads a local SVG and canonicalizes it to path-only markup', () => {
  const state = loadWorkspaceSvg(ICON_SOURCE, 'sample-icon')
  assert.equal(state.fileName, 'sample-icon.svg')
  assert.equal(state.dirty, false)
  const serialized = serializeWorkspace(state)
  assert.ok(serialized.includes('<path '))
  assert.equal(serialized.includes('<g'), false)
  assert.equal(serialized.includes('<circle'), false)
  assert.deepEqual(summarizeDocument(state.document), {
    viewBox: '0 0 48 48',
    width: 48,
    height: 48,
    elementCount: 2,
  })
})

test('rejects SVG features outside the path-only subset', () => {
  assert.throws(
    () => loadWorkspaceSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text x="1" y="2">hi</text></svg>', 'text.svg'),
    /SVG 规范化失败/,
  )
  assert.throws(
    () => loadWorkspaceSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0" fill="url(#grad)"/></svg>', 'grad.svg'),
    /SVG 规范化失败/,
  )
})

test('rejects invalid XML and non-svg roots', () => {
  assert.throws(() => loadWorkspaceSvg('<svg><g></svg>', 'broken.svg'), SvgParseError)
  assert.throws(() => loadWorkspaceSvg('<g id="not-svg"/>', 'other.svg'), /<svg>/)
})

test('tracks unsaved changes and saved file names', () => {
  const state = loadWorkspaceSvg(ICON_SOURCE, 'sample.svg')
  const changed = updateWorkspaceDocument(state, state.document)
  assert.equal(changed.dirty, true)
  assert.equal(changed.fileName, 'sample.svg')
  assert.equal(state.dirty, false)

  const saved = markWorkspaceSaved(changed, 'folder/final-name')
  assert.equal(saved.dirty, false)
  assert.equal(saved.fileName, 'final-name.svg')
  assert.equal(markWorkspaceSaved(changed).fileName, 'sample.svg')
})

test('summarizeDocument reads dimensions and counts descendant elements', () => {
  const doc = parseSvg('<svg viewBox="0 0 32 16"><g><path d="M0 0"/><circle cx="1" cy="1" r="1"/></g><!-- comment --><text>hi</text></svg>')
  assert.deepEqual(summarizeDocument(doc), {
    viewBox: '0 0 32 16',
    width: 32,
    height: 16,
    elementCount: 4,
  })

  const sized = parseSvg('<svg viewBox="0 0 24 24" width="48px" height="32"><path d="M0 0"/></svg>')
  assert.equal(summarizeDocument(sized).width, 48)
  assert.equal(summarizeDocument(sized).height, 32)
})

test('serializeRootElement omits prolog nodes', () => {
  const doc = parseSvg('<?xml version="1.0"?><!DOCTYPE svg><svg viewBox="0 0 24 24"><path d="M0 0"/></svg>')
  assert.equal(serializeRootElement(doc), '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>')
})
