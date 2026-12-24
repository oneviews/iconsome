import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getRootElement, isSvgElement, parseSvg, serializeSvg, SvgParseError } from '../src/index.ts'

const ICON_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<!-- exported from design tool -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="24" height="24" viewBox="0 0 24 24" fill="none">
  <title>a &amp; b &lt; c</title>
  <g stroke="currentColor" stroke-width="2">
    <path d="M4 12h16M12 4v16" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="3"/>
    <rect x="2" y="2" width="20" height="20" rx="4"></rect>
    <use xlink:href="#icon"/>
  </g>
  <text x="1" y="2">hello &amp; world</text>
</svg>
`

const DOCTYPE_SVG = `<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><style><![CDATA[.a{fill:red}]]></style></svg>
`

test('parses a typical icon into an AST', () => {
  const doc = parseSvg(ICON_SVG)
  const root = getRootElement(doc)

  assert.equal(root.name, 'svg')
  assert.equal(root.selfClosing, false)
  assert.deepEqual(
    root.attributes.map(attr => [attr.name, attr.value]),
    [
      ['xmlns', 'http://www.w3.org/2000/svg'],
      ['xmlns:xlink', 'http://www.w3.org/1999/xlink'],
      ['width', '24'],
      ['height', '24'],
      ['viewBox', '0 0 24 24'],
      ['fill', 'none'],
    ],
  )

  const g = root.children.filter(isSvgElement).find(child => child.name === 'g')
  assert.ok(g)
  const shapes = g.children.filter(isSvgElement).map(el => el.name)
  assert.deepEqual(shapes, ['path', 'circle', 'rect', 'use'])

  const [path, circle, rect, use] = g.children.filter(isSvgElement)
  assert.equal(path?.selfClosing, true)
  assert.equal(circle?.selfClosing, true)
  assert.equal(rect?.selfClosing, false)
  assert.equal(use?.selfClosing, true)
  assert.deepEqual(use?.attributes, [
    { name: 'xlink:href', value: '#icon', quote: '"' },
  ])
})

test('round-trips a typical icon byte for byte', () => {
  assert.equal(serializeSvg(parseSvg(ICON_SVG)), ICON_SVG)
})

test('round-trips doctype, processing instruction and CDATA', () => {
  assert.equal(serializeSvg(parseSvg(DOCTYPE_SVG)), DOCTYPE_SVG)
})

test('decodes entities and preserves quote styles per attribute', () => {
  const source = `<svg data-label="a &amp; &quot;b&quot;" data-single='it&apos;s &lt;ok&gt;' data-num="&#65;&#x42;"><text>1 &lt; 2 &amp;&amp; 3 &gt; 2</text></svg>`
  const doc = parseSvg(source)
  const root = getRootElement(doc)
  assert.deepEqual(root.attributes, [
    { name: 'data-label', value: 'a & "b"', quote: '"' },
    { name: 'data-single', value: 'it\'s <ok>', quote: '\'' },
    { name: 'data-num', value: 'AB', quote: '"' },
  ])
  const textEl = root.children.find(isSvgElement)
  assert.ok(textEl && textEl.name === 'text')
  const text = textEl.children[0]
  assert.ok(text && text.type === 'text')
  assert.equal(text.value, '1 < 2 && 3 > 2')
  assert.equal(
    serializeSvg(doc),
    `<svg data-label="a &amp; &quot;b&quot;" data-single='it&apos;s &lt;ok>' data-num="AB"><text>1 &lt; 2 &amp;&amp; 3 > 2</text></svg>`,
  )
})

test('preserves whitespace-only text nodes and comments', () => {
  const source = `<svg>\n  <!-- note -->\n  <path d="M0 0"/>\n</svg>`
  const doc = parseSvg(source)
  const root = getRootElement(doc)
  assert.deepEqual(root.children.map(child => child.type), [
    'text',
    'comment',
    'text',
    'element',
    'text',
  ])
  assert.equal(serializeSvg(doc), source)
})

test('decodes numeric character references including astral code points', () => {
  const doc = parseSvg('<svg><text>&#x1F600;</text></svg>')
  const root = getRootElement(doc)
  const textEl = root.children.find(isSvgElement)
  assert.ok(textEl && textEl.name === 'text')
  const text = textEl.children[0]
  assert.ok(text && text.type === 'text')
  assert.equal(text.value, '\u{1F600}')
})

test('reports line and column for parse errors', () => {
  assert.throws(() => parseSvg('<svg>\n  <g>\n</svg>'), (error: unknown) => {
    assert.ok(error instanceof SvgParseError)
    assert.equal(error.line, 3)
    assert.equal(error.column, 1)
    assert.match(error.message, /Mismatched closing tag <\/svg>, expected <\/g>/)
    return true
  })
})

interface InvalidCase {
  name: string
  source: string
  message: RegExp
}

const invalidCases: InvalidCase[] = [
  { name: 'empty input', source: '', message: /Missing root element/ },
  { name: 'text outside root', source: 'hello<svg/>', message: /Text is not allowed outside the root element/ },
  { name: 'multiple roots', source: '<svg/><svg/>', message: /Only one root element is allowed/ },
  { name: 'unclosed element', source: '<svg><g></g>', message: /Unclosed element <svg>/ },
  { name: 'unclosed start tag', source: '<svg', message: /Unterminated start tag <svg>/ },
  { name: 'unexpected closing tag', source: '</svg>', message: /Unexpected closing tag/ },
  { name: 'duplicate attribute', source: '<svg id="a" id="b"/>', message: /Duplicate attribute "id"/ },
  { name: 'missing equals', source: '<svg id/>', message: /Expected "=" after attribute "id"/ },
  { name: 'unquoted attribute', source: '<svg id=1/>', message: /must be quoted/ },
  { name: 'unclosed attribute', source: '<svg id="1/>', message: /Unterminated attribute value/ },
  { name: 'invalid attribute name', source: '<svg 1id="a"/>', message: /Expected a valid XML name/ },
  { name: 'unterminated comment', source: '<svg><!-- oops</svg>', message: /Unterminated comment/ },
  { name: 'unterminated cdata', source: '<svg><![CDATA[oops</svg>', message: /Unterminated CDATA/ },
  { name: 'unterminated instruction', source: '<?xml version="1.0"<svg/>', message: /Unterminated processing instruction/ },
  { name: 'unknown entity', source: '<svg>&nbsp;</svg>', message: /Unknown entity reference &nbsp;/ },
  { name: 'invalid decimal entity', source: '<svg>&#xZZ;</svg>', message: /Invalid entity reference/ },
  { name: 'out of range entity', source: '<svg>&#x110000;</svg>', message: /Invalid character code/ },
  { name: 'less-than in attribute', source: '<svg title="a<b"/>', message: /Attribute value cannot contain "<"/ },
  { name: 'doctype after root', source: '<svg/><!DOCTYPE svg>', message: /DOCTYPE must appear before the root element/ },
  { name: 'cdata outside root', source: '<![CDATA[x]]><svg/>', message: /CDATA is not allowed outside the root element/ },
]

for (const item of invalidCases) {
  test(`rejects ${item.name}`, () => {
    assert.throws(() => parseSvg(item.source), (error: unknown) => {
      assert.ok(error instanceof SvgParseError)
      assert.match(error.message, item.message)
      return true
    })
  })
}

test('getRootElement throws when a document has no element', () => {
  assert.throws(() => getRootElement({ type: 'document', children: [] }), /no root element/)
})
