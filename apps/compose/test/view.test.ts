import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  clampComposeView,
  COMPOSE_GRID_SIZE,
  COMPOSE_VIEW_PADDING,
  computeComposeCanvasTransform,
  createComposeView,
  formatZoomPercent,
  MAX_COMPOSE_ZOOM,
  MIN_COMPOSE_ZOOM,
  panComposeViewBy,
  snapPointToGrid,
  snapToGrid,
  visibleRect,
  zoomComposeViewAt,
} from '../src/view.ts'

test('default view shows the whole canvas and formats zoom percent', () => {
  const view = createComposeView()
  assert.deepEqual(view, { zoom: 1, offsetX: 0, offsetY: 0 })
  assert.deepEqual(visibleRect(view, 48, 24), { x: 0, y: 0, width: 48, height: 24 })
  assert.equal(formatZoomPercent(1), '100%')
  assert.equal(formatZoomPercent(1.5), '150%')
  assert.equal(formatZoomPercent(0.505), '51%')
})

test('clamps zoom limits and centers when zoomed out', () => {
  assert.equal(clampComposeView({ zoom: 99, offsetX: 0, offsetY: 0 }, 48, 48).zoom, MAX_COMPOSE_ZOOM)
  assert.equal(clampComposeView({ zoom: 0.01, offsetX: 0, offsetY: 0 }, 48, 48).zoom, MIN_COMPOSE_ZOOM)
  const zoomedOut = clampComposeView({ zoom: 0.5, offsetX: 100, offsetY: -100 }, 48, 24)
  assert.deepEqual(zoomedOut, { zoom: 0.5, offsetX: -24, offsetY: -12 })
  assert.deepEqual(visibleRect(zoomedOut, 48, 24), {
    x: -24,
    y: -12,
    width: 96,
    height: 48,
  })

  const clampedPan = clampComposeView({ zoom: 2, offsetX: -10, offsetY: 50 }, 48, 48)
  assert.deepEqual(clampedPan, { zoom: 2, offsetX: 0, offsetY: 24 })
})

test('zooms around an anchor point preserving its canvas position fraction', () => {
  const zoomed = zoomComposeViewAt(createComposeView(), 48, 48, { x: 12, y: 12 }, 2)
  assert.deepEqual(zoomed, { zoom: 2, offsetX: 6, offsetY: 6 })
  const rect = visibleRect(zoomed, 48, 48)
  assert.equal(rect.width, 24)
  assert.equal((12 - rect.x) / rect.width, 0.25)
  assert.equal((12 - rect.y) / rect.height, 0.25)

  const same = zoomComposeViewAt(zoomed, 48, 48, { x: 12, y: 12 }, 1)
  assert.deepEqual(same, zoomed)

  const zoomedBack = zoomComposeViewAt(zoomed, 48, 48, { x: 12, y: 12 }, 0.5)
  assert.deepEqual(zoomedBack, createComposeView())

  const clamped = zoomComposeViewAt(createComposeView(), 48, 48, { x: 0, y: 0 }, 100)
  assert.equal(clamped.zoom, MAX_COMPOSE_ZOOM)
  assert.equal(clamped.offsetX, 0)
  assert.equal(clamped.offsetY, 0)
})

test('pans content within the visible canvas bounds when zoomed in', () => {
  const zoomed = { zoom: 2, offsetX: 10, offsetY: 10 }
  assert.deepEqual(panComposeViewBy(zoomed, 48, 48, 2, 3), { zoom: 2, offsetX: 8, offsetY: 7 })
  assert.deepEqual(panComposeViewBy(zoomed, 48, 48, 100, -100), { zoom: 2, offsetX: 0, offsetY: 24 })
  assert.deepEqual(panComposeViewBy(createComposeView(), 48, 48, 10, 10), createComposeView())
  assert.deepEqual(panComposeViewBy({ zoom: 0.5, offsetX: -24, offsetY: -24 }, 48, 48, 10, 10), {
    zoom: 0.5,
    offsetX: -24,
    offsetY: -24,
  })
})

test('computes a draw-style fit transform with 24px padding and relative zoom', () => {
  const fit = computeComposeCanvasTransform(createComposeView(), 24, 24, 844, 820)
  assert.equal(COMPOSE_VIEW_PADDING, 24)
  assert.ok(Math.abs(fit.fitScale - 772 / 24) < 1e-9)
  assert.equal(fit.scale, fit.fitScale)
  assert.equal(fit.translateX, 36)
  assert.equal(fit.translateY, 24)
  // Document center maps to the stage center, matching draw's fitView.
  assert.ok(Math.abs(fit.translateX + 12 * fit.scale - 422) < 1e-6)
  assert.ok(Math.abs(fit.translateY + 12 * fit.scale - 410) < 1e-6)

  const zoomed = computeComposeCanvasTransform(
    zoomComposeViewAt(createComposeView(), 24, 24, { x: 12, y: 12 }, 2),
    24,
    24,
    844,
    820,
  )
  assert.equal(zoomed.scale, fit.scale * 2)
  assert.ok(Math.abs(zoomed.translateX + 12 * zoomed.scale - 422) < 1e-6)
  assert.ok(Math.abs(zoomed.translateY + 12 * zoomed.scale - 410) < 1e-6)

  const zoomedOut = computeComposeCanvasTransform(
    clampComposeView({ zoom: 0.5, offsetX: 0, offsetY: 0 }, 24, 24),
    24,
    24,
    844,
    820,
  )
  assert.equal(zoomedOut.scale, fit.scale * 0.5)
  assert.ok(Math.abs(zoomedOut.translateX + 12 * zoomedOut.scale - 422) < 1e-6)
  assert.ok(Math.abs(zoomedOut.translateY + 12 * zoomedOut.scale - 410) < 1e-6)
})

test('snaps coordinates and points to the grid symmetrically', () => {
  assert.equal(COMPOSE_GRID_SIZE, 4)
  assert.equal(snapToGrid(0), 0)
  assert.equal(snapToGrid(1.9), 0)
  assert.equal(snapToGrid(2), 4)
  assert.equal(snapToGrid(6), 8)
  assert.equal(snapToGrid(-2), -4)
  assert.equal(snapToGrid(-6), -8)
  assert.equal(snapToGrid(7, 5), 5)
  assert.equal(snapToGrid(7.5, 5), 10)
  assert.equal(snapToGrid(Number.NaN), Number.NaN)
  assert.equal(snapToGrid(3, 0), 3)
  assert.deepEqual(snapPointToGrid({ x: 5, y: -5 }, 4), { x: 4, y: -4 })
})
