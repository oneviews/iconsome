export type AlignMode = 'left' | 'center-x' | 'right' | 'top' | 'middle' | 'bottom'
export type DistributeAxis = 'horizontal' | 'vertical'

export interface ArrangeBox {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export interface LayerOffset {
  id: string
  dx: number
  dy: number
}

/** Computes per-layer offsets to align boxes to the selection bounds (or a target rectangle). */
export function alignBoxes(boxes: ArrangeBox[], mode: AlignMode, bounds?: ArrangeBox): LayerOffset[] {
  if (boxes.length === 0)
    return []
  const reference = bounds ?? unionBounds(boxes)
  const centerX = reference.x + reference.width / 2
  const centerY = reference.y + reference.height / 2
  const right = reference.x + reference.width
  const bottom = reference.y + reference.height
  return boxes.map((box) => {
    let dx = 0
    let dy = 0
    switch (mode) {
      case 'left':
        dx = reference.x - box.x
        break
      case 'center-x':
        dx = centerX - (box.x + box.width / 2)
        break
      case 'right':
        dx = right - (box.x + box.width)
        break
      case 'top':
        dy = reference.y - box.y
        break
      case 'middle':
        dy = centerY - (box.y + box.height / 2)
        break
      case 'bottom':
        dy = bottom - (box.y + box.height)
        break
    }
    return {
      id: box.id,
      dx: roundOffset(dx),
      dy: roundOffset(dy),
    }
  })
}

/** Distributes 3+ boxes evenly between the first and last box centers along the chosen axis. */
export function distributeBoxes(boxes: ArrangeBox[], axis: DistributeAxis): LayerOffset[] {
  if (boxes.length < 3)
    return boxes.map(box => ({ id: box.id, dx: 0, dy: 0 }))
  const centerOf = (box: ArrangeBox): number => axis === 'horizontal'
    ? box.x + box.width / 2
    : box.y + box.height / 2
  const sorted = [...boxes].sort((a, b) => {
    const delta = centerOf(a) - centerOf(b)
    if (Math.abs(delta) > 1e-9)
      return delta
    return a.id < b.id
      ? -1
      : a.id > b.id
        ? 1
        : 0
  })
  const start = centerOf(sorted[0]!)
  const end = centerOf(sorted[sorted.length - 1]!)
  const step = (end - start) / (sorted.length - 1)
  const offsets = new Map<string, LayerOffset>()
  for (const box of boxes)
    offsets.set(box.id, { id: box.id, dx: 0, dy: 0 })
  for (let index = 1; index < sorted.length - 1; index++) {
    const box = sorted[index]!
    const target = start + step * index
    const delta = roundOffset(target - centerOf(box))
    offsets.set(box.id, {
      id: box.id,
      dx: axis === 'horizontal'
        ? delta
        : 0,
      dy: axis === 'vertical'
        ? delta
        : 0,
    })
  }
  return boxes.map(box => offsets.get(box.id)!)
}

function unionBounds(boxes: ArrangeBox[]): Pick<ArrangeBox, 'x' | 'y' | 'width' | 'height'> {
  const minX = Math.min(...boxes.map(box => box.x))
  const minY = Math.min(...boxes.map(box => box.y))
  const maxX = Math.max(...boxes.map(box => box.x + box.width))
  const maxY = Math.max(...boxes.map(box => box.y + box.height))
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

function roundOffset(value: number): number {
  const rounded = Math.round(value * 1e6) / 1e6
  return Object.is(rounded, -0)
    ? 0
    : rounded
}
