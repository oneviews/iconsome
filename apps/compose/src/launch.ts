export interface ComposeLaunch {
  namespace: string | null
  reference: string | null
  expression: string | null
}

const SEGMENT_PATTERN = /^[A-Z0-9][\w.-]*$/i

function parseReference(value: string): string | null {
  const separator = value.indexOf(':')
  if (separator <= 0 || separator === value.length - 1)
    return null
  const prefix = value.slice(0, separator)
  const name = value.slice(separator + 1)
  return SEGMENT_PATTERN.test(prefix) && SEGMENT_PATTERN.test(name)
    ? value
    : null
}

export function parseComposeLaunch(search: string): ComposeLaunch {
  const params = new URLSearchParams(search)
  const namespace = params.get('namespace')?.trim() ?? ''
  const add = params.get('add')?.trim() ?? ''
  const expression = params.get('expr')?.trim() ?? ''
  return {
    namespace: SEGMENT_PATTERN.test(namespace)
      ? namespace
      : null,
    reference: parseReference(add),
    expression: expression === ''
      ? null
      : expression,
  }
}
