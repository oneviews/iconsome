import type { SvgDocument } from '@iconsome/svg'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAttribute, getRootElement, parseSvg } from '@iconsome/svg'
import {
  alignSelection,
  distributeSelection,
  getSelectionBBox,
  setSelectionBBox,
  transformSelection,
  transformSelectionMatrix,
} from '../src/transform.ts'
import { findElementByPath, getElementBBoxInRoot } from '../src/tree.ts'

function bboxOf(document: SvgDocument, path: number[]) {
  const root = getRootElement(document)
  const element = findElementByPath(root, path)!
  return getElementBBoxInRoot(root, element, path, document)!
}

function closeTo(actual: number, expected: number, epsilon = 1e-4): void {
  assert.ok(Math.abs(actual - expected) <= epsilon, `expected ${expected}, got ${actual}`)
}

function closeBBox(actual: { x: number, y: number, width: number, height: number }, expected: { x: number, y: number, width: number, height: number }): void {
  closeTo(actual.x, expected.x)
  closeTo(actual.y, expected.y)
  closeTo(actual.width, expected.width)
  closeTo(actual.height, expected.height)
}

const TWO_RECTS = parseSvg('<svg viewBox="0 0 24 24"><rect id="a" x="2" y="4" width="4" height="2"/><rect id="b" x="10" y="4" width="4" height="2"/></svg>')

test('computes combined selection bbox and ignores missing paths', () => {
  assert.deepEqual(getSelectionBBox(TWO_RECTS, [
    [0],
    [1],
  ]), { x: 2, y: 4, width: 12, height: 2 })
  assert.deepEqual(getSelectionBBox(TWO_RECTS, [
    [0],
    [9],
  ]), { x: 2, y: 4, width: 4, height: 2 })
  assert.equal(getSelectionBBox(TWO_RECTS, [
    [9],
  ]), null)
})

