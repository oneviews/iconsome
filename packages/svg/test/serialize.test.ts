import type { SvgDocument } from '../src/index.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSvg, serializeSvg } from '../src/index.ts'

test('quote option controls attribute quotes', () => {
  const doc = parseSvg(`<svg a="1" b='2'/>`)
  assert.equal(serializeSvg(doc), `<svg a="1" b='2'/>`)
  assert.equal(serializeSvg(doc, { quote: 'double' }), '<svg a="1" b="2"/>')
  assert.equal(serializeSvg(doc, { quote: 'single' }), `<svg a='1' b='2'/>`)
})

test('selfClosing option controls empty element form', () => {
  const doc = parseSvg('<g><path/><rect></rect></g>')
  assert.equal(serializeSvg(doc), '<g><path/><rect></rect></g>')
  assert.equal(serializeSvg(doc, { selfClosing: true }), '<g><path/><rect/></g>')
  assert.equal(serializeSvg(doc, { selfClosing: false }), '<g><path></path><rect></rect></g>')
})

test('escapes special characters in attributes and text', () => {
  const doc: SvgDocument = {
    type: 'document',
    children: [
      {
        type: 'element',
        name: 'svg',
        selfClosing: false,
        attributes: [
          { name: 'title', value: 'a & "b" < c' },
          { name: 'single', value: 'it\'s' },
        ],
        children: [
          { type: 'text', value: 'x < y & z' },
        ],
      },
    ],
  }

  assert.equal(
    serializeSvg(doc),
    '<svg title="a &amp; &quot;b&quot; &lt; c" single="it\'s">x &lt; y &amp; z</svg>',
  )
  assert.equal(
    serializeSvg(doc, { quote: 'single' }),
    `<svg title='a &amp; "b" &lt; c' single='it&apos;s'>x &lt; y &amp; z</svg>`,
  )
})

test('pretty-prints with numeric and string indentation', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><g fill="none"><path d="M0 0h24"/><circle cx="12" cy="12" r="3"/></g><!-- note --></svg>')

  const expectedSpaces = [
    '<svg viewBox="0 0 24 24">',
    '  <g fill="none">',
    '    <path d="M0 0h24"/>',
    '    <circle cx="12" cy="12" r="3"/>',
    '  </g>',
    '  <!-- note -->',
    '</svg>',
  ].join('\n')
  assert.equal(serializeSvg(doc, { indent: 2 }), expectedSpaces)

  const expectedTabs = [
    '<svg viewBox="0 0 24 24">',
    '\t<g fill="none">',
    '\t\t<path d="M0 0h24"/>',
    '\t\t<circle cx="12" cy="12" r="3"/>',
    '\t</g>',
    '\t<!-- note -->',
    '</svg>',
  ].join('\n')
  assert.equal(serializeSvg(doc, { indent: '\t' }), expectedTabs)
})

test('pretty-print supports CRLF and trailing newline', () => {
  const doc = parseSvg('<svg><path/></svg>')
  assert.equal(
    serializeSvg(doc, { indent: 2, eol: '\r\n', trailingNewline: true }),
    '<svg>\r\n  <path/>\r\n</svg>\r\n',
  )
})

test('pretty-print keeps mixed text content inline', () => {
  const doc = parseSvg('<svg><text x="1" y="2">Hello <tspan>world</tspan>!</text></svg>')
  assert.equal(
    serializeSvg(doc, { indent: 2 }),
    [
      '<svg>',
      '  <text x="1" y="2">Hello <tspan>world</tspan>!</text>',
      '</svg>',
    ].join('\n'),
  )
})

test('pretty-print honors selfClosing option for empty elements', () => {
  const doc = parseSvg('<svg><path/><rect></rect></svg>')
  assert.equal(
    serializeSvg(doc, { indent: 2, selfClosing: false }),
    [
      '<svg>',
      '  <path></path>',
      '  <rect></rect>',
      '</svg>',
    ].join('\n'),
  )
})

test('pretty-prints processing instructions, doctypes and CDATA', () => {
  const doc = parseSvg('<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE svg><svg><style><![CDATA[.a{fill:red}]]></style></svg>')
  assert.equal(
    serializeSvg(doc, { indent: 2 }),
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE svg>',
      '<svg>',
      '  <style><![CDATA[.a{fill:red}]]></style>',
      '</svg>',
    ].join('\n'),
  )
})
