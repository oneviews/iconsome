export const RELATION_GRID_SIZE = 16
export const RELATION_VISUAL_BYTES = RELATION_GRID_SIZE * RELATION_GRID_SIZE / 8

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const BASE64_LOOKUP = new Int16Array(128).fill(-1)
for (let index = 0; index < BASE64_ALPHABET.length; index++)
  BASE64_LOOKUP[BASE64_ALPHABET.charCodeAt(index)] = index

/** Encodes 16 rows of 16-bit masks as a 44-character base64 string (32 bytes). */
export function encodeVisualRows(rows: Uint16Array): string {
  const bytes = new Uint8Array(RELATION_VISUAL_BYTES)
  for (let row = 0; row < RELATION_GRID_SIZE; row++) {
    const value = rows[row] ?? 0
    bytes[row * 2] = value & 0xFF
    bytes[row * 2 + 1] = (value >> 8) & 0xFF
  }
  let output = ''
  for (let index = 0; index < bytes.length; index += 3) {
    const b0 = bytes[index]!
    const b1 = bytes[index + 1] ?? 0
    const b2 = bytes[index + 2] ?? 0
    output += BASE64_ALPHABET[b0 >> 2]!
    output += BASE64_ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)]!
    output += index + 1 < bytes.length
      ? BASE64_ALPHABET[((b1 & 0x0F) << 2) | (b2 >> 6)]!
      : '='
    output += index + 2 < bytes.length
      ? BASE64_ALPHABET[b2 & 0x3F]!
      : '='
  }
  return output
}

/** Decodes a 16×16 base64 visual descriptor; throws on malformed input. */
export function decodeVisualRows(encoded: string): Uint16Array {
  if (typeof encoded !== 'string' || encoded.length !== 44 || !encoded.endsWith('='))
    throw new Error('Invalid visual descriptor')
  const bytes = new Uint8Array(RELATION_VISUAL_BYTES)
  let offset = 0
  for (let index = 0; index < encoded.length; index += 4) {
    const c0 = BASE64_LOOKUP[encoded.charCodeAt(index)] ?? -1
    const c1 = BASE64_LOOKUP[encoded.charCodeAt(index + 1)] ?? -1
    const c2 = encoded[index + 2] === '='
      ? 0
      : BASE64_LOOKUP[encoded.charCodeAt(index + 2)] ?? -1
    const c3 = encoded[index + 3] === '='
      ? 0
      : BASE64_LOOKUP[encoded.charCodeAt(index + 3)] ?? -1
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0)
      throw new Error('Invalid visual descriptor')
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3
    if (offset < bytes.length)
      bytes[offset++] = (triple >> 16) & 0xFF
    if (offset < bytes.length)
      bytes[offset++] = (triple >> 8) & 0xFF
    if (offset < bytes.length)
      bytes[offset++] = triple & 0xFF
  }
  const rows = new Uint16Array(RELATION_GRID_SIZE)
  for (let row = 0; row < RELATION_GRID_SIZE; row++)
    rows[row] = (bytes[row * 2] ?? 0) | ((bytes[row * 2 + 1] ?? 0) << 8)
  return rows
}

export function countBits(value: number): number {
  let bits = value >>> 0
  bits = bits - ((bits >>> 1) & 0x55555555)
  bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333)
  return (((bits + (bits >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24
}

export function countRowBits(rows: Uint16Array): number {
  let total = 0
  for (let row = 0; row < RELATION_GRID_SIZE; row++)
    total += countBits(rows[row]!)
  return total
}

export type VisualTransform
  = | 'identity'
    | 'hflip'
    | 'vflip'
    | 'rot180'
    | 'transpose'
    | 'rot90'
    | 'rot270'
    | 'antitranspose'

export const VISUAL_TRANSFORMS: readonly VisualTransform[] = [
  'identity',
  'hflip',
  'vflip',
  'rot180',
  'transpose',
  'rot90',
  'rot270',
  'antitranspose',
]

/** Transforms a 16×16 row-major grid according to a dihedral symmetry. */
export function transformVisualRows(rows: Uint16Array, transform: VisualTransform): Uint16Array {
  if (transform === 'identity')
    return rows
  const result = new Uint16Array(RELATION_GRID_SIZE)
  for (let y = 0; y < RELATION_GRID_SIZE; y++) {
    for (let x = 0; x < RELATION_GRID_SIZE; x++) {
      if ((rows[y]! & (1 << x)) === 0)
        continue
      let tx = x
      let ty = y
      switch (transform) {
        case 'hflip':
          tx = RELATION_GRID_SIZE - 1 - x
          break
        case 'vflip':
          ty = RELATION_GRID_SIZE - 1 - y
          break
        case 'rot180':
          tx = RELATION_GRID_SIZE - 1 - x
          ty = RELATION_GRID_SIZE - 1 - y
          break
        case 'transpose':
          tx = y
          ty = x
          break
        case 'rot90':
          tx = RELATION_GRID_SIZE - 1 - y
          ty = x
          break
        case 'rot270':
          tx = y
          ty = RELATION_GRID_SIZE - 1 - x
          break
        case 'antitranspose':
          tx = RELATION_GRID_SIZE - 1 - y
          ty = RELATION_GRID_SIZE - 1 - x
          break
      }
      result[ty]! |= 1 << tx
    }
  }
  return result
}

/** Returns best Dice similarity across all dihedral transforms of the candidate. */
export function visualDiceSimilarity(
  queryRows: Uint16Array,
  queryPop: number,
  candidateRows: Uint16Array,
  candidatePop: number,
): number {
  if (queryPop === 0 || candidatePop === 0)
    return 0
  let best = 0
  for (const transform of VISUAL_TRANSFORMS) {
    const rows = transform === 'identity'
      ? queryRows
      : transformVisualRows(queryRows, transform)
    let intersection = 0
    for (let row = 0; row < RELATION_GRID_SIZE; row++)
      intersection += countBits((rows[row] ?? 0) & (candidateRows[row] ?? 0))
    if (intersection === 0)
      continue
    const dice = (2 * intersection) / (queryPop + candidatePop)
    if (dice > best)
      best = dice
  }
  return best
}
