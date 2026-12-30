import type { IconNormalizeErrorCode } from '../src/index.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseSvg } from '@iconsome/svg'
import {
  IconNormalizeError,
  normalizedIconToSvg,
  normalizeIconSvg,
} from '../src/index.ts'

test('normalizes Carbon namespace sources to their iconify.json entries', () => {
  const setsRoot = new URL('../../../sets/', import.meta.url)
  const manifest = JSON.parse(readFileSync(new URL('carbon/iconify.json', setsRoot), 'utf8')) as {
    width: number
    height: number
    icons: Record<string, { body: string }>
  }
  for (const name of ['checkmark', 'favorite', 'home']) {
    const icon = manifest.icons[name]!
    const source = readFileSync(new URL(`carbon/icons/${name}.svg`, setsRoot), 'utf8')
    const normalized = normalizeIconSvg(source)
    assert.deepEqual(normalized, {
      body: icon.body,
      width: manifest.width,
      height: manifest.height,
    })
  }
})

test('pushes root presentation attributes onto canonical paths', () => {
  const normalized = normalizeIconSvg('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M0 0h24"/></svg>')
  assert.deepEqual(normalized, {
    width: 24,
    height: 24,
    body: '<path d="M0 0 H24" fill="none" stroke="currentColor" stroke-width="2"/>',
  })
})

test('normalizes non-zero viewBox origins and basic shapes into paths', () => {
  const normalized = normalizeIconSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 3 10 20"><rect x="2" y="3" width="10" height="20" fill="#ff0000"/></svg>')
  assert.deepEqual(normalized, {
    width: 10,
    height: 20,
    body: '<path d="M0 0 L10 0 L10 20 L0 20 Z" fill="#ff0000"/>',
  })
  assert.equal(normalizeIconSvg(normalizedIconToSvg(normalized)).body, normalized.body)
})

test('drops non-rendering content and strips non-canonical attributes', () => {
  const source = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" data-name="Layer 1" aria-hidden="true" onload="alert(1)">
  <title>Title</title>
  <desc>Description</desc>
  <metadata>meta</metadata>
  <script>alert(1)</script>
  <defs><linearGradient id="grad"/></defs>
  <g id="layer1" inkscape:label="Layer 1" data-foo="bar" onload="bad()">
    <!-- comment -->
    <path d="M0 0h24" fill="currentColor" stroke="currentColor" style="stroke-width:2" class="icon-path" transform="scale(1)" stroke-dasharray="2 2" vector-effect="non-scaling-stroke" bogus="1"/>
    <circle cx="12" cy="12" r="3" fill="#00ff00"/>
    <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>
  </g>
</svg>`

  const normalized = normalizeIconSvg(source)
  assert.equal(normalized.width, 24)
  assert.equal(normalized.height, 24)
  const body = normalized.body
  assert.equal(body.includes('<g'), false)
  assert.equal(body.includes('<circle'), false)
  assert.equal(body.includes('<path '), true)
  assert.equal(body.includes('stroke-width="2"'), true)
  assert.equal(body.includes('fill="currentColor"'), true)
  assert.equal(body.includes('fill="#00ff00"'), true)

  for (const forbidden of [
    'Title',
    'Description',
    'metadata',
    'script',
    'foreignObject',
    'inkscape',
    'data-foo',
    'aria-',
    'onload',
    'class=',
    'style=',
    'bogus',
    'linearGradient',
    '<!--',
  ])
    assert.equal(body.includes(forbidden), false, `body must not contain ${forbidden}`)

  assert.doesNotThrow(() => parseSvg(normalizedIconToSvg(normalized)))
})

test('normalizes shape geometry, attribute order and quotes deterministically', () => {
  const normalized = normalizeIconSvg(`<svg viewBox='0 0 24 24'><rect y='1' x='0' width='5' height='5' fill='currentColor'></rect><g></g></svg>`)
  assert.equal(normalized.body, '<path d="M0 1 H5 V6 H0 Z" fill="currentColor"/>')
})

test('preserves color values and converts inline style to presentation attributes', () => {
  const source = '<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="black" stroke="#123456"/><path d="M0 0" fill="none" stroke="currentColor"/><circle cx="2" cy="2" r="1" fill="rgba(1, 2, 3, 0.5)" style="color: red"/></svg>'
  const body = normalizeIconSvg(source).body
  assert.ok(body.includes('fill="black"'))
  assert.ok(body.includes('stroke="#123456"'))
  assert.ok(body.includes('fill="none"'))
  assert.ok(body.includes('stroke="currentColor"'))
  assert.ok(body.includes('fill="rgba(1, 2, 3, 0.5)"'))
  assert.ok(body.includes('color="red"'))
  assert.equal(body.includes('style='), false)
})

test('combines root transforms and viewBox translation in path coordinates', () => {
  const normalized = normalizeIconSvg('<svg viewBox="2 3 24 24" transform="translate(1 2)" fill="none"><path d="M0 0h24"/></svg>')
  assert.equal(normalized.body, '<path d="M-1 -1 L23 -1" fill="none"/>')
})

test('normalization is idempotent for repeated calls and re-normalized output', () => {
  const source = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32" fill="none">
  <g transform="translate(4 2)" stroke="currentColor" stroke-width="2"><rect x="0" y="0" width="40" height="28" fill="currentColor"/><circle cx="24" cy="16" r="6"/></g>
</svg>`
  const first = normalizeIconSvg(source)
  const second = normalizeIconSvg(source)
  assert.deepEqual(second, first)
  const roundTrip = normalizeIconSvg(normalizedIconToSvg(first))
  assert.deepEqual(roundTrip, first)
})