test('rotates selected elements around their combined bbox center', () => {
  const rotated = transformSelection(TWO_RECTS, [
    [0],
  ], { type: 'rotate', angle: 90 })!
  closeBBox(bboxOf(rotated, [0]), { x: 3, y: 3, width: 2, height: 4 })
  const root = getRootElement(rotated)
  assert.match(getAttribute(findElementByPath(root, [0])!, 'transform') ?? '', /^matrix\(/)

  // Rotating the multi-selection rotates both elements around the combined center (8, 5).
  const multi = transformSelection(TWO_RECTS, [
    [0],
    [1],
  ], { type: 'rotate', angle: 90 })!
  closeBBox(bboxOf(multi, [0]), { x: 7, y: -1, width: 2, height: 4 })
  closeBBox(bboxOf(multi, [1]), { x: 7, y: 7, width: 2, height: 4 })
})

test('flips selected elements around selection center and composes existing transforms', () => {
  // Flip both rects horizontally around x=8: positions swap.
  const flipped = transformSelection(TWO_RECTS, [
    [0],
    [1],
  ], { type: 'flip', axis: 'horizontal' })!
  closeBBox(bboxOf(flipped, [0]), { x: 10, y: 4, width: 4, height: 2 })
  closeBBox(bboxOf(flipped, [1]), { x: 2, y: 4, width: 4, height: 2 })

  // Vertical flip around y=5 leaves the single rect at the same bbox.
  const vertical = transformSelection(TWO_RECTS, [
    [0],
  ], { type: 'flip', axis: 'vertical' })!
  closeBBox(bboxOf(vertical, [0]), { x: 2, y: 4, width: 4, height: 2 })

  const withTransform = parseSvg('<svg viewBox="0 0 24 24"><rect x="0" y="0" width="2" height="2" transform="translate(4 4)"/></svg>')
  closeBBox(bboxOf(withTransform, [0]), { x: 4, y: 4, width: 2, height: 2 })
  const moved = transformSelection(withTransform, [
    [0],
  ], { type: 'move', dx: 3, dy: -1 })!
  closeBBox(bboxOf(moved, [0]), { x: 7, y: 3, width: 2, height: 2 })
  const composed = getAttribute(findElementByPath(getRootElement(moved), [0])!, 'transform') ?? ''
  assert.match(composed, /^matrix\(1 0 0 1 7 3\)$/)
})

test('scales and moves selected elements around their bbox center', () => {
  const scaled = transformSelection(TWO_RECTS, [
    [0],
  ], { type: 'scale', factor: 2 })!
  closeBBox(bboxOf(scaled, [0]), { x: 0, y: 3, width: 8, height: 4 })

  const moved = transformSelection(TWO_RECTS, [
    [0],
    [1],
  ], { type: 'move', dx: 1.5, dy: -2 })!
  closeBBox(bboxOf(moved, [0]), { x: 3.5, y: 2, width: 4, height: 2 })
  closeBBox(bboxOf(moved, [1]), { x: 11.5, y: 2, width: 4, height: 2 })

  assert.equal(transformSelection(TWO_RECTS, [], { type: 'move', dx: 1, dy: 1 }), null)
  assert.equal(transformSelection(TWO_RECTS, [
    [0],
  ], { type: 'scale', factor: 0 }), null)
  assert.equal(transformSelection(TWO_RECTS, [
    [0],
  ], { type: 'rotate', angle: Number.NaN }), null)
  assert.equal(transformSelection(TWO_RECTS, [
    [9],
  ], { type: 'move', dx: 1, dy: 1 }), null)
})

test('composes transforms through ancestor transforms in nested elements', () => {
  const nested = parseSvg('<svg viewBox="0 0 24 24"><g transform="translate(10 0)"><rect x="0" y="0" width="2" height="2"/></g></svg>')
  closeBBox(bboxOf(nested, [0, 0]), { x: 10, y: 0, width: 2, height: 2 })
  const moved = transformSelection(nested, [
    [0, 0],
  ], { type: 'move', dx: 1, dy: 2 })!
  closeBBox(bboxOf(moved, [0, 0]), { x: 11, y: 2, width: 2, height: 2 })
  const transform = getAttribute(findElementByPath(getRootElement(moved), [0, 0])!, 'transform') ?? ''
  assert.match(transform, /^matrix\(1 0 0 1 1 2\)$/)

  // Selecting both group and child transforms only once.
  const both = transformSelection(nested, [
    [0],
    [0, 0],
  ], { type: 'move', dx: 1, dy: 2 })!
  closeBBox(bboxOf(both, [0, 0]), { x: 11, y: 2, width: 2, height: 2 })
})

test('aligns selected elements to their selection bounds', () => {
  const alignedLeft = alignSelection(TWO_RECTS, [
    [0],
    [1],
  ], 'left')!
  closeBBox(bboxOf(alignedLeft, [0]), { x: 2, y: 4, width: 4, height: 2 })
  closeBBox(bboxOf(alignedLeft, [1]), { x: 2, y: 4, width: 4, height: 2 })

  const alignedCenter = alignSelection(TWO_RECTS, [
    [0],
    [1],
  ], 'center-x')!
  closeBBox(bboxOf(alignedCenter, [0]), { x: 6, y: 4, width: 4, height: 2 })
  closeBBox(bboxOf(alignedCenter, [1]), { x: 6, y: 4, width: 4, height: 2 })

  const alignedRight = alignSelection(TWO_RECTS, [
    [0],
    [1],
  ], 'right')!
  closeBBox(bboxOf(alignedRight, [0]), { x: 10, y: 4, width: 4, height: 2 })
  closeBBox(bboxOf(alignedRight, [1]), { x: 10, y: 4, width: 4, height: 2 })

  const tall = parseSvg('<svg viewBox="0 0 24 24"><rect x="2" y="4" width="4" height="2"/><rect x="10" y="10" width="4" height="6"/></svg>')
  const alignedTop = alignSelection(tall, [
    [0],
    [1],
  ], 'top')!
  closeBBox(bboxOf(alignedTop, [0]), { x: 2, y: 4, width: 4, height: 2 })
  closeBBox(bboxOf(alignedTop, [1]), { x: 10, y: 4, width: 4, height: 6 })
  const alignedBottom = alignSelection(tall, [
    [0],
    [1],
  ], 'bottom')!
  closeBBox(bboxOf(alignedBottom, [0]), { x: 2, y: 14, width: 4, height: 2 })
  closeBBox(bboxOf(alignedBottom, [1]), { x: 10, y: 10, width: 4, height: 6 })
  const alignedMiddle = alignSelection(tall, [
    [0],
    [1],
  ], 'middle')!
  closeBBox(bboxOf(alignedMiddle, [0]), { x: 2, y: 9, width: 4, height: 2 })
  closeBBox(bboxOf(alignedMiddle, [1]), { x: 10, y: 7, width: 4, height: 6 })

  assert.equal(alignSelection(TWO_RECTS, [], 'left'), null)
  assert.equal(alignSelection(TWO_RECTS, [
    [9],
  ], 'left'), null)
})

test('bakes transforms directly into path data for all path command families', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M2 3 L8 3 C10 3 12 5 12 7 S10 11 8 11 Q6 11 6 9 T4 7 A2 2 0 0 1 2 5 Z" fill="currentColor"/></svg>')
  const moved = transformSelection(doc, [
    [0],
  ], { type: 'move', dx: 1, dy: 2 })!
  const element = findElementByPath(getRootElement(moved), [0])!
  assert.equal(getAttribute(element, 'transform'), undefined)
  const d = getAttribute(element, 'd') ?? ''
  assert.match(d, /^M3 5 L9 5 C11 5 13 7 13 9 S11 13 9 13 Q7 13 7 11 T5 9 A2 2 0 0 1 3 7 Z$/)
  closeBBox(bboxOf(moved, [0]), bboxOf(doc, [0]).x === undefined
    ? { x: 0, y: 0, width: 0, height: 0 }
    : {
        x: bboxOf(doc, [0]).x + 1,
        y: bboxOf(doc, [0]).y + 2,
        width: bboxOf(doc, [0]).width,
        height: bboxOf(doc, [0]).height,
      })

  const rotated = transformSelection(doc, [
    [0],
  ], { type: 'rotate', angle: 90 })!
  const rotatedElement = findElementByPath(getRootElement(rotated), [0])!
  assert.equal(getAttribute(rotatedElement, 'transform'), undefined)
  assert.match(getAttribute(rotatedElement, 'd') ?? '', /^M/)
  closeBBox(bboxOf(rotated, [0]), (() => {
    const box = bboxOf(doc, [0])
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    return {
      x: cx - box.height / 2,
      y: cy - box.width / 2,
      width: box.height,
      height: box.width,
    }
  })())

  const flipped = transformSelection(doc, [
    [0],
  ], { type: 'flip', axis: 'horizontal' })!
  const flippedElement = findElementByPath(getRootElement(flipped), [0])!
  assert.equal(getAttribute(flippedElement, 'transform'), undefined)
  closeBBox(bboxOf(flipped, [0]), bboxOf(doc, [0]))
})

