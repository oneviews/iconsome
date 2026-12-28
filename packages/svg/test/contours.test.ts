import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  booleanPolygons,
  flattenPathToPolygonShape,
  hasClosedSubpaths,
  inspectPathContours,
  parsePathData,
  pointInPolygonShape,
  polygonShapeToPathData,
  rewindContourShape,
  rewindPathToNonzero,
  ringSignedArea,
} from '../src/index.ts'

const OUTER_SAME = 'M0 0 H20 V20 H0 Z'
const INNER_SAME = 'M5 5 H15 V15 H5 Z'
const INNER_CURVED_SAME = 'M10 5 C15.5 5 15.5 15 10 15 C4.5 15 4.5 5 10 5 Z'

test('inspects contour closure, winding, nesting and holes', () => {
  const info = inspectPathContours(`${OUTER_SAME} ${INNER_SAME}`)
  assert.equal(info.subpathCount, 2)
  assert.equal(info.openSubpaths, 0)
  assert.equal(info.closed, true)
  assert.equal(info.rings.length, 2)
  assert.equal(info.rings[0]!.depth, 0)
  assert.equal(info.rings[0]!.isHole, false)
  assert.equal(info.rings[0]!.closed, true)
  assert.equal(info.rings[1]!.depth, 1)
  assert.equal(info.rings[1]!.isHole, true)
  assert.equal(info.rings[0]!.orientation, info.rings[1]!.orientation)
  assert.ok(Math.abs(info.rings[0]!.area) > Math.abs(info.rings[1]!.area))

  const open = inspectPathContours('M0 0 H10 V10')
  assert.equal(open.subpathCount, 1)
  assert.equal(open.openSubpaths, 1)
  assert.equal(open.closed, false)
  assert.equal(open.rings.length, 1)
  assert.equal(open.rings[0]!.closed, false)
  assert.equal(hasClosedSubpaths('M0 0 H10 V10'), false)
  assert.equal(hasClosedSubpaths(`${OUTER_SAME} ${INNER_SAME}`), true)
  assert.equal(hasClosedSubpaths(''), false)
})

test('rewinds polygon contours so outer and hole winding oppose under nonzero', () => {
  const shape = [
    [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 20 },
      { x: 0, y: 20 },
    ],
    [
      { x: 5, y: 5 },
      { x: 15, y: 5 },
      { x: 15, y: 15 },
      { x: 5, y: 15 },
    ],
  ]
  const rewound = rewindContourShape(shape)
  assert.equal(rewound.length, 2)
  assert.deepEqual(rewound[0], shape[0])
  assert.deepEqual(rewound[1], [...shape[1]!].reverse())
  assert.ok(ringSignedArea(rewound[0]!) > 0)
  assert.ok(ringSignedArea(rewound[1]!) < 0)

  const counter = rewindContourShape(shape, { outerOrientation: 'counter-clockwise' })
  assert.ok(ringSignedArea(counter[0]!) < 0)
  assert.ok(ringSignedArea(counter[1]!) > 0)
  assert.deepEqual(rewindContourShape(counter), rewound)
  assert.deepEqual(rewindContourShape(rewound), rewound)
})

test('rewinds path contours to nonzero winding while preserving curve commands', () => {
  const source = `${OUTER_SAME} ${INNER_SAME}`
  const rewound = rewindPathToNonzero(source)
  const info = inspectPathContours(rewound)
  assert.equal(info.rings.length, 2)
  assert.equal(info.rings[0]!.orientation, 'clockwise')
  assert.equal(info.rings[1]!.orientation, 'counter-clockwise')
  assert.equal(rewindPathToNonzero(rewound), rewound)

  const curved = rewindPathToNonzero(`${OUTER_SAME} ${INNER_CURVED_SAME}`)
  assert.ok(curved.includes('C'))
  assert.equal(parsePathData(curved).length > 0, true)
  const curvedInfo = inspectPathContours(curved)
  assert.equal(curvedInfo.rings.length, 2)
  assert.equal(curvedInfo.rings[0]!.orientation, 'clockwise')
  assert.equal(curvedInfo.rings[1]!.orientation, 'counter-clockwise')
})

test('exports polygon boolean primitives from @iconsome/svg', () => {
  const squareA = flattenPathToPolygonShape('M0 0 H10 V10 H0 Z')
  const squareB = flattenPathToPolygonShape('M5 5 H15 V15 H5 Z')
  const union = booleanPolygons(squareA, squareB, 'union')
  assert.equal(union.length, 1)
  assert.equal(pointInPolygonShape(union, { x: 2, y: 2 }), true)
  assert.equal(pointInPolygonShape(union, { x: 12, y: 12 }), true)
  assert.equal(pointInPolygonShape(union, { x: 14, y: 2 }), false)
  const pathData = polygonShapeToPathData(union)
  assert.ok(pathData.endsWith('Z'))
  assert.ok(Math.abs(Math.abs(ringSignedArea(union[0]!)) - 175) <= 1e-6)
})
