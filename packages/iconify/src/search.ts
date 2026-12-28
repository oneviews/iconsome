/**
 * Shared icon search query tokenizer/matcher (browser-safe; used by CLI and site).
 * Supports legacy iconsome syntax (space AND, `-` exclusion, quoted phrases) plus
 * fzf-lite operators: `!` exclusion, `|` OR, `^` prefix, `$` suffix.
 */
export interface SearchToken {
  value: string
  exclude: boolean
  phrase: boolean
  prefix?: true
  suffix?: true
  orWithPrevious?: true
}

export function tokenizeSearchQuery(query: string): SearchToken[] {
  const tokens: SearchToken[] = []
  let index = 0
  let pendingOr = false
  const length = query.length
  const isSpace = (char: string | undefined): boolean => char !== undefined && /\s/.test(char)
  const isSeparator = (char: string | undefined): boolean => char === undefined || isSpace(char) || char === '|'

  while (index < length) {
    while (index < length && isSpace(query[index]))
      index++
    if (index >= length)
      break
    if (query[index] === '|') {
      pendingOr = tokens.length > 0
      index++
      continue
    }

    let exclude = false
    if (query[index] === '-' || query[index] === '!') {
      if (!isSeparator(query[index + 1])) {
        exclude = true
        index++
      }
      else {
        index++
        continue
      }
    }

    let prefix = false
    if (query[index] === '^' && !isSeparator(query[index + 1])) {
      prefix = true
      index++
    }

    let phrase = false
    let suffix = false
    let value = ''
    if (query[index] === '"') {
      phrase = true
      index++
      while (index < length && query[index] !== '"') {
        value += query[index]
        index++
      }
      if (query[index] === '"')
        index++
      if (query[index] === '$' && isSeparator(query[index + 1])) {
        suffix = true
        index++
      }
    }
    else {
      const start = index
      while (index < length && !isSpace(query[index]) && query[index] !== '|')
        index++
      value = query.slice(start, index)
      if (value.length > 1 && value.endsWith('$')) {
        suffix = true
        value = value.slice(0, -1)
      }
    }

    value = value.trim().toLowerCase()
    if (value === '') {
      pendingOr = false
      continue
    }
    const token: SearchToken = { value, exclude, phrase }
    if (prefix)
      token.prefix = true
    if (suffix)
      token.suffix = true
    if (pendingOr && tokens.length > 0)
      token.orWithPrevious = true
    pendingOr = false
    tokens.push(token)
  }
  return tokens
}

export function matchesSearchTokens(haystack: string, tokens: readonly SearchToken[]): boolean {
  if (tokens.length === 0)
    return true
  const normalized = haystack.toLowerCase()
  const words = normalized.split(/\s+/).filter(Boolean)
  const groups: boolean[] = []
  for (const token of tokens) {
    const matched = matchToken(normalized, words, token)
    const value = token.exclude
      ? !matched
      : matched
    if (token.orWithPrevious && groups.length > 0)
      groups[groups.length - 1] = groups[groups.length - 1]! || value
    else
      groups.push(value)
  }
  return groups.every(Boolean)
}

export function matchesSearchQuery(haystack: string, query: string): boolean {
  return matchesSearchTokens(haystack, tokenizeSearchQuery(query))
}

function matchToken(normalized: string, words: readonly string[], token: SearchToken): boolean {
  const value = token.value
  if (token.prefix && token.suffix)
    return normalized === value || words.includes(value)
  if (token.prefix)
    return normalized.startsWith(value) || words.some(word => word.startsWith(value))
  if (token.suffix)
    return normalized.endsWith(value) || words.some(word => word.endsWith(value))
  return normalized.includes(value)
}
