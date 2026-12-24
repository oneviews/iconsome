import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  clampZoom,
  createViewState,
  DEFAULT_VIEW_PADDING,
  fitView,
  MAX_ZOOM,
  MIN_ZOOM,
  panView,
  resizeView,
  toggleGridView,
  viewBoxTransform,
  zoomViewAt,
} from '../src/index.ts'

const SQUARE = {
  minX: 0,
  minY: 0,
  width: 24,
  height: 24,
}

function assertClose(actual: number, expected: number, epsilon = 1e-9): void {
  assert.ok(Math.abs(actual - expected) <= epsilon, `expected ${actual} to be close to ${expected}`)
}

test('fitView centers and fits the viewBox', () => {
  const view = fitView(SQUARE, { width: 400, height: 400 }, 24)
  assert.equal(view.fitted, true)
  assert.equal(view.showGrid, true)
  assertClose(view.zoom, 352 / 24)
  assertClose(view.panX, 24)
  assertClose(view.panY, 24)
})

test('fitView respects aspect ratio, padding and zoom limits', () => {
  const wide = fitView({
    minX: 0,
    minY: 0,
    width: 100,
    height: 50,
  }, { width: 400, height: 400 }, 24)
  assertClose(wide.zoom, 352 / 100)
  assertClose(wide.panX, 24)
  assertClose(wide.panY, (400 - 50 * 3.52) / 2)

  const tiny = fitView({
    minX: 0,
    minY: 0,
    width: 1,
    height: 1,
  }, { width: 400, height: 400 }, 24)
  assert.equal(tiny.zoom, MAX_ZOOM)

  assert.equal(clampZoom(0.01), MIN_ZOOM)
  assert.equal(clampZoom(999), MAX_ZOOM)
  assert.equal(clampZoom(Number.NaN), 1)
})

test('zoomViewAt keeps the world point under the anchor fixed', () => {
  const view = fitView(SQUARE, { width: 400, height: 300 }, 24)
  const anchor = { x: 120, y: 90 }
  const worldBefore = {
    x: (anchor.x - view.panX) / view.zoom + SQUARE.minX,
    y: (anchor.y - view.panY) / view.zoom + SQUARE.minY,
  }

  const zoomed = zoomViewAt(view, 2, anchor.x, anchor.y)
  assert.equal(zoomed.fitted, false)
  assertClose(zoomed.zoom, view.zoom * 2)
  assertClose((anchor.x - zoomed.panX) / zoomed.zoom + SQUARE.minX, worldBefore.x)
  assertClose((anchor.y - zoomed.panY) / zoomed.zoom + SQUARE.minY, worldBefore.y)
  assert.notEqual(zoomed.panX, view.panX)
  assertClose(view.zoom, (300 - 48) / 24)
})

test('zoomViewAt clamps at min and max zoom', () => {
  const view = createViewState()
  const max = zoomViewAt(view, 1000, 100, 100)
  assert.equal(max.zoom, MAX_ZOOM)
  const min = zoomViewAt(view, 0.0001, 100, 100)
  assert.equal(min.zoom, MIN_ZOOM)
})

test('panView translates without changing zoom and marks view manual', () => {
  const view = fitView(SQUARE, { width: 400, height: 400 }, 24)
  const panned = panView(view, 15, -20)
  assert.equal(panned.fitted, false)
  assert.equal(panned.zoom, view.zoom)
  assertClose(panned.panX, view.panX + 15)
  assertClose(panned.panY, view.panY - 20)
  assert.equal(view.panX, 24)
})

test('toggleGridView flips grid visibility', () => {
  const view = createViewState(true)
  const hidden = toggleGridView(view)
  assert.equal(hidden.showGrid, false)
  assert.equal(view.showGrid, true)
  assert.equal(toggleGridView(hidden).showGrid, true)
})

test('resizeView refits fitted views and keeps manual views centered', () => {
  const view = fitView(SQUARE, { width: 400, height: 400 }, DEFAULT_VIEW_PADDING)
  const refitted = resizeView(view, { width: 400, height: 400 }, { width: 600, height: 400 }, SQUARE)
  assert.equal(refitted.fitted, true)
  assertClose(refitted.zoom, (400 - 48) / 24)

  const manual = panView(zoomViewAt(view, 1.5, 200, 200), 10, 0)
  const resized = resizeView(manual, { width: 400, height: 400 }, { width: 500, height: 460 }, SQUARE)
  assert.equal(resized.fitted, false)
  assert.equal(resized.zoom, manual.zoom)
  assertClose(resized.panX, manual.panX + 50)
  assertClose(resized.panY, manual.panY + 30)
})

test('viewBoxTransform maps viewBox coordinates into viewport pixels', () => {
  const transform = viewBoxTransform(
    {
      zoom: 2,
      panX: 10,
      panY: 20,
      showGrid: true,
      fitted: false,
    },
    {
      minX: 2,
      minY: 3,
      width: 10,
      height: 10,
    },
  )
  assert.equal(transform, 'translate(10 20) scale(2) translate(-2 -3)')
})
