import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAttribute, getRootElement, parseSvg } from '@iconsome/svg'
import {
  appendElement,
  constrainShapeDrag,
  createPathElementFromData,
  createShapeElement,
  deleteElements,
  DRAW_STYLE_PRESETS,
  duplicateElements,
  getDrawStyleAttributes,
  moveElementToIndex,
  reorderElements,
} from '../src/elements.ts'
import { findElementByPath, getElementBBoxInRoot } from '../src/tree.ts'

test('constrains shape drags for squares, circles and 45° lines', () => {
  assert.deepEqual(constrainShapeDrag('rect', { x: 2, y: 3 }, { x: 10, y: 6 }, false), {
    start: { x: 2, y: 3 },
    end: { x: 10, y: 6 },
  })
  assert.deepEqual(constrainShapeDrag('rect', { x: 2, y: 3 }, { x: 10, y: 6 }, true), {
    start: { x: 2, y: 3 },
    end: { x: 10, y: 11 },
  })
  const upLeft = constrainShapeDrag('ellipse', { x: 10, y: 10 }, { x: 2, y: 4 }, true)
  assert.deepEqual(upLeft.end, { x: 2, y: 2 })

  const line = constrainShapeDrag('line', { x: 0, y: 0 }, { x: 10, y: 4 }, true)
  assert.ok(Math.abs(line.end.x - Math.hypot(10, 4)) < 1e-6)
  assert.ok(Math.abs(line.end.y) < 1e-6)

  const diagonal = constrainShapeDrag('line', { x: 0, y: 0 }, { x: 5, y: 4.5 }, true)
  const dx = diagonal.end.x
  const dy = diagonal.end.y
  assert.ok(Math.abs(Math.abs(dx) - Math.abs(dy)) < 1e-6)
})

test('creates canonical path elements for rect, circle/ellipse and line', () => {
  const rect = createShapeElement('rect', { x: 2, y: 3 }, { x: 10, y: 7 })!
  assert.equal(rect.name, 'path')
  assert.deepEqual(
    rect.attributes.map(attr => [attr.name, attr.value]),
    [
      ['d', 'M2 3 H10 V7 H2 Z'],
      ['fill', 'currentColor'],
    ],
  )

  const circle = createShapeElement('ellipse', { x: 0, y: 0 }, { x: 8, y: 8 })!
  assert.equal(circle.name, 'path')
  assert.equal(getAttribute(circle, 'd'), 'M0 4 A4 4 0 1 1 8 4 A4 4 0 1 1 0 4 Z')

  const ellipse = createShapeElement('ellipse', { x: 0, y: 0 }, { x: 10, y: 4 })!
  assert.equal(ellipse.name, 'path')
  assert.equal(getAttribute(ellipse, 'd'), 'M0 2 A5 2 0 1 1 10 2 A5 2 0 1 1 0 2 Z')

  const line = createShapeElement('line', { x: 1, y: 2 }, { x: 5, y: 6 })!
  assert.equal(line.name, 'path')
  assert.equal(getAttribute(line, 'd'), 'M1 2 L5 6')
  assert.equal(getAttribute(line, 'fill'), 'none')
  assert.equal(getAttribute(line, 'stroke'), 'currentColor')
  assert.equal(getAttribute(line, 'stroke-width'), '2')

  assert.equal(createShapeElement('rect', { x: 0, y: 0 }, { x: 0.1, y: 5 }), null)
  assert.equal(createShapeElement('line', { x: 0, y: 0 }, { x: 0, y: 0 }), null)
})

test('appends shapes to the root and produces valid SVG markup', () => {
  const doc = parseSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h2"/></svg>')
  const shape = createShapeElement('rect', { x: 2, y: 3 }, { x: 10, y: 7 })!
  const next = appendElement(doc, shape)
  const root = getRootElement(next)
  assert.equal(root.children.length, 2)
  assert.equal(findElementByPath(root, [1])?.name, 'path')
  assert.equal(getAttribute(getRootElement(doc), 'id'), undefined)
})

test('deletes selected elements including nested paths and ignores ancestors', () => {
  const doc = parseSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g id="g"><rect id="a" x="0" y="0" width="2" height="2"/><circle id="b" cx="4" cy="4" r="1"/></g><path id="c" d="M0 0h2"/></svg>')
  const deleted = deleteElements(doc, [
    [0, 1],
  ])!
  const root = getRootElement(deleted)
  assert.equal(findElementByPath(root, [0, 1]), null)
  assert.equal(findElementByPath(root, [0, 0])?.name, 'rect')
  // Selecting the group and a child removes the group only once.
  const removedGroup = deleteElements(doc, [
    [0],
    [0, 0],
  ])!
  assert.equal(removedGroup.children.length, 1)
  assert.equal(findElementByPath(getRootElement(removedGroup), [0])?.name, 'path')
  assert.equal(deleteElements(doc, []), null)
  assert.equal(deleteElements(doc, [
    [9],
  ]), null)
})

