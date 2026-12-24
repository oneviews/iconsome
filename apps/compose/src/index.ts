import { ICONIFY_PACKAGE_NAME } from '@iconsome/iconify'
import { SVG_PACKAGE_NAME } from '@iconsome/svg'
import { WEAVE_PACKAGE_NAME } from '@iconsome/weave'

export const COMPOSE_APP_NAME = '@iconsome/compose' as const
export const COMPOSE_DEPENDS_ON = [
  SVG_PACKAGE_NAME,
  ICONIFY_PACKAGE_NAME,
  WEAVE_PACKAGE_NAME,
] as const
