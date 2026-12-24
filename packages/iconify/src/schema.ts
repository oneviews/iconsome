export const ICONIFY_JSON_FILENAME = 'iconify.json' as const
export const ICONS_DIRECTORY_NAME = 'icons' as const

export const PREFIX_MIN_LENGTH = 2
export const PREFIX_MAX_LENGTH = 32
export const ICON_NAME_MAX_LENGTH = 64

export const PREFIX_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
export const ICON_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const RESERVED_PREFIXES = [
  'icons',
  'iconify',
  'iconsome',
  'sets',
  'index',
  'node_modules',
  'test',
  'tmp',
] as const

export const RESERVED_ICON_NAMES = [
  '__proto__',
  'constructor',
  'prototype',
] as const

export interface IconifyDimensions {
  width?: number
  height?: number
  left?: number
  top?: number
  right?: number
  bottom?: number
  rotate?: number
  hFlip?: boolean
  vFlip?: boolean
}

export interface IconifyIcon extends IconifyDimensions {
  /** Inner SVG markup (without the outer `<svg>` element). */
  body: string
  hidden?: boolean
}

export interface IconifyAlias extends IconifyDimensions {
  /** Name of an existing icon in the same namespace. */
  parent: string
  hidden?: boolean
}

export interface IconifyInfoAuthor {
  name: string
  url?: string
  email?: string
}

export interface IconifyInfoLicense {
  title: string
  spdx?: string
  url?: string
}

export interface IconifyInfo {
  name: string
  total?: number
  version?: string
  author?: IconifyInfoAuthor | IconifyInfoAuthor[]
  license?: IconifyInfoLicense | IconifyInfoLicense[]
  samples?: string[]
  height?: number | number[]
  category?: string
  tags?: string[]
  palette?: boolean | 'only'
}

/**
 * Iconify icon set JSON (`sets/<prefix>/iconify.json`).
 * Follows the Iconify collection format plus local rules documented in `sets/README.md`.
 */
export interface IconifyJSON extends IconifyDimensions {
  prefix: string
  info?: IconifyInfo
  icons: Record<string, IconifyIcon>
  aliases?: Record<string, IconifyAlias>
}

export type IconifyIconSet = IconifyJSON

export interface NamespacePaths {
  prefix: string
  directory: string
  iconifyJson: string
  iconsDirectory: string
}

export function getNamespacePaths(prefix: string, setsRoot: string = 'sets'): NamespacePaths {
  const root = setsRoot.replace(/\/+$/, '') || '.'
  const directory = `${root}/${prefix}`
  return {
    prefix,
    directory,
    iconifyJson: `${directory}/${ICONIFY_JSON_FILENAME}`,
    iconsDirectory: `${directory}/${ICONS_DIRECTORY_NAME}`,
  }
}

export function validatePrefixName(prefix: string): string[] {
  const errors: string[] = []
  if (prefix.length < PREFIX_MIN_LENGTH || prefix.length > PREFIX_MAX_LENGTH)
    errors.push(`prefix length must be ${PREFIX_MIN_LENGTH}-${PREFIX_MAX_LENGTH} characters, got ${prefix.length}`)
  if (!PREFIX_PATTERN.test(prefix))
    errors.push('prefix must use lowercase letters, digits and single hyphens, and start with a letter')
  if ((RESERVED_PREFIXES as readonly string[]).includes(prefix))
    errors.push(`prefix "${prefix}" is reserved`)
  return errors
}

export function isValidPrefixName(prefix: string): boolean {
  return validatePrefixName(prefix).length === 0
}

export function validateIconName(name: string): string[] {
  const errors: string[] = []
  if (name.length === 0) {
    errors.push('icon name must not be empty')
    return errors
  }
  if (name.length > ICON_NAME_MAX_LENGTH)
    errors.push(`icon name must be at most ${ICON_NAME_MAX_LENGTH} characters, got ${name.length}`)
  if (!ICON_NAME_PATTERN.test(name))
    errors.push('icon name must use lowercase letters, digits and single hyphens')
  if ((RESERVED_ICON_NAMES as readonly string[]).includes(name))
    errors.push(`icon name "${name}" is reserved`)
  return errors
}

export function isValidIconName(name: string): boolean {
  return validateIconName(name).length === 0
}

/** Finds prefixes that appear more than once (case-insensitive), sorted. */
export function findDuplicatePrefixes(prefixes: readonly string[]): string[] {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const prefix of prefixes) {
    const normalized = prefix.toLowerCase()
    if (seen.has(normalized))
      duplicates.add(normalized)
    else
      seen.add(normalized)
  }
  return [...duplicates].sort()
}

/** Finds names used by both `icons` and `aliases`, sorted. */
export function findIconNameConflicts(
  icons: Readonly<Record<string, unknown>>,
  aliases: Readonly<Record<string, unknown>> = {},
): string[] {
  const conflicts: string[] = []
  for (const name of Object.keys(icons)) {
    if (Object.hasOwn(aliases, name))
      conflicts.push(name)
  }
  return conflicts.sort()
}