function assertNormalizeError(source: string, code: IconNormalizeErrorCode, pattern: RegExp): void {
  assert.throws(() => normalizeIconSvg(source), (error: unknown) => {
    assert.ok(error instanceof IconNormalizeError)
    assert.ok(error instanceof Error)
    assert.equal(error.code, code)
    assert.match(error.message, pattern)
    return true
  })
}

test('rejects empty input, invalid XML and non-svg roots', () => {
  assertNormalizeError('', 'empty', /为空/)
  assertNormalizeError('   \n\t ', 'empty', /为空/)
  assertNormalizeError('<svg viewBox="0 0 24 24"><path', 'invalid-svg', /SVG 解析失败/)
  assertNormalizeError('<g viewBox="0 0 24 24"><path d="M0 0"/></g>', 'invalid-root', /根元素必须是 <svg>/)
})

test('rejects missing or invalid viewBox', () => {
  assertNormalizeError('<svg width="24" height="24"><path d="M0 0h24"/></svg>', 'missing-viewbox', /viewBox/)
  assertNormalizeError('<svg viewBox="0 0 24"><path d="M0 0h24"/></svg>', 'invalid-viewbox', /viewBox/)
  assertNormalizeError('<svg viewBox="0 0 0 24"><path d="M0 0h24"/></svg>', 'invalid-viewbox', /viewBox/)
  assertNormalizeError('<svg viewBox="0 0 24 -4"><path d="M0 0h24"/></svg>', 'invalid-viewbox', /viewBox/)
  assertNormalizeError('<svg viewBox="0 0 a b"><path d="M0 0h24"/></svg>', 'invalid-viewbox', /viewBox/)
})

test('rejects SVGs without renderable content', () => {
  assertNormalizeError('<svg viewBox="0 0 24 24"></svg>', 'empty-body', /图形内容/)
  assertNormalizeError('<svg viewBox="0 0 24 24"><!-- only comment --><title>x</title></svg>', 'empty-body', /图形内容/)
  assertNormalizeError('<svg viewBox="0 0 24 24"><defs><rect width="10" height="10"/></defs></svg>', 'empty-body', /图形内容/)
  assertNormalizeError('<svg viewBox="0 0 24 24"><script>alert(1)</script></svg>', 'empty-body', /图形内容/)
})

test('rejects unsupported SVG elements and paint references', () => {
  assertNormalizeError('<svg viewBox="0 0 24 24"><text x="1" y="2">hello</text></svg>', 'unsupported-svg', /不支持/)
  assertNormalizeError('<svg viewBox="0 0 24 24"><use href="#x"/></svg>', 'unsupported-svg', /不支持/)
  assertNormalizeError('<svg viewBox="0 0 24 24"><path d="M0 0" fill="url(#grad)"/></svg>', 'unsupported-svg', /不支持/)
  assertNormalizeError('<svg viewBox="0 0 24 24"><path d="not-a-path"/></svg>', 'invalid-geometry', /规范化失败/)
})
