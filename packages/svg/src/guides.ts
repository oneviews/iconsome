export interface GuideBox {
  x: number
  y: number
  width: number
  height: number
}

export interface SnapGuide {
  axis: 'x' | 'y'
  position: number
}

export interface GuideSnapResult {
  adjustmentX: number
  adjustmentY: number
  guides: SnapGuide[]
}

interface AxisSnap {
  adjustment: number
  position: number | null
}

/** Snaps a moving box to nearby box edges/centers and canvas bounds (legacy origin-0 signature). */
export function computeGuideSnap(
  moving: GuideBox | null,
  others: readonly GuideBox[],
  delta: { dx: number, dy: number },
  canvasWidth: number,
  canvasHeight: number,
  threshold = 0.75,
): GuideSnapResult {
  return computeGuideSnapInBox(moving, others, delta, {
    x: 0,
    y: 0,
    width: canvasWidth,
    height: canvasHeight,
  }, threshold)
}

/** Snaps a moving box to nearby box edges/centers and a canvas box (supports non-zero canvas origin). */
export function computeGuideSnapInBox(
  moving: GuideBox | null,
  others: readonly GuideBox[],
  delta: { dx: number, dy: number },
  canvas: GuideBox,
  threshold = 0.75,
): GuideSnapResult {
  if (!moving || threshold < 0 || !Number.isFinite(threshold))
    return { adjustmentX: 0, adjustmentY: 0, guides: [] }
  const xTargets = [
    canvas.x,
    canvas.x + canvas.width / 2,
    canvas.x + canvas.width,
    ...others.flatMap(box => [box.x, box.x + box.width / 2, box.x + box.width]),
  ]
  const yTargets = [
    canvas.y,
    canvas.y + canvas.height / 2,
    canvas.y + canvas.height,
    ...others.flatMap(box => [box.y, box.y + box.height / 2, box.y + box.height]),
  ]
  const x = snapAxis(
    [
      moving.x + delta.dx,
      moving.x + delta.dx + moving.width / 2,
      moving.x + delta.dx + moving.width,
    ],
    xTargets,
    threshold,
  )
  const y = snapAxis(
    [
      moving.y + delta.dy,
      moving.y + delta.dy + moving.height / 2,
      moving.y + delta.dy + moving.height,
    ],
    yTargets,
    threshold,
  )
  const guides: SnapGuide[] = []
  if (x.position !== null) {
    guides.push({
      axis: 'x',
      position: round6(x.position),
    })
  }
  if (y.position !== null) {
    guides.push({
      axis: 'y',
      position: round6(y.position),
    })
  }
  return {
    adjustmentX: round6(x.adjustment),
    adjustmentY: round6(y.adjustment),
    guides,
  }
}

function snapAxis(edges: number[], targets: number[], threshold: number): AxisSnap {
  let bestAdjustment = 0
  let bestDistance = Number.POSITIVE_INFINITY
  let bestPosition: number | null = null
  for (const target of targets) {
    for (const edge of edges) {
      const diff = target - edge
      const distance = Math.abs(diff)
      if (distance <= threshold && distance < bestDistance - 1e-9) {
        bestDistance = distance
        bestAdjustment = diff
        bestPosition = target
      }
    }
  }
  return {
    adjustment: bestPosition === null
      ? 0
      : bestAdjustment,
    position: bestPosition,
  }
}

function round6(value: number): number {
  const rounded = Math.round(value * 1e6) / 1e6
  return Object.is(rounded, -0)
    ? 0
    : rounded
}
