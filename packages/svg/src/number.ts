const NUMBER_AT = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/iy

export interface NumberMatch {
  value: number
  end: number
}

export function readNumberAt(source: string, index: number): NumberMatch | null {
  NUMBER_AT.lastIndex = index
  const match = NUMBER_AT.exec(source)
  if (!match)
    return null
  const value = Number(match[0])
  if (!Number.isFinite(value))
    return null
  return { value, end: index + match[0].length }
}

export function isSeparator(char: string): boolean {
  return char === ',' || char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f'
}
