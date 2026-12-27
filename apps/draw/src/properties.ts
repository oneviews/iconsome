import type { SvgElement } from '@iconsome/svg'
import { getAttribute } from '@iconsome/svg'

export interface SelectOption {
  value: string
  label: string
}

export interface PropertyDefinition {
  key: string
  label: string
  type: 'color' | 'number' | 'select'
  placeholder?: string
  options?: readonly SelectOption[]
}

export type PropertyValidation
  = | { ok: true, value: string | null }
    | { ok: false, message: string }

export interface CommonPropertyValue {
  value: string
  mixed: boolean
}

export const EDITABLE_PROPERTIES: readonly PropertyDefinition[] = [
  {
    key: 'fill',
    label: '填充',
    type: 'color',
    placeholder: 'none / currentColor / #hex / 颜色名',
  },
  {
    key: 'fill-rule',
    label: '填充规则',
    type: 'select',
    options: [
      { value: 'nonzero', label: 'nonzero' },
      { value: 'evenodd', label: 'evenodd' },
    ],
  },
  {
    key: 'stroke',
    label: '描边',
    type: 'color',
    placeholder: 'none / currentColor / #hex / 颜色名',
  },
  {
    key: 'stroke-width',
    label: '描边宽度',
    type: 'number',
    placeholder: '≥ 0',
  },
  {
    key: 'stroke-linecap',
    label: '线帽',
    type: 'select',
    options: [
      { value: 'butt', label: 'butt' },
      { value: 'round', label: 'round' },
      { value: 'square', label: 'square' },
    ],
  },
  {
    key: 'stroke-linejoin',
    label: '拐角',
    type: 'select',
    options: [
      { value: 'miter', label: 'miter' },
      { value: 'round', label: 'round' },
      { value: 'bevel', label: 'bevel' },
    ],
  },
  {
    key: 'stroke-miterlimit',
    label: '斜接限制',
    type: 'number',
    placeholder: '≥ 1',
  },
  {
    key: 'opacity',
    label: '不透明度',
    type: 'number',
    placeholder: '0 – 1',
  },
  {
    key: 'fill-opacity',
    label: '填充不透明度',
    type: 'number',
    placeholder: '0 – 1',
  },
  {
    key: 'stroke-opacity',
    label: '描边不透明度',
    type: 'number',
    placeholder: '0 – 1',
  },
  {
    key: 'color',
    label: '当前颜色',
    type: 'color',
    placeholder: 'currentColor / #hex / 颜色名',
  },
  {
    key: 'clip-rule',
    label: '裁剪规则',
    type: 'select',
    options: [
      { value: 'nonzero', label: 'nonzero' },
      { value: 'evenodd', label: 'evenodd' },
    ],
  },
]

const COLOR_KEYWORDS = new Set([
  'none',
  'transparent',
  'currentcolor',
  'context-fill',
  'context-stroke',
  'inherit',
])

const NAMED_COLORS = new Set(`
aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod
darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon
darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue
dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod
gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen
lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink
lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime
limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen
mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose
moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen
paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red
rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue
slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white
whitesmoke yellow yellowgreen
`.trim().split(/\s+/))

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const FUNCTION_COLOR = /^(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\([0-9+.%/\sa-z,-]+\)$/i
const CSS_VAR = /^var\(\s*--[\w-]+\s*\)$/i

export function isValidColorValue(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed)
    return false
  const lower = trimmed.toLowerCase()
  if (COLOR_KEYWORDS.has(lower) || NAMED_COLORS.has(lower))
    return true
  return HEX_COLOR.test(trimmed) || FUNCTION_COLOR.test(trimmed) || CSS_VAR.test(trimmed)
}

export function validatePropertyValue(key: string, raw: string): PropertyValidation {
  const definition = EDITABLE_PROPERTIES.find(item => item.key === key)
  if (!definition)
    return { ok: false, message: `未知属性：${key}` }

  const trimmed = raw.trim()
  if (trimmed === '')
    return { ok: true, value: null }

  switch (definition.type) {
    case 'color': {
      if (!isValidColorValue(trimmed))
        return { ok: false, message: '无效的颜色值（支持 none / currentColor / #hex / 颜色名 / rgb()）' }
      return { ok: true, value: trimmed }
    }
    case 'number': {
      const value = Number(trimmed)
      if (!Number.isFinite(value))
        return { ok: false, message: '请输入有效数字' }
      if (key === 'stroke-width') {
        if (value < 0)
          return { ok: false, message: '描边宽度必须是不小于 0 的数字' }
        return {
          ok: true,
          value: String(value),
        }
      }
      if (key === 'stroke-miterlimit') {
        if (value < 1)
          return { ok: false, message: '斜接限制必须是不小于 1 的数字' }
        return {
          ok: true,
          value: String(value),
        }
      }
      if (value < 0 || value > 1)
        return { ok: false, message: '不透明度必须是 0 到 1 之间的数字' }
      return {
        ok: true,
        value: String(value),
      }
    }
    case 'select': {
      const allowed = definition.options?.some(option => option.value === trimmed) ?? false
      if (!allowed)
        return { ok: false, message: '无效的选项' }
      return { ok: true, value: trimmed }
    }
  }
}

export function getCommonPropertyValue(elements: readonly SvgElement[], key: string): CommonPropertyValue {
  if (elements.length === 0)
    return { value: '', mixed: false }
  const values = elements.map(element => getAttribute(element, key) ?? '')
  const first = values[0] ?? ''
  const mixed = values.some(value => value !== first)
  return {
    value: mixed ? '' : first,
    mixed,
  }
}
