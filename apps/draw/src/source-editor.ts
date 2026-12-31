import type { SvgDocument } from '@iconsome/svg'
import type { DrawWorkspaceState } from './workspace.ts'
import { canonicalizeSvgDocument, serializeSvg } from '@iconsome/svg'
import { loadWorkspaceSvg } from './workspace.ts'

export type SvgSourceParseResult
  = | { ok: true, document: SvgDocument, formatted: string }
    | { ok: false, error: string }

/** Formats a canonical SVG document with 2-space indentation. */
export function formatSvgDocument(document: SvgDocument): string {
  return serializeSvg(document, { indent: 2 })
}

/** Parses edited SVG source into a canonical draw document without mutating workspace state. */
export function parseSvgSource(source: string, fileName: string): SvgSourceParseResult {
  try {
    const document = loadWorkspaceSvg(source, fileName).document
    return {
      ok: true,
      document,
      formatted: formatSvgDocument(document),
    }
  }
  catch (error) {
    return {
      ok: false,
      error: error instanceof Error
        ? error.message
        : String(error),
    }
  }
}

/** Serializes the current draw document as canonical formatted editable SVG source. */
export function serializeSvgSource(state: DrawWorkspaceState): string {
  return formatSvgDocument(canonicalizeSvgDocument(state.document, { precision: 4 }))
}

type TagToken
  = | { kind: 'text', value: string }
    | { kind: 'comment', value: string }
    | { kind: 'tag', value: string }

function tokenizeSvg(source: string): TagToken[] {
  const tokens: TagToken[] = []
  let index = 0
  while (index < source.length) {
    const lt = source.indexOf('<', index)
    if (lt < 0) {
      tokens.push({
        kind: 'text',
        value: source.slice(index),
      })
      break
    }
    if (lt > index) {
      tokens.push({
        kind: 'text',
        value: source.slice(index, lt),
      })
    }
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4)
      const stop = end < 0
        ? source.length
        : end + 3
      tokens.push({
        kind: 'comment',
        value: source.slice(lt, stop),
      })
      index = stop
      continue
    }
    let cursor = lt + 1
    let quote: string | null = null
    while (cursor < source.length) {
      const char = source[cursor]!
      if (quote) {
        if (char === quote)
          quote = null
      }
      else if (char === '"' || char === '\'') {
        quote = char
      }
      else if (char === '>') {
        cursor++
        break
      }
      cursor++
    }
    tokens.push({
      kind: 'tag',
      value: source.slice(lt, cursor),
    })
    index = cursor
  }
  return tokens
}

function escapeHighlightText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function tokenSpan(className: string, value: string): string {
  return `<span class="${className}">${escapeHighlightText(value)}</span>`
}

function highlightTag(tag: string): string {
  let output = ''
  let index = 0
  const length = tag.length
  const punctuation = (char: string) => {
    output += tokenSpan('source-tok-punct', char)
  }
  const name = (className: string, stopPattern: (char: string) => boolean) => {
    const start = index
    while (index < length && !stopPattern(tag[index]!))
      index++
    if (index > start)
      output += tokenSpan(className, tag.slice(start, index))
  }
  if (tag.startsWith('<!') || tag.startsWith('<?')) {
    punctuation('<')
    index = 1
    name('source-tok-tag', char => char === '>' || /\s/.test(char))
    output += escapeHighlightText(tag.slice(index))
    return output
  }
  punctuation('<')
  index = 1
  if (tag[index] === '/') {
    punctuation('/')
    index++
  }
  name('source-tok-tag', char => char === '>' || char === '/' || /\s/.test(char))
  while (index < length) {
    const char = tag[index]!
    if (char === '>') {
      punctuation('>')
      index++
      continue
    }
    if (char === '/' && tag[index + 1] === '>') {
      punctuation('/>')
      index += 2
      continue
    }
    if (/\s/.test(char)) {
      const start = index
      while (index < length && /\s/.test(tag[index]!))
        index++
      output += escapeHighlightText(tag.slice(start, index))
      continue
    }
    if (char === '=') {
      punctuation('=')
      index++
      continue
    }
    const attrStart = index
    while (index < length) {
      const current = tag[index]!
      if (current === '=' || current === '>' || current === '/' || /\s/.test(current))
        break
      index++
    }
    if (index === attrStart) {
      output += escapeHighlightText(char)
      index++
      continue
    }
    output += tokenSpan('source-tok-attr', tag.slice(attrStart, index))
    if (tag[index] === '=') {
      punctuation('=')
      index++
      const valueStart = index
      const quote = tag[index]
      if (quote === '"' || quote === '\'') {
        index++
        while (index < length) {
          if (tag[index] === quote) {
            index++
            break
          }
          index++
        }
      }
      else {
        while (index < length && !/[\s>]/.test(tag[index]!))
          index++
      }
      if (index > valueStart)
        output += tokenSpan('source-tok-string', tag.slice(valueStart, index))
    }
  }
  return output
}

/** Highlights SVG source into safe HTML spans for the editor overlay. */
export function highlightSvgSource(source: string): string {
  let output = ''
  for (const token of tokenizeSvg(source)) {
    if (token.kind === 'comment')
      output += tokenSpan('source-tok-comment', token.value)
    else if (token.kind === 'tag')
      output += highlightTag(token.value)
    else
      output += escapeHighlightText(token.value)
  }
  return output
}
