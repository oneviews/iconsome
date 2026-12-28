import type { IconifyInfo, IconifyJSON } from './schema.ts'
import { normalizedIconToSvg } from './normalize.ts'

export interface PreviewIcon {
  name: string
  body: string
  width: number
  height: number
  svg: string
  hidden: boolean
}

export interface PreviewAlias {
  name: string
  parent: string
}

export interface PreviewNamespace {
  prefix: string
  name: string
  version: string | null
  total: number
  width: number
  height: number
  info: IconifyInfo
  icons: PreviewIcon[]
  aliases: PreviewAlias[]
}

export interface PreviewIndexEntry {
  prefix: string
  name: string
  version: string | null
  total: number
  iconCount: number
  aliasCount: number
  width: number
  height: number
}

export interface PreviewIndex {
  namespaces: PreviewIndexEntry[]
}

/** Builds deterministic preview data from a canonical Iconify JSON artifact. */
export function createPreviewNamespace(artifact: IconifyJSON): PreviewNamespace {
  const width = artifact.width ?? 16
  const height = artifact.height ?? 16
  const icons: PreviewIcon[] = Object.keys(artifact.icons).sort(compareStrings).map((name) => {
    const icon = artifact.icons[name]!
    const iconWidth = icon.width ?? width
    const iconHeight = icon.height ?? height
    return {
      name,
      body: icon.body,
      width: iconWidth,
      height: iconHeight,
      svg: normalizedIconToSvg({ body: icon.body, width: iconWidth, height: iconHeight }),
      hidden: icon.hidden === true,
    }
  })
  const aliases: PreviewAlias[] = Object.keys(artifact.aliases ?? {}).sort(compareStrings).map(name => ({
    name,
    parent: artifact.aliases![name]!.parent,
  }))
  return {
    prefix: artifact.prefix,
    name: artifact.info?.name ?? artifact.prefix,
    version: artifact.info?.version ?? null,
    total: icons.length + aliases.length,
    width,
    height,
    info: artifact.info ?? { name: artifact.prefix },
    icons,
    aliases,
  }
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}