test('bakes existing local path transforms and nested ancestor transforms into d', () => {
  const withLocal = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0 H4 V2 H0 Z" transform="translate(4 4)"/></svg>')
  const moved = transformSelection(withLocal, [
    [0],
  ], { type: 'move', dx: 3, dy: -1 })!
  const element = findElementByPath(getRootElement(moved), [0])!
  assert.equal(getAttribute(element, 'transform'), undefined)
  assert.equal(getAttribute(element, 'd'), 'M7 3 L11 3 L11 5 L7 5 Z')
  closeBBox(bboxOf(moved, [0]), { x: 7, y: 3, width: 4, height: 2 })

  const nested = parseSvg('<svg viewBox="0 0 24 24"><g transform="translate(10 0)"><path d="M0 0 H4 V2 H0 Z"/></g></svg>')
  const movedNested = transformSelection(nested, [
    [0, 0],
  ], { type: 'move', dx: 1, dy: 2 })!
  const child = findElementByPath(getRootElement(movedNested), [0, 0])!
  assert.equal(getAttribute(child, 'transform'), undefined)
  assert.equal(getAttribute(child, 'd'), 'M1 2 L5 2 L5 4 L1 4 Z')
  closeBBox(bboxOf(movedNested, [0, 0]), { x: 11, y: 2, width: 4, height: 2 })
})

