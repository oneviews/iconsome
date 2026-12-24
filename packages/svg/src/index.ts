export { SvgParseError } from './errors.ts'
export { normalizeSvg, normalizeSvgText } from './normalize.ts'
export type { SvgNormalizeOptions } from './normalize.ts'
export { parseSvg } from './parse.ts'
export { serializeSvg } from './serialize.ts'
export type { SvgSerializeOptions } from './serialize.ts'
export { getRootElement, isSvgElement } from './types.ts'
export type {
  SvgAttribute,
  SvgCdata,
  SvgComment,
  SvgDoctype,
  SvgDocument,
  SvgElement,
  SvgNode,
  SvgProcessingInstruction,
  SvgText,
} from './types.ts'

export const SVG_PACKAGE_NAME = '@iconsome/svg' as const
