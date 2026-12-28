import type { IconifyJSON } from '@iconsome/iconify'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXAMPLE_ICONIFY_JSON } from '@iconsome/iconify'
import { computeElementBBox, getAttribute, getRootElement, parseSvg } from '@iconsome/svg'
import {
  createEmptyComposition,
  createGroupLayer,
  createIconLayer,
  createInlineLayer,
  IconNotFoundError,
  matrixToSvgTransform,
  NamespaceRegistry,
  synthesizeComposition,
} from '../src/index.ts'

const BOX_NAMESPACE: IconifyJSON = {
  prefix: 'box',
  width: 10,
  height: 10,
  icons: {
    rect: { body: '<rect x="0" y="0" width="10" height="10"/>' },
    shifted: { body: '<rect x="2" y="0" width="4" height="4"/>', left: 2 },
    flipped: { body: '<rect x="0" y="0" width="4" height="4"/>', hFlip: true },
  },
  aliases: {
    spin: { parent: 'rect', rotate: 1 },
  },
}

function assertClose(actual: number, expected: number, tolerance = 1e-6): void {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`)
}

function assertBBoxClose(
  bbox: { x: number, y: number, width: number, height: number } | null,
  expected: { x: number, y: number, width: number, height: number },
): void {
  assert.ok(bbox, 'expected a bbox')
  assertClose(bbox.x, expected.x, 1e-3)
  assertClose(bbox.y, expected.y, 1e-3)
  assertClose(bbox.width, expected.width, 1e-3)
  assertClose(bbox.height, expected.height, 1e-3)
}

test('synthesizes a standalone SVG with transformed namespace icons', () => {
  const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON, BOX_NAMESPACE])
  const doc = {
    ...createEmptyComposition({ width: 48, height: 48 }),
    layers: [
      createIconLayer({
        id: 'check',
        reference: 'example:check',
        transform: { x: 4, y: 6, scaleX: 2, scaleY: 2 },
      }),
      createIconLayer({
        id: 'box',
        reference: 'box:shifted',
        transform: { x: 20, y: 20 },
      }),
    ],
  }

  const result = synthesizeComposition(doc, registry)
  assert.equal(result.width, 48)
  assert.equal(result.height, 48)
  assert.deepEqual(result.icons.map(icon => icon.reference), ['example:check', 'box:shifted'])
  assert.equal(result.icons[1]!.canonicalName, 'shifted')
  assert.ok(result.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'))
  assert.ok(result.svg.endsWith('</svg>'))
  assert.equal(result.svg, `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">${result.body}</svg>`)

  const parsed = parseSvg(result.svg)
  const root = getRootElement(parsed)
  assert.equal(root.name, 'svg')
  assert.equal(getAttribute(root, 'viewBox'), '0 0 48 48')
  assert.equal(getAttribute(root, 'width'), '48')

  // example:check contour path spans (2.8,7)-(21.2,19.9); scaled ×2 then translated (4,6) → (9.6,20)-(46.4,45.8).
  // box:shifted renders rect 0..4 translated (20,20) after removing its left offset → (20,20)-(24,24).
  assertBBoxClose(computeElementBBox(root), {
    x: 9.6,
    y: 20,
    width: 36.8,
    height: 25.8,
  })
  assert.ok(result.svg.includes('translate(-2 0)'))
})

test('composes nested group transforms and rotations into layer matrices', () => {
  const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON])
  const doc = {
    ...createEmptyComposition({ width: 64, height: 64 }),
    layers: [
      createGroupLayer({
        id: 'group',
        transform: { x: 10, y: 20, rotation: 90 },
        children: [
          createInlineLayer({
            id: 'rect',
            body: '<rect x="0" y="0" width="4" height="2"/>',
            width: 4,
            height: 2,
            transform: { x: 5, y: 0 },
          }),
        ],
      }),
    ],
  }

  const result = synthesizeComposition(doc, registry, { layerIds: true })
  assert.ok(result.svg.includes('data-layer-id="group"'))
  assert.ok(result.svg.includes('data-layer-id="rect"'))
  assert.ok(result.svg.includes('matrix(0 1 -1 0 10 20)'))

  const root = getRootElement(parseSvg(result.svg))
  // Child rect (5..9, 0..2) rotated 90° around origin → (-2..0, 5..9), then translated (10,20) → (8..10, 25..29).
  assertBBoxClose(computeElementBBox(root), { x: 8, y: 25, width: 2, height: 4 })
})

test('applies icon flips/rotations, skips hidden layers and keeps opacity', () => {
  const registry = new NamespaceRegistry([BOX_NAMESPACE])
  const doc = {
    ...createEmptyComposition({ width: 32, height: 32 }),
    layers: [
      createIconLayer({ id: 'flipped', reference: 'box:flipped' }),
      createIconLayer({
        id: 'hidden',
        reference: 'box:rect',
        visible: false,
        transform: { x: 100, y: 100 },
      }),
      createInlineLayer({
        id: 'faded',
        body: '<rect x="20" y="20" width="2" height="2"/>',
        width: 2,
        height: 2,
        opacity: 0.5,
      }),
    ],
  }

  const result = synthesizeComposition(doc, registry)
  assert.deepEqual(result.icons.map(icon => icon.reference), ['box:flipped'])
  assert.ok(result.svg.includes('opacity="0.5"'))
  assert.ok(!result.svg.includes('100'))
  // box:flipped spans (0..4, 0..4) inside a 10×10 box; horizontal flip mirrors it to (6..10, 0..4).
  const root = getRootElement(parseSvg(result.svg))
  assertBBoxClose(computeElementBBox(root), { x: 6, y: 0, width: 16, height: 22 })
})

test('propagates reference resolution errors', () => {
  const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON])
  const doc = {
    ...createEmptyComposition(),
    layers: [
      createIconLayer({ id: 'missing', reference: 'example:missing' }),
    ],
  }
  assert.throws(
    () => synthesizeComposition(doc, registry),
    (error: unknown) => error instanceof IconNotFoundError && error.code === 'icon-not-found',
  )
})

test('formats affine matrices as SVG transform strings', () => {
  assert.equal(matrixToSvgTransform([1, 0, 0, 1, 0, 0]), 'matrix(1 0 0 1 0 0)')
  assert.equal(matrixToSvgTransform([2, 0, 0, -1, 1.5, -0]), 'matrix(2 0 0 -1 1.5 0)')
})
