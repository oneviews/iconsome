export interface SourcePosition {
  line: number
  column: number
}

export function positionAt(source: string, offset: number): SourcePosition {
  let line = 1
  let column = 1
  const end = Math.min(Math.max(offset, 0), source.length)
  for (let i = 0; i < end; i++) {
    if (source.charAt(i) === '\n') {
      line++
      column = 1
    }
    else {
      column++
    }
  }
  return { line, column }
}

export class SvgParseError extends Error {
  readonly offset: number
  readonly line: number
  readonly column: number

  constructor(message: string, source: string, offset: number) {
    const { line, column } = positionAt(source, offset)
    super(`${message} at line ${line}, column ${column}`)
    this.name = 'SvgParseError'
    this.offset = offset
    this.line = line
    this.column = column
  }
}
