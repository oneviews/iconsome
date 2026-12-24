import { ICONIFY_PACKAGE_NAME } from '@iconsome/iconify'
import { SVG_PACKAGE_NAME } from '@iconsome/svg'

export const WEAVE_PACKAGE_NAME = '@iconsome/weave' as const
export const WEAVE_DEPENDS_ON = [SVG_PACKAGE_NAME, ICONIFY_PACKAGE_NAME] as const