test('aligns path elements by baking translations and rounds to canonical precision', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M2 4 H6 V6 H2 Z"/><path d="M10 4 H14 V6 H10 Z"/></svg>')
  const aligned = alignSelection(doc, [
    [0],
    [1],
  ], 'center-x')!
  const root = getRootElement(aligned)
  assert.equal(getAttribute(findElementByPath(root, [0])!, 'transform'), undefined)
  assert.equal(getAttribute(findElementByPath(root, [0])!, 'd'), 'M6 4 L10 4 L10 6 L6 6 Z')
  assert.equal(getAttribute(findElementByPath(root, [1])!, 'd'), 'M6 4 L10 4 L10 6 L6 6 Z')
  closeBBox(bboxOf(aligned, [0]), { x: 6, y: 4, width: 4, height: 2 })
  closeBBox(bboxOf(aligned, [1]), { x: 6, y: 4, width: 4, height: 2 })
})

test('applies arbitrary matrices and moves/resizes selection bounding boxes', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M2 4 H6 V6 H2 Z"/><path d="M10 4 H14 V6 H10 Z"/></svg>')
  const rotated = transformSelectionMatrix(doc, [
    [0],
  ], [0, 1, -1, 0, 10, 2])!
  closeBBox(bboxOf(rotated, [0]), { x: 4, y: 4, width: 2, height: 4 })
  assert.equal(getAttribute(findElementByPath(getRootElement(rotated), [0])!, 'transform'), undefined)

  const moved = setSelectionBBox(doc, [
    [0],
  ], { x: 5, y: 8 })!
  closeBBox(bboxOf(moved, [0]), { x: 5, y: 8, width: 4, height: 2 })
  const resized = setSelectionBBox(doc, [
    [0],
  ], { width: 8, height: 4 })!
  closeBBox(bboxOf(resized, [0]), { x: 2, y: 4, width: 8, height: 4 })
  const both = setSelectionBBox(doc, [
    [0],
    [1],
  ], { x: 0, y: 0, width: 8, height: 4 })!
  closeBBox(bboxOf(both, [0]), { x: 0, y: 0, width: 8 / 3, height: 4 })
  closeBBox(bboxOf(both, [1]), {
    x: 16 / 3,
    y: 0,
    width: 8 / 3,
    height: 4,
  })
  assert.equal(setSelectionBBox(doc, [
    [0],
  ], { width: 0 }), null)
  assert.equal(setSelectionBBox(doc, [
    [0],
  ], { x: Number.NaN }), null)
  assert.equal(transformSelectionMatrix(doc, [
    [9],
  ], [1, 0, 0, 1, 1, 1]), null)
})

test('distributes three or more elements with equal gaps', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0 H2 V2 H0 Z"/><path d="M4 0 H6 V2 H4 Z"/><path d="M20 0 H22 V2 H20 Z"/></svg>')
  const horizontal = distributeSelection(doc, [
    [0],
    [1],
    [2],
  ], 'horizontal')!
  closeBBox(bboxOf(horizontal, [0]), { x: 0, y: 0, width: 2, height: 2 })
  closeBBox(bboxOf(horizontal, [1]), { x: 10, y: 0, width: 2, height: 2 })
  closeBBox(bboxOf(horizontal, [2]), { x: 20, y: 0, width: 2, height: 2 })
  const verticalDoc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0 H2 V2 H0 Z"/><path d="M0 3 H2 V5 H0 Z"/><path d="M0 20 H2 V22 H0 Z"/></svg>')
  const vertical = distributeSelection(verticalDoc, [
    [0],
    [1],
    [2],
  ], 'vertical')!
  closeBBox(bboxOf(vertical, [1]), { x: 0, y: 10, width: 2, height: 2 })
  assert.equal(distributeSelection(doc, [
    [0],
    [1],
  ], 'horizontal'), null)
})
