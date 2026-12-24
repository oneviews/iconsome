import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getRootElement, normalizeSvg, normalizeSvgText, parseSvg, serializeSvg } from '../src/index.ts'

const MESSY_ICON = `<svg viewBox="0 0 24 24" width="24" height="24">
  <!-- icon -->
  <path fill="none" d="M0 0h24v24H0z"/>
</svg>
`

test('sortAttributes sorts attributes on every element without mutating input', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24" width="24" height="24"><path stroke-width="2" fill="none" d="M0 0"/></svg>')
  const normalized = normalizeSvg(doc, { sortAttributes: true })

  const root = getRootElement(normalized)
  assert.deepEqual(root.attributes.map(attr => attr.name), ['height', 'viewBox', 'width'])
  const path = root.children.find(child => child.type === 'element')
  assert.ok(path && path.type === 'element')
  assert.deepEqual(path.attributes.map(attr => attr.name), ['d', 'fill', 'stroke-width'])

  const originalRoot = getRootElement(doc)
  assert.deepEqual(originalRoot.attributes.map(attr => attr.name), ['viewBox', 'width', 'height'])
})

test('removeComments and removeWhitespace drop nodes', () => {
  const doc = parseSvg('<svg>\n  <!-- icon -->\n  <path d="M0 0"/>\n</svg>')
  const normalized = normalizeSvg(doc, { removeComments: true, removeWhitespace: true })
  const root = getRootElement(normalized)
  assert.deepEqual(root.children.map(child => child.type), ['element'])
  assert.equal(serializeSvg(normalized), '<svg><path d="M0 0"/></svg>')
})

test('removeWhitespace keeps meaningful text content', () => {
  const doc = parseSvg('<svg><text> hello </text><g> </g></svg>')
  const root = getRootElement(normalizeSvg(doc, { removeWhitespace: true }))
  const text = root.children[0]
  assert.ok(text && text.type === 'element')
  assert.deepEqual(text.children, [
    { type: 'text', value: ' hello ' },
  ])
  const g = root.children[1]
  assert.ok(g && g.type === 'element')
  assert.deepEqual(g.children, [])
})

test('ensureSvgNamespace adds missing xmlns to the root element', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>')
  const root = getRootElement(normalizeSvg(doc, { ensureSvgNamespace: true }))
  assert.deepEqual(root.attributes[0], {
    name: 'xmlns',
    value: 'http://www.w3.org/2000/svg',
    quote: '"',
  })
  assert.equal(root.attributes.length, 2)
})

test('ensureSvgNamespace keeps an existing xmlns declaration', () => {
  const source = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'
  const root = getRootElement(normalizeSvg(parseSvg(source), { ensureSvgNamespace: true }))
  assert.equal(root.attributes.filter(attr => attr.name === 'xmlns').length, 1)
})

test('ensureSvgNamespace combines with sortAttributes', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24" width="24"><path d="M0 0"/></svg>')
  const root = getRootElement(normalizeSvg(doc, { ensureSvgNamespace: true, sortAttributes: true }))
  assert.deepEqual(root.attributes.map(attr => attr.name), ['viewBox', 'width', 'xmlns'])
})

test('xmlDeclaration option adds and removes XML declarations', () => {
  const withoutDecl = '<svg><path d="M0 0"/></svg>'
  const withDecl = '<?xml version="1.0" encoding="UTF-8"?><svg><path d="M0 0"/></svg>'

  assert.equal(normalizeSvgText(withoutDecl, { xmlDeclaration: true }), withDecl)
  assert.equal(
    normalizeSvgText('<svg/>', { xmlDeclaration: true }),
    '<?xml version="1.0" encoding="UTF-8"?><svg/>',
  )
  assert.equal(normalizeSvgText(withDecl, { xmlDeclaration: false }), withoutDecl)
  assert.equal(normalizeSvgText(withDecl), withDecl)
})

test('normalizeSvgText applies normalization and formatting end to end', () => {
  const result = normalizeSvgText(MESSY_ICON, {
    sortAttributes: true,
    removeComments: true,
    removeWhitespace: true,
    ensureSvgNamespace: true,
    format: {
      quote: 'double',
      selfClosing: true,
      indent: 2,
      trailingNewline: true,
    },
  })

  assert.equal(
    result,
    [
      '<svg height="24" viewBox="0 0 24 24" width="24" xmlns="http://www.w3.org/2000/svg">',
      '  <path d="M0 0h24v24H0z" fill="none"/>',
      '</svg>',
      '',
    ].join('\n'),
  )
})

test('normalizeSvg does not share mutable attributes with the input', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"/>')
  const normalized = normalizeSvg(doc, {})
  getRootElement(normalized).attributes[0]!.value = '0 0 1 1'
  assert.equal(getRootElement(doc).attributes[0]?.value, '0 0 24 24')
})
