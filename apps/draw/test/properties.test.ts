import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getRootElement, isSvgElement, parseSvg } from '@iconsome/svg'
import {
  EDITABLE_PROPERTIES,
  getCommonPropertyValue,
  isValidColorValue,
  validatePropertyValue,
} from '../src/index.ts'

test('accepts valid color values and rejects invalid ones', () => {
  for (const value of [
    'none',
    'currentColor',
    'transparent',
    '#fff',
    '#1234',
    '#112233',
    '#11223344',
    'red',
    'SteelBlue',
    'rgb(12, 34, 56)',
    'rgba(0 0 0 / 50%)',
    'hsl(120deg 50% 50%)',
    'var(--brand)',
  ]) {
    assert.equal(isValidColorValue(value), true, `expected ${value} to be valid`)
  }
  for (const value of [
    '',
    '   ',
    '#12',
    '#gggggg',
    'not-a-color',
    'rgb()',
    'javascript:alert(1)',
    'url(#gradient)',
    'url(http://x)',
    'red; background: blue',
  ]) {
    assert.equal(isValidColorValue(value), false, `expected ${value} to be invalid`)
  }
})

test('validatePropertyValue handles color properties', () => {
  assert.deepEqual(validatePropertyValue('fill', ' #2563eb '), { ok: true, value: '#2563eb' })
  assert.deepEqual(validatePropertyValue('stroke', ''), { ok: true, value: null })
  assert.deepEqual(validatePropertyValue('fill', 'nope'), {
    ok: false,
    message: '无效的颜色值（支持 none / currentColor / #hex / 颜色名 / rgb()）',
  })
})

test('validatePropertyValue validates numbers and ranges', () => {
  assert.deepEqual(validatePropertyValue('stroke-width', '2'), { ok: true, value: '2' })
  assert.deepEqual(validatePropertyValue('stroke-width', '0'), { ok: true, value: '0' })
  assert.deepEqual(validatePropertyValue('stroke-width', ''), { ok: true, value: null })
  assert.equal(validatePropertyValue('stroke-width', '-1').ok, false)
  assert.equal(validatePropertyValue('stroke-width', 'abc').ok, false)
  assert.equal(validatePropertyValue('stroke-width', 'Infinity').ok, false)

  assert.deepEqual(validatePropertyValue('opacity', '0.5'), { ok: true, value: '0.5' })
  assert.deepEqual(validatePropertyValue('fill-opacity', '1'), { ok: true, value: '1' })
  assert.deepEqual(validatePropertyValue('stroke-opacity', '0'), { ok: true, value: '0' })
  assert.equal(validatePropertyValue('opacity', '1.5').ok, false)
  assert.equal(validatePropertyValue('opacity', '-0.1').ok, false)
  assert.equal(validatePropertyValue('opacity', 'nan').ok, false)

  assert.deepEqual(validatePropertyValue('stroke-miterlimit', '4'), { ok: true, value: '4' })
  assert.deepEqual(validatePropertyValue('stroke-miterlimit', '1'), { ok: true, value: '1' })
  assert.equal(validatePropertyValue('stroke-miterlimit', '0.5').ok, false)
  assert.equal(validatePropertyValue('stroke-miterlimit', 'abc').ok, false)
  assert.deepEqual(validatePropertyValue('color', ' currentColor '), { ok: true, value: 'currentColor' })
  assert.equal(validatePropertyValue('color', 'url(#grad)').ok, false)
})

test('validatePropertyValue validates select properties and unknown keys', () => {
  assert.deepEqual(validatePropertyValue('stroke-linecap', 'round'), { ok: true, value: 'round' })
  assert.deepEqual(validatePropertyValue('stroke-linecap', ''), { ok: true, value: null })
  assert.equal(validatePropertyValue('stroke-linecap', 'flat').ok, false)
  assert.equal(validatePropertyValue('stroke-linejoin', 'bevel').ok, true)
  assert.equal(validatePropertyValue('stroke-linejoin', 'sharp').ok, false)
  assert.deepEqual(validatePropertyValue('fill-rule', 'evenodd'), { ok: true, value: 'evenodd' })
  assert.deepEqual(validatePropertyValue('fill-rule', 'nonzero'), { ok: true, value: 'nonzero' })
  assert.equal(validatePropertyValue('fill-rule', 'wind').ok, false)
  assert.deepEqual(validatePropertyValue('clip-rule', 'evenodd'), { ok: true, value: 'evenodd' })
  assert.deepEqual(validatePropertyValue('clip-rule', ''), { ok: true, value: null })
  assert.equal(validatePropertyValue('unknown', 'x').ok, false)
})

test('getCommonPropertyValue detects shared and mixed values', () => {
  const root = getRootElement(parseSvg('<svg><path fill="#111" stroke="red"/><circle fill="#111"/><rect fill="#222"/></svg>'))
  const elements = root.children.filter(isSvgElement)
  assert.deepEqual(getCommonPropertyValue(elements.slice(0, 2), 'fill'), { value: '#111', mixed: false })
  assert.deepEqual(getCommonPropertyValue(elements, 'fill'), { value: '', mixed: true })
  assert.deepEqual(getCommonPropertyValue(elements, 'stroke-width'), { value: '', mixed: false })
  assert.deepEqual(getCommonPropertyValue([], 'fill'), { value: '', mixed: false })
})

test('exposes editable property definitions', () => {
  const keys = EDITABLE_PROPERTIES.map(item => item.key)
  assert.deepEqual(keys, [
    'fill',
    'fill-rule',
    'stroke',
    'stroke-width',
    'stroke-linecap',
    'stroke-linejoin',
    'stroke-miterlimit',
    'opacity',
    'fill-opacity',
    'stroke-opacity',
    'color',
    'clip-rule',
  ])
})
