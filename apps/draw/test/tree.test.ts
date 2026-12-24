import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getRootElement, parseSvg } from '@iconsome/svg'
import {
  elementPathId,
  findElementByPath,
  getElementBBoxInRoot,
  parseElementPathId,
  pruneSelection,
  resolveDocumentViewBox,
  toggleElementSelection,
  updateElementsAttributes,
} from '../src/index.ts'

function assertClose(actual: number, expected: number, epsilon = 1e-9): void {
  assert.ok(Math.abs(actual - expected) <= epsilon, `expected ${actual} to be close to ${expected}`)
}

test('element path ids round-trip', () => {
  assert.equal(elementPathId([0, 2, 1]), '0.2.1')
  assert.deepEqual(parseElementPathId('0.2.1'), [0, 2, 1])
  assert.deepEqual(parseElementPathId('3'), [3])
  assert.equal(parseElementPathId(''), null)
  assert.equal(parseElementPathId('1..2'), null)
  assert.equal(parseElementPathId('-1'), null)
  assert.equal(parseElementPathId('a.b'), null)
})

test('findElementByPath locates nested elements', () => {
  const root = getRootElement(parseSvg('<svg><g><path id="p" d="M0 0"/><circle id="c" r="1"/></g><rect id="r"/></svg>'))
  const path = findElementByPath(root, [0, 1])
  assert.ok(path && path.name === 'circle')
  assert.equal(findElementByPath(root, [0, 9]), null)
  assert.equal(findElementByPath(root, []), null)
})

test('toggleElementSelection replaces or toggles depending on additive flag', () => {
  assert.deepEqual(toggleElementSelection([], 'a', false), ['a'])
  assert.deepEqual(toggleElementSelection(['a'], 'b', false), ['b'])
  assert.deepEqual(toggleElementSelection(['a'], 'a', false), ['a'])
  assert.deepEqual(toggleElementSelection(['a'], 'b', true), ['a', 'b'])
  assert.deepEqual(toggleElementSelection(['a', 'b'], 'a', true), ['b'])
  const original = ['a']
  toggleElementSelection(original, 'b', true)
  assert.deepEqual(original, ['a'])
})

test('pruneSelection keeps only available ids', () => {
  const available = new Set(['a', 'c'])
  assert.deepEqual(pruneSelection(['a', 'b', 'c'], available), ['a', 'c'])
  assert.deepEqual(pruneSelection([], available), [])
})

test('getElementBBoxInRoot applies ancestor and own transforms', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><g transform="translate(10 0)"><rect id="r" x="0" y="0" width="5" height="5" transform="scale(2)"/></g></svg>')
  const root = getRootElement(doc)
  const rect = findElementByPath(root, [0, 0])
  assert.ok(rect)
  assert.equal(rect.name, 'rect')

  const bbox = getElementBBoxInRoot(root, rect, [0, 0], doc)
  assert.ok(bbox)
  assertClose(bbox.x, 10)
  assertClose(bbox.y, 0)
  assertClose(bbox.width, 10)
  assertClose(bbox.height, 10)
})

test('getElementBBoxInRoot includes root and nested transforms', () => {
  const doc = parseSvg('<svg transform="translate(1 2)"><g transform="scale(2)"><g transform="translate(3 4)"><rect width="5" height="5"/></g></g></svg>')
  const root = getRootElement(doc)
  const rect = findElementByPath(root, [0, 0, 0])
  assert.ok(rect)

  const bbox = getElementBBoxInRoot(root, rect, [0, 0, 0], doc)
  assert.ok(bbox)
  assertClose(bbox.x, (3 * 2) + 1)
  assertClose(bbox.y, (4 * 2) + 2)
  assertClose(bbox.width, 10)
  assertClose(bbox.height, 10)
})

test('getElementBBoxInRoot returns null for elements without geometry or invalid transforms', () => {
  const doc = parseSvg('<svg><g id="empty"></g><path d="M0 0"/></svg>')
  const root = getRootElement(doc)
  const empty = findElementByPath(root, [0])
  const path = findElementByPath(root, [1])
  assert.ok(empty && path)
  assert.equal(getElementBBoxInRoot(root, empty, [0], doc), null)
  assert.ok(getElementBBoxInRoot(root, path, [1], doc))

  const broken = parseSvg('<svg><g transform="translate(]"><path d="M0 0"/></g></svg>')
  const brokenRoot = getRootElement(broken)
  const nested = findElementByPath(brokenRoot, [0, 0])
  assert.ok(nested)
  assert.equal(getElementBBoxInRoot(brokenRoot, nested, [0, 0], broken), null)
})

test('resolveDocumentViewBox falls back to width/height then 24x24', () => {
  assert.deepEqual(resolveDocumentViewBox(parseSvg('<svg viewBox="-2 -3 10 20"/>')), {
    minX: -2,
    minY: -3,
    width: 10,
    height: 20,
  })
  assert.deepEqual(resolveDocumentViewBox(parseSvg('<svg width="48" height="32"/>')), {
    minX: 0,
    minY: 0,
    width: 48,
    height: 32,
  })
  assert.deepEqual(resolveDocumentViewBox(parseSvg('<svg/>')), {
    minX: 0,
    minY: 0,
    width: 24,
    height: 24,
  })
})

test('updateElementsAttributes updates, adds and removes attributes across multiple elements', () => {
  const doc = parseSvg('<svg><g fill="red"><path fill="red" d="M0 0"/><circle stroke="blue" fill="red"/></g><rect fill="red"/></svg>')
  const updated = updateElementsAttributes(doc, [
    [0, 0],
    [0, 1],
    [1],
  ], {
    fill: '#ffffff',
    stroke: null,
    opacity: '0.5',
  })
  const root = getRootElement(updated)
  const group = root.children[0]
  assert.ok(group && group.type === 'element')
  assert.equal(group.attributes[0]?.value, 'red')
  const path = group.children[0]
  const circle = group.children[1]
  const rect = root.children[1]
  assert.ok(path && path.type === 'element')
  assert.ok(circle && circle.type === 'element')
  assert.ok(rect && rect.type === 'element')

  assert.deepEqual(path.attributes.map(attr => [attr.name, attr.value]), [
    ['fill', '#ffffff'],
    ['d', 'M0 0'],
    ['opacity', '0.5'],
  ])
  assert.deepEqual(circle.attributes.map(attr => [attr.name, attr.value]), [
    ['fill', '#ffffff'],
    ['opacity', '0.5'],
  ])
  assert.deepEqual(rect.attributes.map(attr => [attr.name, attr.value]), [
    ['fill', '#ffffff'],
    ['opacity', '0.5'],
  ])

  const originalRoot = getRootElement(doc)
  const originalPath = originalRoot.children[0]?.type === 'element'
    ? originalRoot.children[0].children[0]
    : null
  assert.ok(originalPath && originalPath.type === 'element')
  assert.equal(originalPath.attributes[0]?.value, 'red')
  assert.equal(originalPath.attributes.length, 2)
})
