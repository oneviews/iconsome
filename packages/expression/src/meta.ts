import { ICONIFY_PACKAGE_NAME } from '@iconsome/iconify/meta'
import { LEXICON_PACKAGE_NAME } from '@iconsome/lexicon'
import { SVG_PACKAGE_NAME } from '@iconsome/svg'
import { WEAVE_PACKAGE_NAME } from '@iconsome/weave'

export const EXPRESSION_PACKAGE_NAME = '@iconsome/expression' as const
export const EXPRESSION_DEPENDS_ON = [
  SVG_PACKAGE_NAME,
  ICONIFY_PACKAGE_NAME,
  WEAVE_PACKAGE_NAME,
  LEXICON_PACKAGE_NAME,
] as const
