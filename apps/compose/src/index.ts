import { EXPRESSION_PACKAGE_NAME } from '@iconsome/expression'
import { ICONIFY_PACKAGE_NAME } from '@iconsome/iconify'
import { LEXICON_PACKAGE_NAME } from '@iconsome/lexicon'
import { SVG_PACKAGE_NAME } from '@iconsome/svg'
import { UI_PACKAGE_NAME } from '@iconsome/ui'
import { WEAVE_PACKAGE_NAME } from '@iconsome/weave'

export const COMPOSE_APP_NAME = '@iconsome/compose' as const
export const COMPOSE_DEPENDS_ON = [
  SVG_PACKAGE_NAME,
  ICONIFY_PACKAGE_NAME,
  WEAVE_PACKAGE_NAME,
  LEXICON_PACKAGE_NAME,
  EXPRESSION_PACKAGE_NAME,
  UI_PACKAGE_NAME,
] as const
