import type { CompositionDocument } from '@iconsome/weave'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { evaluateExpression, ExpressionError } from '@iconsome/expression'
import { EXAMPLE_ICONIFY_JSON } from '@iconsome/iconify/example'
import { loadSetsLexicons } from '@iconsome/lexicon/node'
import { canonicalizeSvgDocument, getRootElement, parseSvg, serializeSvg } from '@iconsome/svg'
import {
  createEmptyComposition,
  createGroupLayer,
  createIconLayer,
  createInlineLayer,
  NamespaceRegistry,
  synthesizeComposition,
} from '@iconsome/weave'
import { composeDocumentToExpression, expressionToComposeDocument } from '../src/expression.ts'

const SETS_ROOT = fileURLToPath(new URL('../../../sets/', import.meta.url))
const LEXICONS = loadSetsLexicons(SETS_ROOT)
const REGISTRY = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON])

function flattenedBody(svg: string): string {
  const canonical = canonicalizeSvgDocument(parseSvg(svg), { precision: 4, translateViewBox: false })
  const root = getRootElement(canonical)
  return root.children
    .filter(node => node.type === 'element')
    .map(node => serializeSvg({
      type: 'document',
      children: [node],
    }))
    .join('')
    .replace(/-?\d+(?:\.\d+)?/g, value => String(Math.round(Number(value) * 10) / 10))
}

test('serializes icon layers, transforms, opacity and groups into evaluable expressions', () => {
  const document: CompositionDocument = {
    ...createEmptyComposition({ width: 48, height: 48 }),
    layers: [
      createIconLayer({
        id: 'check',
        reference: 'example:check',
        name: 'check',
        opacity: 0.5,
        transform: {
          x: 4,
          y: 6,
          scaleX: 2,
          scaleY: 1.5,
          rotation: 30,
        },
      }),
      createGroupLayer({
        id: 'group',
        transform: { x: 2, y: 3, rotation: 15 },
        children: [
          createIconLayer({
            id: 'arrow',
            reference: 'example:arrow-right',
            transform: {
              x: 20,
              y: 20,
              scaleX: -1,
              scaleY: 1,
              rotation: -15,
            },
          }),
          createIconLayer({
            id: 'hidden',
            reference: 'example:check',
            visible: false,
            transform: { x: 100, y: 100 },
          }),
        ],
      }),
    ],
  }
  const expression = composeDocumentToExpression(document)
  assert.match(expression, /^overlay\(/)
  assert.equal(expression.includes('flipX=true'), true)
  const evaluated = evaluateExpression(expression, {
    namespaces: [EXAMPLE_ICONIFY_JSON],
  })
  assert.equal(evaluated.width, 48)
  assert.equal(evaluated.height, 48)
  assert.equal(flattenedBody(evaluated.svg), flattenedBody(synthesizeComposition(document, REGISTRY).svg))
  assert.deepEqual(evaluated.references.map(item => item.reference), ['example:arrow-right', 'example:check'])
})

test('serializes inline layers and preserves geometry via evaluated path expressions', () => {
  const document: CompositionDocument = {
    ...createEmptyComposition({ width: 48, height: 48 }),
    layers: [
      createInlineLayer({
        id: 'shape-1',
        name: 'shape',
        width: 48,
        height: 48,
        body: '<path d="M0 0 H10 V10 H0 Z" fill="currentColor"/><path d="M5 5 H15 V15 H5 Z" fill="#ff0000" fill-rule="evenodd"/>',
        transform: { x: 4, y: 4, scaleX: 1.5, scaleY: 1.5 },
      }),
    ],
  }
  const expression = composeDocumentToExpression(document)
  assert.match(expression, /path\(/)
  const evaluated = evaluateExpression(expression, {
    namespaces: [EXAMPLE_ICONIFY_JSON],
  })
  assert.equal(flattenedBody(evaluated.svg), flattenedBody(synthesizeComposition(document, REGISTRY).svg))
})

test('empty documents serialize to an empty expression', () => {
  assert.equal(composeDocumentToExpression(createEmptyComposition({ width: 24, height: 24 })), '')
})

test('imports expressions as an editable inline compose layer', () => {
  const imported = expressionToComposeDocument('row(example:check, interface:heart, gap=2)', {
    registry: new NamespaceRegistry([
      EXAMPLE_ICONIFY_JSON,
      {
        prefix: 'interface',
        width: 24,
        height: 24,
        icons: {
          heart: { body: '<path d="M0 0 H12 V12 H0 Z" fill="currentColor"/>' },
        },
      },
    ]),
    lexicons: LEXICONS,
  })
  assert.equal(imported.width, 50)
  assert.equal(imported.height, 24)
  assert.equal(imported.source, 'row(example:check, interface:heart, gap=2)')
  assert.equal(imported.document.layers.length, 1)
  const layer = imported.document.layers[0]!
  assert.equal(layer.type, 'inline')
  if (layer.type === 'inline') {
    assert.equal(layer.width, 50)
    assert.equal(layer.height, 24)
    assert.equal((layer.body.match(/<path /g) ?? []).length, 2)
  }
  assert.equal(imported.references.length, 2)

  // Re-serializing the imported document evaluates to the same geometry.
  const roundTrip = composeDocumentToExpression(imported.document)
  const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON])
  const evaluated = evaluateExpression(roundTrip, { registry })
  assert.equal(evaluated.width, 50)
  assert.equal(evaluated.height, 24)
  assert.equal((evaluated.body.match(/<path /g) ?? []).length, 2)
})

test('rejects invalid expressions without producing a document', () => {
  assert.throws(
    () => expressionToComposeDocument('unknown(example:check)', { registry: REGISTRY }),
    (error: unknown) => error instanceof ExpressionError && error.code === 'unknown-operation',
  )
})
