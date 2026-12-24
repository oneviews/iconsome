import { isSeparator, readNumberAt } from './number.ts'

export interface Point {
  x: number
  y: number
}

/**
 * 2D affine matrix `[a, b, c, d, e, f]`:
 * `x' = a * x + c * y + e`, `y' = b * x + d * y + f`.
 */
export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number]

export function identityMatrix(): Matrix {
  return [1, 0, 0, 1, 0, 0]
}

/** Returns `left * right`, i.e. the transform that applies `right` first and then `left`. */
export function multiplyMatrices(left: Matrix, right: Matrix): Matrix {
  const [la, lb, lc, ld, le, lf] = left
  const [ra, rb, rc, rd, re, rf] = right
  return [
    la * ra + lc * rb,
    lb * ra + ld * rb,
    la * rc + lc * rd,
    lb * rc + ld * rd,
    la * re + lc * rf + le,
    lb * re + ld * rf + lf,
  ]
}

export function translateMatrix(tx: number, ty: number = 0): Matrix {
  return [1, 0, 0, 1, tx, ty]
}

export function scaleMatrix(sx: number, sy: number = sx): Matrix {
  return [sx, 0, 0, sy, 0, 0]
}

export function rotateMatrix(angleDegrees: number, cx: number = 0, cy: number = 0): Matrix {
  const radians = (angleDegrees * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const rotation: Matrix = [cos, sin, -sin, cos, 0, 0]
  if (cx === 0 && cy === 0)
    return rotation
  return multiplyMatrices(translateMatrix(cx, cy), multiplyMatrices(rotation, translateMatrix(-cx, -cy)))
}

export function skewXMatrix(angleDegrees: number): Matrix {
  return [
    1,
    0,
    Math.tan((angleDegrees * Math.PI) / 180),
    1,
    0,
    0,
  ]
}

export function skewYMatrix(angleDegrees: number): Matrix {
  return [
    1,
    Math.tan((angleDegrees * Math.PI) / 180),
    0,
    1,
    0,
    0,
  ]
}

export function invertMatrix(matrix: Matrix): Matrix | null {
  const [a, b, c, d, e, f] = matrix
  const det = a * d - b * c
  if (Math.abs(det) < 1e-12)
    return null
  return [
    d / det,
    -b / det,
    -c / det,
    a / det,
    (c * f - d * e) / det,
    (b * e - a * f) / det,
  ]
}

export function applyMatrix(matrix: Matrix, point: Point): Point {
  const [a, b, c, d, e, f] = matrix
  return {
    x: a * point.x + c * point.y + e,
    y: b * point.x + d * point.y + f,
  }
}

export function isIdentityMatrix(matrix: Matrix): boolean {
  const [a, b, c, d, e, f] = matrix
  const eps = 1e-12
  return Math.abs(a - 1) < eps
    && Math.abs(b) < eps
    && Math.abs(c) < eps
    && Math.abs(d - 1) < eps
    && Math.abs(e) < eps
    && Math.abs(f) < eps
}

const TRANSFORM_NAME = /^[A-Z]+/i

export function parseTransformList(transform: string): Matrix {
  let result = identityMatrix()
  let pos = 0
  const length = transform.length
  const skip = (): void => {
    while (pos < length && isSeparator(transform.charAt(pos)))
      pos++
  }

  skip()
  while (pos < length) {
    const nameMatch = TRANSFORM_NAME.exec(transform.slice(pos))
    if (!nameMatch)
      throw new Error(`Invalid transform at position ${pos}`)
    const name = nameMatch[0]
    pos += name.length
    skip()
    if (transform.charAt(pos) !== '(')
      throw new Error(`Expected "(" after transform "${name}"`)
    pos++

    const args: number[] = []
    const skipWhitespace = (): void => {
      while (pos < length && /\s/.test(transform.charAt(pos)))
        pos++
    }
    skipWhitespace()
    if (transform.charAt(pos) !== ')') {
      for (;;) {
        const number = readNumberAt(transform, pos)
        if (!number)
          throw new Error(`Invalid number in transform "${name}" at position ${pos}`)
        args.push(number.value)
        pos = number.end

        let sawComma = false
        for (;;) {
          const char = transform.charAt(pos)
          if (/\s/.test(char)) {
            pos++
            continue
          }
          if (char === ',') {
            if (sawComma)
              throw new Error(`Unexpected "," in transform "${name}" at position ${pos}`)
            sawComma = true
            pos++
            continue
          }
          break
        }

        if (pos >= length)
          throw new Error(`Unterminated transform "${name}"`)
        if (transform.charAt(pos) === ')') {
          if (sawComma)
            throw new Error(`Trailing "," in transform "${name}"`)
          pos++
          break
        }
      }
    }
    else {
      pos++
    }

    result = multiplyMatrices(result, buildTransform(name, args))
    skip()
  }

  return result
}

function buildTransform(name: string, args: number[]): Matrix {
  switch (name) {
    case 'translate': {
      if (args.length !== 1 && args.length !== 2)
        throw new Error(`Transform "translate" expects 1 or 2 arguments, got ${args.length}`)
      return translateMatrix(args[0]!, args[1] ?? 0)
    }
    case 'scale': {
      if (args.length !== 1 && args.length !== 2)
        throw new Error(`Transform "scale" expects 1 or 2 arguments, got ${args.length}`)
      return scaleMatrix(args[0]!, args[1] ?? args[0]!)
    }
    case 'rotate': {
      if (args.length !== 1 && args.length !== 3)
        throw new Error(`Transform "rotate" expects 1 or 3 arguments, got ${args.length}`)
      return rotateMatrix(args[0]!, args[1] ?? 0, args[2] ?? 0)
    }
    case 'skewX': {
      if (args.length !== 1)
        throw new Error(`Transform "skewX" expects 1 argument, got ${args.length}`)
      return skewXMatrix(args[0]!)
    }
    case 'skewY': {
      if (args.length !== 1)
        throw new Error(`Transform "skewY" expects 1 argument, got ${args.length}`)
      return skewYMatrix(args[0]!)
    }
    case 'matrix': {
      if (args.length !== 6)
        throw new Error(`Transform "matrix" expects 6 arguments, got ${args.length}`)
      const [a, b, c, d, e, f] = args
      return [a!, b!, c!, d!, e!, f!]
    }
    default:
      throw new Error(`Unknown transform function "${name}"`)
  }
}
