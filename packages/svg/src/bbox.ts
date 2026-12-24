import type { Matrix, Point } from './matrix.ts'
import type { PathCommand, SvgArcCommand } from './path.ts'
import type { SvgDocument, SvgElement, SvgNode } from './types.ts'
import { applyMatrix, identityMatrix, multiplyMatrices, parseTransformList, translateMatrix } from './matrix.ts'
import { isSeparator, readNumberAt } from './number.ts'
import { endpointToCenterParameters, parsePathData, transformPathCommands } from './path.ts'
import { getAttribute, isSvgElement } from './types.ts'

export interface BBox {
  x: number
  y: number
  width: number
  height: number
}

export interface ElementBBoxOptions {
  /** Document used to resolve `<use href="#id">` references. */
  document?: SvgDocument
}

type IncludePoint = (x: number, y: number) => void

const CONTAINER_ELEMENTS = new Set(['svg', 'g', 'a', 'switch', 'symbol'])

export function computePathBBox(commands: PathCommand[]): BBox | null {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  let hasPoint = false

  const include: IncludePoint = (x, y) => {
    hasPoint = true
    if (x < minX)
      minX = x
    if (x > maxX)
      maxX = x
    if (y < minY)
      minY = y
    if (y > maxY)
      maxY = y
  }

  let cx = 0
  let cy = 0
  let subpathX = 0
  let subpathY = 0
  let lastCubicControl: Point | null = null
  let lastQuadraticControl: Point | null = null

  for (const command of commands) {
    switch (command.type) {
      case 'M': {
        include(command.x, command.y)
        cx = command.x
        cy = command.y
        subpathX = cx
        subpathY = cy
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
      case 'L': {
        include(command.x, command.y)
        cx = command.x
        cy = command.y
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
      case 'H': {
        include(command.x, cy)
        cx = command.x
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
      case 'V': {
        include(cx, command.y)
        cy = command.y
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
      case 'C': {
        include(command.x, command.y)
        includeCubicExtrema(cx, cy, command.x1, command.y1, command.x2, command.y2, command.x, command.y, include)
        cx = command.x
        cy = command.y
        lastCubicControl = { x: command.x2, y: command.y2 }
        lastQuadraticControl = null
        break
      }
      case 'S': {
        const control1 = lastCubicControl
          ? { x: 2 * cx - lastCubicControl.x, y: 2 * cy - lastCubicControl.y }
          : { x: cx, y: cy }
        include(command.x, command.y)
        includeCubicExtrema(cx, cy, control1.x, control1.y, command.x2, command.y2, command.x, command.y, include)
        cx = command.x
        cy = command.y
        lastCubicControl = { x: command.x2, y: command.y2 }
        lastQuadraticControl = null
        break
      }
      case 'Q': {
        include(command.x, command.y)
        includeQuadraticExtrema(cx, cy, command.x1, command.y1, command.x, command.y, include)
        cx = command.x
        cy = command.y
        lastQuadraticControl = { x: command.x1, y: command.y1 }
        lastCubicControl = null
        break
      }
      case 'T': {
        const control: Point = lastQuadraticControl
          ? { x: 2 * cx - lastQuadraticControl.x, y: 2 * cy - lastQuadraticControl.y }
          : { x: cx, y: cy }
        include(command.x, command.y)
        includeQuadraticExtrema(cx, cy, control.x, control.y, command.x, command.y, include)
        cx = command.x
        cy = command.y
        lastQuadraticControl = control
        lastCubicControl = null
        break
      }
      case 'A': {
        include(command.x, command.y)
        includeArcExtrema(cx, cy, command, include)
        cx = command.x
        cy = command.y
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
      case 'Z': {
        cx = subpathX
        cy = subpathY
        lastCubicControl = null
        lastQuadraticControl = null
        break
      }
    }
  }

  if (!hasPoint)
    return null
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

export function unionBBox(a: BBox | null, b: BBox | null): BBox | null {
  if (!a)
    return b
  if (!b)
    return a
  const minX = Math.min(a.x, b.x)
  const minY = Math.min(a.y, b.y)
  const maxX = Math.max(a.x + a.width, b.x + b.width)
  const maxY = Math.max(a.y + a.height, b.y + b.height)
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

/** Returns the axis-aligned bounding box of the four transformed corners of `bbox`. */
export function transformBBox(bbox: BBox, matrix: Matrix): BBox {
  const corners = [
    applyMatrix(matrix, { x: bbox.x, y: bbox.y }),
    applyMatrix(matrix, { x: bbox.x + bbox.width, y: bbox.y }),
    applyMatrix(matrix, { x: bbox.x + bbox.width, y: bbox.y + bbox.height }),
    applyMatrix(matrix, { x: bbox.x, y: bbox.y + bbox.height }),
  ]
  return bboxOfPoints(corners) ?? { x: 0, y: 0, width: 0, height: 0 }
}

/**
 * Computes the bbox of an element in its parent coordinate system, applying the element's own
 * `transform` attribute as well as descendant transforms. Pass `document` to resolve `<use>`.
 */
export function computeElementBBox(element: SvgElement, options: ElementBBoxOptions = {}): BBox | null {
  return elementBBoxInternal(element, identityMatrix(), options.document, 0)
}

function elementBBoxInternal(
  element: SvgElement,
  inherited: Matrix,
  document: SvgDocument | undefined,
  depth: number,
): BBox | null {
  if (depth > 32)
    return null

  const transformValue = getAttribute(element, 'transform')
  const localTransform = transformValue
    ? parseTransformList(transformValue)
    : identityMatrix()
  const matrix = multiplyMatrices(inherited, localTransform)

  switch (element.name) {
    case 'path': {
      const d = getAttribute(element, 'd')
      if (!d)
        return null
      return computePathBBox(transformPathCommands(parsePathData(d), matrix))
    }
    case 'rect': {
      const x = readLength(element, 'x', 0)
      const y = readLength(element, 'y', 0)
      const width = readLength(element, 'width', 0)
      const height = readLength(element, 'height', 0)
      return bboxOfPoints([
        applyMatrix(matrix, { x, y }),
        applyMatrix(matrix, { x: x + width, y }),
        applyMatrix(matrix, { x: x + width, y: y + height }),
        applyMatrix(matrix, { x, y: y + height }),
      ])
    }
    case 'circle': {
      const cx = readLength(element, 'cx', 0)
      const cy = readLength(element, 'cy', 0)
      const r = readLength(element, 'r', 0)
      if (r <= 0)
        return null
      return ellipseBBox(cx, cy, r, r, matrix)
    }
    case 'ellipse': {
      const cx = readLength(element, 'cx', 0)
      const cy = readLength(element, 'cy', 0)
      const rx = readLength(element, 'rx', 0)
      const ry = readLength(element, 'ry', 0)
      if (rx <= 0 || ry <= 0)
        return null
      return ellipseBBox(cx, cy, rx, ry, matrix)
    }
    case 'line': {
      const x1 = readLength(element, 'x1', 0)
      const y1 = readLength(element, 'y1', 0)
      const x2 = readLength(element, 'x2', 0)
      const y2 = readLength(element, 'y2', 0)
      return bboxOfPoints([
        applyMatrix(matrix, { x: x1, y: y1 }),
        applyMatrix(matrix, { x: x2, y: y2 }),
      ])
    }
    case 'polyline':
    case 'polygon': {
      const points = parsePoints(getAttribute(element, 'points') ?? '')
      if (points.length === 0)
        return null
      return bboxOfPoints(points.map(point => applyMatrix(matrix, point)))
    }
    case 'use': {
      const href = getAttribute(element, 'href') ?? getAttribute(element, 'xlink:href')
      if (!href || !href.startsWith('#') || !document)
        return null
      const target = findElementById(document, href.slice(1))
      if (!target)
        return null
      const x = readLength(element, 'x', 0)
      const y = readLength(element, 'y', 0)
      const useMatrix = multiplyMatrices(matrix, translateMatrix(x, y))
      return elementBBoxInternal(target, useMatrix, document, depth + 1)
    }
    default: {
      if (!CONTAINER_ELEMENTS.has(element.name))
        return null
      let result: BBox | null = null
      for (const child of element.children) {
        if (!isSvgElement(child))
          continue
        result = unionBBox(result, elementBBoxInternal(child, matrix, document, depth + 1))
      }
      return result
    }
  }
}

function includeCubicExtrema(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  include: IncludePoint,
): void {
  const ts = cubicExtremaParameters(x0, x1, x2, x3)
  for (const t of cubicExtremaParameters(y0, y1, y2, y3))
    ts.push(t)
  for (const t of ts) {
    include(cubicAt(x0, x1, x2, x3, t), cubicAt(y0, y1, y2, y3, t))
  }
}

function cubicExtremaParameters(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = -p0 + 3 * p1 - 3 * p2 + p3
  const b = p0 - 2 * p1 + p2
  const c = p1 - p0
  const result: number[] = []
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) {
      const t = -c / (2 * b)
      if (t > 0 && t < 1)
        result.push(t)
    }
    return result
  }
  const discriminant = b * b - a * c
  if (discriminant < 0)
    return result
  const root = Math.sqrt(discriminant)
  for (const t of [(-b + root) / a, (-b - root) / a]) {
    if (t > 0 && t < 1)
      result.push(t)
  }
  return result
}

function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3
}

function includeQuadraticExtrema(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  include: IncludePoint,
): void {
  for (const t of [
    quadraticExtremaParameter(x0, x1, x2),
    quadraticExtremaParameter(y0, y1, y2),
  ]) {
    if (t > 0 && t < 1)
      include(quadraticAt(x0, x1, x2, t), quadraticAt(y0, y1, y2, t))
  }
}

function quadraticExtremaParameter(p0: number, p1: number, p2: number): number {
  const denominator = p0 - 2 * p1 + p2
  if (Math.abs(denominator) < 1e-12)
    return Number.NaN
  return (p0 - p1) / denominator
}

function quadraticAt(p0: number, p1: number, p2: number, t: number): number {
  const mt = 1 - t
  return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2
}

function includeArcExtrema(x0: number, y0: number, arc: SvgArcCommand, include: IncludePoint): void {
  const center = endpointToCenterParameters(x0, y0, arc)
  if (!center)
    return

  const cosPhi = Math.cos(center.phi)
  const sinPhi = Math.sin(center.phi)

  const candidates: number[] = []
  const xPhase = Math.atan2(-center.ry * sinPhi, center.rx * cosPhi)
  const yPhase = Math.atan2(center.ry * cosPhi, center.rx * sinPhi)
  candidates.push(xPhase, xPhase + Math.PI, yPhase, yPhase + Math.PI)

  for (const angle of candidates) {
    if (!angleInSweep(angle, center.theta1, center.deltaTheta))
      continue
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    include(
      center.cx + center.rx * cosPhi * cos - center.ry * sinPhi * sin,
      center.cy + center.rx * sinPhi * cos + center.ry * cosPhi * sin,
    )
  }
}

function angleInSweep(angle: number, start: number, delta: number): boolean {
  if (Math.abs(delta) >= 2 * Math.PI - 1e-12)
    return true
  if (delta >= 0)
    return normalizeAngle(angle - start) <= delta + 1e-12
  return normalizeAngle(start - angle) <= -delta + 1e-12
}

function normalizeAngle(angle: number): number {
  const twoPi = 2 * Math.PI
  const result = angle % twoPi
  return result < 0
    ? result + twoPi
    : result
}

function ellipseBBox(cx: number, cy: number, rx: number, ry: number, matrix: Matrix): BBox {
  const [a, b, c, d, e, f] = matrix
  const centerX = a * cx + c * cy + e
  const centerY = b * cx + d * cy + f
  const halfWidth = Math.hypot(a * rx, c * ry)
  const halfHeight = Math.hypot(b * rx, d * ry)
  return {
    x: centerX - halfWidth,
    y: centerY - halfHeight,
    width: halfWidth * 2,
    height: halfHeight * 2,
  }
}

function bboxOfPoints(points: Point[]): BBox | null {
  if (points.length === 0)
    return null
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const point of points) {
    if (point.x < minX)
      minX = point.x
    if (point.x > maxX)
      maxX = point.x
    if (point.y < minY)
      minY = point.y
    if (point.y > maxY)
      maxY = point.y
  }
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

function parsePoints(source: string): Point[] {
  const numbers: number[] = []
  let pos = 0
  while (pos < source.length) {
    if (isSeparator(source.charAt(pos))) {
      pos++
      continue
    }
    const number = readNumberAt(source, pos)
    if (!number)
      throw new Error(`Invalid points data at position ${pos}`)
    numbers.push(number.value)
    pos = number.end
  }
  const points: Point[] = []
  for (let i = 0; i + 1 < numbers.length; i += 2)
    points.push({ x: numbers[i]!, y: numbers[i + 1]! })
  return points
}

function readLength(element: SvgElement, name: string, fallback: number): number {
  const value = getAttribute(element, name)
  if (value === undefined)
    return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed)
    ? parsed
    : fallback
}

function findElementById(doc: SvgDocument, id: string): SvgElement | undefined {
  const search = (nodes: SvgNode[]): SvgElement | undefined => {
    for (const node of nodes) {
      if (!isSvgElement(node))
        continue
      if (getAttribute(node, 'id') === id)
        return node
      const found = search(node.children)
      if (found)
        return found
    }
    return undefined
  }
  return search(doc.children)
}
