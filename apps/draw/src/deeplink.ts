export type DrawLaunch
  = | { kind: 'none' }
    | { kind: 'icon', reference: string, path: string, fileName: string }
    | { kind: 'svg', path: string, fileName: string }

const REFERENCE_PATTERN = /^[A-Z0-9][\w.-]*:[A-Z0-9][\w.-]*$/i
const ICON_PATH_PATTERN = /^\/icons\/[\w%.~/-]+\.svg$/

function launchFileName(path: string): string {
  const segment = path.split('/').pop() ?? ''
  try {
    return decodeURIComponent(segment) || 'icon.svg'
  }
  catch {
    return segment || 'icon.svg'
  }
}

function isSafeIconPath(value: string): boolean {
  if (!value.startsWith('/icons/') || !ICON_PATH_PATTERN.test(value))
    return false
  if (value.includes('..') || value.includes('//'))
    return false
  return true
}

export function parseDrawLaunch(search: string): DrawLaunch {
  const params = new URLSearchParams(search)
  const icon = params.get('icon')?.trim() ?? ''
  if (REFERENCE_PATTERN.test(icon)) {
    const [prefix, name] = icon.split(':')
    const path = `/icons/${encodeURIComponent(prefix!)}/${encodeURIComponent(name!)}.svg`
    return {
      kind: 'icon',
      reference: icon,
      path,
      fileName: `${name}.svg`,
    }
  }
  const svg = params.get('svg')?.trim() ?? ''
  if (isSafeIconPath(svg)) {
    return {
      kind: 'svg',
      path: svg,
      fileName: launchFileName(svg),
    }
  }
  return { kind: 'none' }
}
