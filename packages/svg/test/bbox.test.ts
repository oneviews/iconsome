import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  computeElementBBox,
  computePathBBox,
  getRootElement,
  parsePathData,
  parseSvg,
  parseTransformList,
  transformBBox,
  unionBBox,
} from '../src/index.ts'
import { assertBBoxClose } from './helpers.ts'

test('computePathBBox handles line segments and H/V commands', () => {
  assertBBoxClose(computePathBBox(parsePathData('M2 3 L8 10')), { x: 2, y: 3, width: 6, height: 7 })
  assertBBoxClose(computePathBBox(parsePathData('M2 3 H8 V10')), { x: 2, y: 3, width: 6, height: 7 })
  assert.equal(computePathBBox([]), null)
})

test('computePathBBox computes exact cubic and quadratic extrema', () => {
  assertBBoxClose(
    computePathBBox(parsePathData('M0 0 C0 10 10 10 10 0')),
    { x: 0, y: 0, width: 10, height: 7.5 },
  )
  assertBBoxClose(
    computePathBBox(parsePathData('M0 0 Q10 20 20 0')),
    { x: 0, y: 0, width: 20, height: 10 },
  )
})

test('computePathBBox handles smooth curve reflection', () => {
  const bbox = computePathBBox(parsePathData('M0 0 C0 10 10 10 10 0 S20 -10 20 0'))
  assertBBoxClose(bbox, { x: 0, y: -7.5, width: 20, height: 15 }, 1e-9)

  const quad = computePathBBox(parsePathData('M0 0 Q5 10 10 0 T20 0'))
  assertBBoxClose(quad, { x: 0, y: -5, width: 20, height: 10 }, 1e-9)
})

test('computePathBBox handles arcs', () => {
  const circle = computePathBBox(parsePathData('M0 0 A5 5 0 0 1 10 0 A5 5 0 0 1 0 0 Z'))
  assertBBoxClose(circle, { x: 0, y: -5, width: 10, height: 10 }, 1e-9)

  const quarter = computePathBBox(parsePathData('M0 0 A10 10 0 0 1 10 10'))
  assertBBoxClose(quarter, { x: 0, y: 0, width: 10, height: 10 }, 1e-9)
})

test('unionBBox and transformBBox', () => {
  assert.deepEqual(unionBBox(null, null), null)
  assert.deepEqual(unionBBox({ x: 0, y: 0, width: 10, height: 10 }, null), { x: 0, y: 0, width: 10, height: 10 })
  assert.deepEqual(
    unionBBox({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: -5, width: 10, height: 10 }),
    { x: 0, y: -5, width: 15, height: 15 },
  )

  const transformed = transformBBox({ x: 0, y: 0, width: 10, height: 10 }, parseTransformList('translate(5 5) scale(2) rotate(90)'))
  assertBBoxClose(transformed, { x: -15, y: 5, width: 20, height: 20 })
})

test('computeElementBBox handles basic shapes', () => {
  const doc = parseSvg('<svg><rect x="2" y="3" width="8" height="4"/><circle cx="5" cy="5" r="2"/><line x1="1" y1="2" x2="4" y2="6"/></svg>')
  const root = getRootElement(doc)

  const rect = root.children[0]
  assert.ok(rect && rect.type === 'element')
  assertBBoxClose(computeElementBBox(rect), { x: 2, y: 3, width: 8, height: 4 })

  assertBBoxClose(computeElementBBox(root), { x: 1, y: 2, width: 9, height: 5 })
})

test('computeElementBBox applies element transforms', () => {
  const doc = parseSvg('<svg><rect x="0" y="0" width="10" height="10" transform="translate(5 5) scale(2) rotate(90)"/></svg>')
  const rect = getRootElement(doc).children[0]
  assert.ok(rect && rect.type === 'element')
  assertBBoxClose(computeElementBBox(rect), { x: -15, y: 5, width: 20, height: 20 })
})

test('computeElementBBox handles circles and ellipses under non-uniform transforms', () => {
  const doc = parseSvg('<svg><circle cx="5" cy="5" r="2" transform="translate(10 20) scale(2 3)"/></svg>')
  const circle = getRootElement(doc).children[0]
  assert.ok(circle && circle.type === 'element')
  assertBBoxClose(computeElementBBox(circle), { x: 16, y: 29, width: 8, height: 12 })

  const ellipseDoc = parseSvg('<svg><ellipse cx="0" cy="0" rx="4" ry="2" transform="rotate(90)"/></svg>')
  const ellipse = getRootElement(ellipseDoc).children[0]
  assert.ok(ellipse && ellipse.type === 'element')
  assertBBoxClose(computeElementBBox(ellipse), { x: -2, y: -4, width: 4, height: 8 })
})

test('computeElementBBox unions group children with accumulated transforms', () => {
  const doc = parseSvg('<svg><g transform="translate(10 0)"><path d="M0 0h5v5z"/><path d="M10 10h5v5z" transform="scale(2)"/></g></svg>')
  const group = getRootElement(doc).children[0]
  assert.ok(group && group.type === 'element')
  assertBBoxClose(computeElementBBox(group), { x: 10, y: 0, width: 30, height: 30 })
})

test('computeElementBBox handles polygons, polylines and paths', () => {
  const doc = parseSvg('<svg><polyline points="0,0 10,0 10,5"/><polygon points="0 0, 5 0, 5 5"/><path d="M0 0 C0 10 10 10 10 0"/></svg>')
  const root = getRootElement(doc)

  const polyline = root.children[0]
  assert.ok(polyline && polyline.type === 'element')
  assertBBoxClose(computeElementBBox(polyline), { x: 0, y: 0, width: 10, height: 5 })

  const path = root.children[2]
  assert.ok(path && path.type === 'element')
  assertBBoxClose(computeElementBBox(path), { x: 0, y: 0, width: 10, height: 7.5 })
})

test('computeElementBBox resolves use references from the document', () => {
  const doc = parseSvg('<svg><defs><path id="p" d="M0 0h10v10z"/></defs><use href="#p" x="5" y="6" transform="scale(2)"/></svg>')
  const use = getRootElement(doc).children[1]
  assert.ok(use && use.type === 'element')
  assertBBoxClose(computeElementBBox(use, { document: doc }), { x: 10, y: 12, width: 20, height: 20 })
  assert.equal(computeElementBBox(use), null)

  const xlinkDoc = parseSvg('<svg><defs><rect id="r" width="4" height="4"/></defs><use xlink:href="#r" x="1" y="2"/></svg>')
  const xlinkUse = getRootElement(xlinkDoc).children[1]
  assert.ok(xlinkUse && xlinkUse.type === 'element')
  assertBBoxClose(computeElementBBox(xlinkUse, { document: xlinkDoc }), { x: 1, y: 2, width: 4, height: 4 })
})

test('computeElementBBox returns null for elements without geometry', () => {
  const doc = parseSvg('<svg><defs/><g></g></svg>')
  const root = getRootElement(doc)
  assert.equal(computeElementBBox(root), null)
})
