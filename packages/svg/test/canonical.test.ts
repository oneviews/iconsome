import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  canonicalizeSvgDocument,
  computeElementBBox,
  ellipseToPathData,
  formatCanonicalNumber,
  getAttribute,
  getRootElement,
  lineToPathData,
  normalizePathData,
  parseSvg,
  polylineToPathData,
  rectToPathData,
  shapeToPathData,
  SvgCanonicalizeError,
} from '../src/index.ts'

test('converts basic shapes to canonical path data', () => {
  assert.equal(rectToPathData({ x: 2, y: 3, width: 8, height: 4 }), 'M2 3 H10 V7 H2 Z')
  assert.match(rectToPathData({
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rx: 2,
    ry: 2,
  }), /^M2 0 H8 A2 2 0 0 1 10 2/)
  assert.equal(ellipseToPathData({ cx: 12, cy: 12, rx: 8, ry: 8 }), 'M4 12 A8 8 0 1 1 20 12 A8 8 0 1 1 4 12 Z')
  assert.equal(lineToPathData({ x1: 1, y1: 2, x2: 5, y2: 6 }), 'M1 2 L5 6')
  assert.equal(polylineToPathData([
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 4, y: 4 },
  ]), 'M0 0 L4 0 L4 4')
  assert.equal(polylineToPathData([
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 4, y: 4 },
  ], true), 'M0 0 L4 0 L4 4 Z')
})

test('shapeToPathData reads geometry attributes from elements', () => {
  const doc = parseSvg('<svg><rect x="1" y="2" width="4" height="6" rx="1"/><circle cx="5" cy="6" r="2"/><polygon points="0,0 4,0 4,4"/></svg>')
  const root = getRootElement(doc)
  const elements = root.children.filter(child => child.type === 'element')
  assert.equal(shapeToPathData(elements[0]!), 'M2 2 H4 A1 1 0 0 1 5 3 V7 A1 1 0 0 1 4 8 H2 A1 1 0 0 1 1 7 V3 A1 1 0 0 1 2 2 Z')
  assert.equal(shapeToPathData(elements[1]!), 'M3 6 A2 2 0 1 1 7 6 A2 2 0 1 1 3 6 Z')
  assert.equal(shapeToPathData(elements[2]!), 'M0 0 L4 0 L4 4 Z')
})

test('normalizes path data to deterministic precision and compact commands', () => {
  assert.equal(normalizePathData('M0 0h24v24H0z'), 'M0 0 H24 V24 H0 Z')
  assert.equal(normalizePathData('M 0.123456 0.00001 L 2.99999 4'), 'M0.1235 0 L3 4')
  assert.equal(formatCanonicalNumber(-0, 4), '0')
})

test('canonicalizeSvgDocument flattens groups, transforms and inherited styles onto paths', () => {
  const doc = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <!-- comment -->
    <defs><linearGradient id="g"/></defs>
    <g transform="translate(4 2)"><path d="M0 0h10"/><circle cx="12" cy="12" r="3"/></g>
  </svg>`)
  const canonical = canonicalizeSvgDocument(doc)
  const root = getRootElement(canonical)
  assert.equal(root.name, 'svg')
  assert.equal(getAttribute(root, 'fill'), undefined)
  assert.equal(root.children.length, 2)
  for (const node of root.children) {
    assert.ok(node.type === 'element')
    assert.equal(node.name, 'path')
    assert.equal(getAttribute(node, 'fill'), 'none')
    assert.equal(getAttribute(node, 'stroke'), 'currentColor')
    assert.equal(getAttribute(node, 'stroke-width'), '2')
    assert.equal(getAttribute(node, 'transform'), undefined)
    assert.doesNotThrow(() => parseSvg(`<svg>${`<path d="${getAttribute(node, 'd')}"/>`}</svg>`))
  }
  const first = root.children[0]
  assert.ok(first && first.type === 'element')
  assert.equal(getAttribute(first, 'd'), 'M4 2 L14 2')
  const second = root.children[1]
  assert.ok(second && second.type === 'element')
  const bbox = computeElementBBox(second)
  assert.ok(bbox)
  assert.ok(Math.abs(bbox.x - 13) < 1e-4)
  assert.ok(Math.abs(bbox.y - 11) < 1e-4)
})

test('canonicalizeSvgDocument applies viewBox translation when requested', () => {
  const doc = parseSvg('<svg viewBox="2 3 10 20"><rect x="2" y="3" width="10" height="20" fill="#ff0000"/></svg>')
  const canonical = canonicalizeSvgDocument(doc, { translateViewBox: true })
  const path = getRootElement(canonical).children[0]
  assert.ok(path && path.type === 'element')
  assert.equal(getAttribute(path, 'd'), 'M0 0 L10 0 L10 20 L0 20 Z')
  assert.equal(getAttribute(path, 'fill'), '#ff0000')
})

test('canonicalizeSvgDocument folds inline style and opacity', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0h2" style="fill: red; stroke-width: 3" opacity="0.5"/></svg>')
  const path = getRootElement(canonicalizeSvgDocument(doc)).children[0]
  assert.ok(path && path.type === 'element')
  assert.equal(getAttribute(path, 'fill'), 'red')
  assert.equal(getAttribute(path, 'stroke-width'), '3')
  assert.equal(getAttribute(path, 'opacity'), '0.5')
  assert.equal(getAttribute(path, 'style'), undefined)
})

test('canonicalizeSvgDocument rejects unsupported elements and paint values', () => {
  assert.throws(() => canonicalizeSvgDocument(parseSvg('<svg viewBox="0 0 24 24"><text x="1">hi</text></svg>')), (error: unknown) => {
    return error instanceof SvgCanonicalizeError && error.code === 'unsupported-element'
  })
  assert.throws(() => canonicalizeSvgDocument(parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0" fill="url(#grad)"/></svg>')), (error: unknown) => {
    return error instanceof SvgCanonicalizeError && error.code === 'unsupported-value'
  })
  assert.throws(() => canonicalizeSvgDocument(parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0" transform="bad"/></svg>')), (error: unknown) => {
    return error instanceof SvgCanonicalizeError && error.code === 'invalid-transform'
  })
})
