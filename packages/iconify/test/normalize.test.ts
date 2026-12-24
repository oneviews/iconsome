import type { IconNormalizeErrorCode } from '../src/index.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseSvg } from '@iconsome/svg'
import {
  EXAMPLE_ICONIFY_JSON,
  IconNormalizeError,
  normalizedIconToSvg,
  normalizeIconSvg,
} from '../src/index.ts'

test('normalizes the example icon sources to their iconify.json entries', () => {
  const setsRoot = new URL('../../../sets/', import.meta.url)
  for (const [name, icon] of Object.entries(EXAMPLE_ICONIFY_JSON.icons)) {
    const source = readFileSync(new URL(`example/icons/${name}.svg`, setsRoot), 'utf8')
    const normalized = normalizeIconSvg(source)
    assert.deepEqual(normalized, {
      body: icon.body,
      width: EXAMPLE_ICONIFY_JSON.width,
      height: EXAMPLE_ICONIFY_JSON.height,
    })
  }
})

test('moves root presentation attributes onto a wrapper group', () => {
  const normalized = normalizeIconSvg('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M0 0h24"/></svg>')
  assert.deepEqual(normalized, {
    width: 24,
    height: 24,
    body: '<g fill="none" stroke="currentColor" stroke-width="2"><path d="M0 0h24"/></g>',
  })
})

test('normalizes non-zero viewBox origins with a translation wrapper', () => {
  const normalized = normalizeIconSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 3 10 20"><rect x="2" y="3" width="10" height="20" fill="#ff0000"/></svg>')
  assert.deepEqual(normalized, {
    width: 10,
    height: 20,
    body: '<g transform="translate(-2 -3)"><rect fill="#ff0000" height="20" width="10" x="2" y="3"/></g>',
  })
  assert.equal(normalizeIconSvg(normalizedIconToSvg(normalized)).body, normalized.body)
})

test('strips non-standard attributes, editor metadata and unsafe content', () => {
  const source = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 24 24" width="24" height="24" data-name="Layer 1" aria-hidden="true" focusable="false" onload="alert(1)">
  <title>Title</title>
  <desc>Description</desc>
  <metadata>meta</metadata>
  <script>alert(1)</script>
  <g id="layer1" inkscape:label="Layer 1" data-foo="bar" aria-label="x" onclick="bad()">
    <!-- comment -->
    <defs>
      <linearGradient id="grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="24" y2="0" gradientTransform="rotate(0)" custom="drop">
        <stop offset="0%" stop-color="#ff0000" stop-opacity="1"/>
        <stop offset="100%" stop-color="rgb(0, 0, 255)"/>
      </linearGradient>
      <clipPath id="clip"><rect x="0" y="0" width="24" height="24"/></clipPath>
    </defs>
    <path d="M0 0h24" fill="url(#grad)" stroke="currentColor" style="stroke-width:2" class="icon-path" transform="scale(1)" stroke-dasharray="2 2" vector-effect="non-scaling-stroke" bogus="1"/>
    <use xlink:href="#shape" x="1" y="2"/>
    <use href="javascript:alert(1)" x="3"/>
    <circle cx="12" cy="12" r="3" fill="#00ff00"/>
    <text x="1" y="2"> Hello </text>
    <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>
  </g>
</svg>`

  const normalized = normalizeIconSvg(source)
  assert.equal(normalized.width, 24)
  assert.equal(normalized.height, 24)
  const body = normalized.body
  assert.ok(body.includes('<g id="layer1">'))
  assert.ok(body.includes('<linearGradient gradientTransform="rotate(0)" gradientUnits="userSpaceOnUse" id="grad" x1="0" x2="24" y1="0" y2="0">'))
  assert.ok(body.includes('<stop offset="0%" stop-color="#ff0000" stop-opacity="1"/>'))
  assert.ok(body.includes('<stop offset="100%" stop-color="rgb(0, 0, 255)"/>'))
  assert.ok(body.includes('<path class="icon-path" d="M0 0h24" fill="url(#grad)" stroke="currentColor" stroke-dasharray="2 2" style="stroke-width:2" transform="scale(1)" vector-effect="non-scaling-stroke"/>'))
  assert.ok(body.includes('<use href="#shape" x="1" y="2"/>'))
  assert.ok(body.includes('<use x="3"/>'))
  assert.ok(body.includes('<circle cx="12" cy="12" fill="#00ff00" r="3"/>'))
  assert.ok(body.includes('<text x="1" y="2"> Hello </text>'))

  for (const forbidden of [
    'Title',
    'Description',
    'metadata',
    'script',
    'foreignObject',
    'inkscape',
    'data-foo',
    'aria-',
    'onclick',
    'onload',
    'bogus',
    'custom',
    'javascript:',
    '<!--',
  ])
    assert.equal(body.includes(forbidden), false, `body must not contain ${forbidden}`)

  assert.doesNotThrow(() => parseSvg(normalizedIconToSvg(normalized)))
})

test('normalizes attribute order, quotes and empty elements deterministically', () => {
  const normalized = normalizeIconSvg(`<svg viewBox='0 0 24 24'><rect y='1' x='0' width='5' height='5'></rect><g></g></svg>`)
  assert.equal(normalized.body, '<rect height="5" width="5" x="0" y="1"/><g/>')
})

test('preserves color values without rewriting them', () => {
  const source = '<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="black" stroke="#123456"/><path d="M0 0" fill="none" stroke="currentColor"/><circle cx="2" cy="2" r="1" fill="rgba(1, 2, 3, 0.5)" style="color: red"/></svg>'
  const body = normalizeIconSvg(source).body
  assert.ok(body.includes('fill="black"'))
  assert.ok(body.includes('stroke="#123456"'))
  assert.ok(body.includes('fill="none"'))
  assert.ok(body.includes('stroke="currentColor"'))
  assert.ok(body.includes('fill="rgba(1, 2, 3, 0.5)"'))
  assert.ok(body.includes('style="color: red"'))
})

test('combines root transforms and viewBox translation', () => {
  const normalized = normalizeIconSvg('<svg viewBox="2 3 24 24" transform="translate(1 2)" fill="none"><path d="M0 0h24"/></svg>')
  assert.equal(normalized.body, '<g fill="none" transform="translate(1 2) translate(-2 -3)"><path d="M0 0h24"/></g>')
})

test('normalization is idempotent for repeated calls and re-normalized output', () => {
  const source = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32" fill="none">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient></defs>
  <g transform="translate(4 2)" stroke="currentColor" stroke-width="2"><path d="M0 0h40v28H0z" fill="url(#g)"/><circle cx="24" cy="16" r="6"/></g>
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
