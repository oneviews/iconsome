import { ICONIFY_PACKAGE_NAME } from '@iconsome/iconify/meta'
import { LEXICON_PACKAGE_NAME } from '@iconsome/lexicon'
import { UI_PACKAGE_NAME } from '@iconsome/ui'

export const SITE_APP_NAME = '@iconsome/site' as const
export const SITE_DEPENDS_ON = [
  ICONIFY_PACKAGE_NAME,
  LEXICON_PACKAGE_NAME,
  UI_PACKAGE_NAME,
] as const