test('duplicates selected elements in place with fresh ids and nested selection support', () => {
  const doc = parseSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g id="g"><rect id="a" x="0" y="0" width="2" height="2"/></g><path id="b" d="M0 0h2"/></svg>')
  const duplicated = duplicateElements(doc, [
    [1],
    [0, 0],
  ])!
  const root = getRootElement(duplicated.document)
  const ids = root.children.filter(child => child.type === 'element').map(child => getAttribute(child, 'id'))
  assert.ok(ids.includes('b-copy'))
  assert.equal(duplicated.paths.length, 2)
  // Duplicate nested child is inserted after the original inside the group.
  const group = findElementByPath(root, [0])!
  assert.equal(group.children.length, 2)
  assert.equal(getAttribute(group.children[1] as never, 'id'), 'a-copy')
  const copy = findElementByPath(root, duplicated.paths.find(path => path.length === 2)!)!
  assert.equal(getAttribute(copy, 'id'), 'a-copy')
  // Duplicate again avoids id collisions.
  const again = duplicateElements(duplicated.document, duplicated.paths)!
  const raw = JSON.stringify(again.document)
  assert.ok(raw.includes('a-copy-copy'))
  assert.equal(duplicateElements(doc, []), null)
})

test('reorders root-level selected elements up/down/top/bottom and rejects nested reorder', () => {
  const doc = parseSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect id="a"/><rect id="b"/><rect id="c"/></svg>')
  const ids = (d: typeof doc) => getRootElement(d).children.map(child => child.type === 'element'
    ? getAttribute(child, 'id')
    : null)
  assert.deepEqual(ids(reorderElements(doc, [
    [0],
  ], 'up')!), ['b', 'a', 'c'])
  assert.deepEqual(ids(reorderElements(doc, [
    [2],
  ], 'down')!), ['a', 'c', 'b'])
  assert.deepEqual(ids(reorderElements(doc, [
    [0],
  ], 'top')!), ['b', 'c', 'a'])
  assert.deepEqual(ids(reorderElements(doc, [
    [2],
  ], 'bottom')!), ['c', 'a', 'b'])
  assert.deepEqual(ids(reorderElements(doc, [
    [0],
    [1],
  ], 'top')!), ['c', 'a', 'b'])
  assert.deepEqual(ids(reorderElements(doc, [
    [1],
    [2],
  ], 'bottom')!), ['b', 'c', 'a'])
  assert.equal(reorderElements(doc, [
    [0],
  ], 'down'), null)
  assert.equal(reorderElements(doc, [
    [2],
  ], 'up'), null)
  assert.equal(reorderElements(doc, [
    [0, 0],
  ], 'top'), null)
  // Bboxes stay intact after reorder.
  const reordered = reorderElements(doc, [
    [0],
  ], 'top')!
  const moved = findElementByPath(getRootElement(reordered), [2])!
  assert.notEqual(getElementBBoxInRoot(getRootElement(reordered), moved, [2], reordered), null)
})

test('offers line and solid drawing style presets for shapes and path creation', () => {
  assert.deepEqual(DRAW_STYLE_PRESETS.map(preset => preset.value), ['line', 'solid'])
  assert.deepEqual(getDrawStyleAttributes('line'), [
    ['fill', 'none'],
    ['stroke', 'currentColor'],
    ['stroke-linecap', 'round'],
    ['stroke-linejoin', 'round'],
    ['stroke-width', '2'],
  ])
  assert.deepEqual(getDrawStyleAttributes('solid'), [
    ['fill', 'currentColor'],
  ])

  const outlinedRect = createShapeElement('rect', { x: 2, y: 3 }, { x: 10, y: 7 }, { style: 'line' })!
  assert.equal(getAttribute(outlinedRect, 'fill'), 'none')
  assert.equal(getAttribute(outlinedRect, 'stroke'), 'currentColor')
  assert.equal(getAttribute(outlinedRect, 'stroke-width'), '2')
  assert.equal(getAttribute(outlinedRect, 'stroke-linecap'), 'round')
  assert.equal(getAttribute(outlinedRect, 'stroke-linejoin'), 'round')

  const solidCircle = createShapeElement('ellipse', { x: 0, y: 0 }, { x: 8, y: 8 }, { style: 'solid' })!
  assert.equal(getAttribute(solidCircle, 'fill'), 'currentColor')
  assert.equal(getAttribute(solidCircle, 'stroke'), undefined)

  const line = createShapeElement('line', { x: 1, y: 2 }, { x: 5, y: 6 }, { style: 'line' })!
  assert.equal(getAttribute(line, 'stroke-linejoin'), 'round')

  const penPath = createPathElementFromData('M0 0 C1 1 2 2 3 3', 'line')
  assert.equal(penPath.name, 'path')
  assert.equal(getAttribute(penPath, 'fill'), 'none')
  assert.equal(getAttribute(penPath, 'stroke-linejoin'), 'round')
  const solidPath = createPathElementFromData('M0 0 H4 V4 H0 Z', 'solid')
  assert.equal(getAttribute(solidPath, 'fill'), 'currentColor')
  assert.equal(getAttribute(solidPath, 'stroke'), undefined)
})

test('moves a root element to a target index and reports old→new index mapping', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path id="a" d="M0 0"/><path id="b" d="M1 1"/><path id="c" d="M2 2"/></svg>')
  const moved = moveElementToIndex(doc, 0, 2)!
  const root = getRootElement(moved.document)
  assert.deepEqual(root.children.map(child => child.type === 'element'
    ? getAttribute(child, 'id')
    : null), ['b', 'c', 'a'])
  assert.equal(moved.indexMap.get(0), 2)
  assert.equal(moved.indexMap.get(1), 0)
  assert.equal(moved.indexMap.get(2), 1)
  assert.equal(moveElementToIndex(doc, 1, 1), null)
  assert.equal(moveElementToIndex(doc, 0, 5), null)
  assert.equal(moveElementToIndex(doc, -1, 1), null)
})
