import type { IconifyJSON } from '@iconsome/iconify/schema'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getRootElement, parseSvg } from '@iconsome/svg'
import { NamespaceRegistry } from '@iconsome/weave'
import {
  canonicalizeExpression,
  diffExpressionReferences,
  evaluateExpression,
  evaluateExpressionCached,
  EXPRESSION_DEPENDS_ON,
  EXPRESSION_PACKAGE_NAME,
  ExpressionCache,
  expressionCacheKey,
  ExpressionError,
  namespaceVersionSignature,
  parseExpression,
  serializeExpression,
  stableHash,
} from '../src/index.ts'

const NAMESPACES: IconifyJSON[] = [
  {
    prefix: 'example',
    width: 24,
    height: 24,
    info: { name: 'Example' },
    icons: {
      'arrow-right': { body: '<path d="M4 11 H13.5 V6.5 L21.5 12 L13.5 17.5 V13 H4 Z" fill="currentColor"/>' },
      'check': { body: '<path d="M9.5 17.5 L20 7 L21.2 8.2 L9.5 19.9 L2.8 13.2 L4 12 Z" fill="currentColor"/>' },
    },
    aliases: {
      tick: { parent: 'check' },
    },
  },
  {
    prefix: 'interface',
    width: 24,
    height: 24,
    info: { name: 'Interface' },
    icons: {
      heart: { body: '<path d="M12 21 C8 17.5 3 13.5 3 8.5 C3 5.5 5.5 3 8.5 3 C10.2 3 11.4 3.8 12 5 C12.6 3.8 13.8 3 15.5 3 C18.5 3 21 5.5 21 8.5 C21 13.5 16 17.5 12 21 Z M12 18.2 C15 15.3 19 12 19 8.5 C19 6.6 17.4 5 15.5 5 C13.8 5 12.6 5.8 12 7.2 C11.4 5.8 10.2 5 8.5 5 C6.6 5 5 6.6 5 8.5 C5 12 9 15.3 12 18.2 Z" fill="currentColor"/>' },
      home: { body: '<path d="M12 3 L21 11 V19.5 A1.5 1.5 0 0 1 19.5 21 H4.5 A1.5 1.5 0 0 1 3 19.5 V11 Z M12 5.675 L5 11.9 V19 H19 V11.9 Z" fill="currentColor"/>' },
    },
  },
]
const LEXICONS = [
  {
    prefix: 'interface',
    glyphs: {
      heart: {
        senses: [
          {
            id: 'emotion.love',
            labels: { zh: '爱', en: 'love' },
            roles: ['symbol', 'semantic'],
            tags: ['emotion', 'favorite'],
          },
        ],
        roles: ['semantic', 'symbol'],
        anchors: ['center', 'top-right'],
      },
      home: {
        senses: [
          {
            id: 'place.home',
            labels: { zh: '首页', en: 'home' },
            roles: ['semantic', 'object'],
            tags: ['place', 'navigation'],
          },
        ],
        roles: ['semantic'],
        anchors: ['center', 'bottom-right'],
      },
    },
  },
]
const REAL_CONTEXT = { namespaces: NAMESPACES, lexicons: LEXICONS as never }

const SHAPES: IconifyJSON = {
  prefix: 'shapes',
  width: 24,
  height: 24,
  info: { name: 'Shapes' },
  icons: {
    a: { body: '<path d="M0 0 H12 V12 H0 Z" fill="currentColor"/>' },
    b: { body: '<path d="M6 6 H18 V18 H6 Z" fill="currentColor"/>' },
    c: { body: '<path d="M20 20 H24 V24 H20 Z" fill="currentColor"/>' },
    outline: { body: '<path d="M0 0 H12" fill="none" stroke="currentColor" stroke-width="2"/>' },
    hidden: { body: '<path d="M0 0 H12 V12 H0 Z" fill="currentColor"/>', hidden: true },
  },
}

function shapeContext() {
  return {
    registry: new NamespaceRegistry([SHAPES]),
  }
}

function assertPathOnlySvg(result: { body: string, svg: string }): void {
  const root = getRootElement(parseSvg(result.svg))
  assert.equal(root.name, 'svg')
  assert.ok(root.children.length > 0)
  for (const node of root.children) {
    assert.ok(node.type === 'element')
    assert.equal(node.name, 'path')
  }
  assert.equal(result.body.includes('<g'), false)
}

function expectError(run: () => unknown, code: string, pattern?: RegExp): ExpressionError {
  let captured: unknown
  try {
    run()
  }
  catch (error) {
    captured = error
  }
  assert.ok(captured instanceof ExpressionError, `expected ExpressionError, got ${String(captured)}`)
  assert.equal(captured.code, code)
  if (pattern)
    assert.match(captured.message, pattern)
  return captured
}

test('exposes package entry and declared dependencies', () => {
  assert.equal(EXPRESSION_PACKAGE_NAME, '@iconsome/expression')
  assert.deepEqual(EXPRESSION_DEPENDS_ON, [
    '@iconsome/svg',
    '@iconsome/iconify',
    '@iconsome/weave',
    '@iconsome/lexicon',
  ])
})

test('parses expressions, options and canonical serialization', () => {
  const ast = parseExpression(' overlay( example:check , interface:heart, width = 32, align = top-right ) ')
  assert.deepEqual(serializeExpression(ast), 'overlay(example:check, interface:heart, align=top-right, width=32)')
  assert.equal(canonicalizeExpression('union(shapes:a, shapes:b, opacity=0.5, fill="#ff0000", flipX=true)'), 'union(shapes:a, shapes:b, fill="#ff0000", flipX=true, opacity=0.5)')
  assert.equal(canonicalizeExpression('transform(example:check, scale=2, rotate=90, flipY=false)'), 'transform(example:check, flipY=false, rotate=90, scale=2)')
})

test('reports syntax and length errors with stable codes', () => {
  expectError(() => parseExpression(''), 'syntax-error', /为空/)
  expectError(() => parseExpression('example:check extra'), 'syntax-error', /多余/)
  expectError(() => parseExpression('union(example:check, example:tick'), 'syntax-error', /右括号/)
  expectError(() => parseExpression('union(example:check, )'), 'syntax-error', /缺少参数/)
  expectError(() => parseExpression('overlay(example:check, width=1, width=2)'), 'syntax-error', /重复/)
  expectError(() => parseExpression('Bad:ref'), 'syntax-error', /引用/)
  expectError(() => parseExpression('BadOp(example:check)'), 'syntax-error', /标识/)
  expectError(() => parseExpression('overlay(example:check)', { maxLength: 10 }), 'length-limit', /超过上限/)
})

test('evaluates canonical path-only atoms and resolves aliases', () => {
  const result = evaluateExpression('example:check', REAL_CONTEXT)
  assert.equal(result.source, 'example:check')
  assert.equal(result.width, 24)
  assert.equal(result.height, 24)
  assert.match(result.body, /^<path d="[^"]+" fill="currentColor"\/>$/)
  assert.match(result.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24">/)
  assertPathOnlySvg(result)
  assert.equal(result.references.length, 1)
  assert.equal(result.references[0]?.reference, 'example:check')

  const alias = evaluateExpression('example:tick', REAL_CONTEXT)
  assert.equal(alias.body, result.body)
  assert.equal(alias.references[0]?.reference, 'example:tick')
  assert.equal(alias.references[0]?.canonicalName, 'check')

  expectError(() => evaluateExpression('example:missing', REAL_CONTEXT), 'resolution-error', /不存在/)
  expectError(() => evaluateExpression('other:missing', REAL_CONTEXT), 'resolution-error', /未找到命名空间/)
  expectError(() => evaluateExpression('shapes:hidden', shapeContext()), 'resolution-error', /隐藏/)
})

test('supports overlay, row, column and enclose layout operations', () => {
  const overlay = evaluateExpression('overlay(example:check, interface:heart)', REAL_CONTEXT)
  assert.equal(overlay.width, 24)
  assert.equal(overlay.height, 24)
  assert.equal((overlay.body.match(/<path /g) ?? []).length, 2)
  assert.equal((overlay.body.match(/fill="currentColor"/g) ?? []).length, 2)
  assert.equal(overlay.body.includes('stroke='), false)
  assertPathOnlySvg(overlay)

  const sized = evaluateExpression('overlay(example:check, interface:heart, align=top-left, width=32, height=32)', REAL_CONTEXT)
  assert.equal(sized.width, 32)
  assert.equal(sized.height, 32)

  const row = evaluateExpression('row(example:check, interface:heart, gap=2)', REAL_CONTEXT)
  assert.equal(row.width, 50)
  assert.equal(row.height, 24)
  assert.equal((row.body.match(/<path /g) ?? []).length, 2)

  const column = evaluateExpression('column(example:check, interface:heart, gap=1, padding=2)', REAL_CONTEXT)
  assert.equal(column.width, 28)
  assert.equal(column.height, 53)

  const enclose = evaluateExpression('enclose(example:check, interface:heart, padding=2)', REAL_CONTEXT)
  assert.equal(enclose.width, 28)
  assert.equal(enclose.height, 28)
  assert.equal((enclose.body.match(/<path /g) ?? []).length, 2)
})

test('evaluates n-ary boolean operations with style propagation', () => {
  for (const name of [
    'union',
    'intersect',
    'subtract',
    'xor',
  ]) {
    const result = evaluateExpression(`${name}(shapes:a, shapes:b)`, shapeContext())
    assert.equal(result.width, 24)
    assert.equal(result.height, 24)
    assert.match(result.body, /^<path d="[^"]+" fill="currentColor" fill-rule="evenodd"\/>$/)
    assertPathOnlySvg(result)
  }
  const union3 = evaluateExpression('union(shapes:a, shapes:b, shapes:a)', shapeContext())
  assert.equal(union3.width, 24)
  assert.equal((union3.body.match(/<path /g) ?? []).length, 1)

  const styled = evaluateExpression('union(shapes:a, shapes:b, fill="#ff0000", opacity=0.5)', shapeContext())
  assert.match(styled.body, /fill="#ff0000"/)
  assert.match(styled.body, /opacity="0.5"/)
  assert.match(styled.body, /fill-rule="evenodd"/)

  expectError(() => evaluateExpression('union(shapes:outline, shapes:a)', shapeContext()), 'stroke-only-boolean', /fill="none"/)
  expectError(() => evaluateExpression('intersect(shapes:a, shapes:outline)', shapeContext()), 'stroke-only-boolean')
  expectError(() => evaluateExpression('intersect(shapes:a, shapes:c)', shapeContext()), 'empty-result', /为空/)
})

test('outlines stroked paths and unlocks booleans after outline', () => {
  const outlined = evaluateExpression('outline(shapes:outline)', shapeContext())
  assertPathOnlySvg(outlined)
  assert.match(outlined.body, /fill="currentColor"/)
  assert.equal(outlined.body.includes('stroke'), false)
  assert.equal(outlined.body.includes(' Z'), true)

  const booleanAfterOutline = evaluateExpression('union(outline(shapes:outline), shapes:a)', shapeContext())
  assertPathOnlySvg(booleanAfterOutline)
  assert.equal((booleanAfterOutline.body.match(/<path /g) ?? []).length, 1)
  assert.match(booleanAfterOutline.body, /fill-rule="evenodd"/)

  const unchanged = evaluateExpression('outline(shapes:a)', shapeContext())
  assert.equal(unchanged.body, '<path d="M0 0 H12 V12 H0 Z" fill="currentColor"/>')

  expectError(
    () => evaluateExpression('outline(path(d="M0 0 H10", fill="none", stroke="currentColor", stroke-width=0))', shapeContext()),
    'stroke-outline-failed',
    /轮廓化失败/,
  )
  expectError(
    () => evaluateExpression('union(shapes:outline, shapes:a)', shapeContext()),
    'stroke-only-boolean',
    /outline\(/,
  )
})

test('supports mark with semantic anchors and rejects disallowed anchors', () => {
  const marked = evaluateExpression('mark(interface:home, example:check, anchor=bottom-right)', REAL_CONTEXT)
  assert.equal((marked.body.match(/<path /g) ?? []).length, 2)
  assert.ok(marked.width >= 24)
  assert.ok(marked.height >= 24)
  assertPathOnlySvg(marked)

  expectError(
    () => evaluateExpression('mark(interface:home, example:check, anchor=top-right)', REAL_CONTEXT),
    'anchor-not-allowed',
    /bottom-right/,
  )
  const centered = evaluateExpression('mark(example:check, interface:heart, anchor=center, scale=0.5)', REAL_CONTEXT)
  assert.equal((centered.body.match(/<path /g) ?? []).length, 2)
})

test('supports raw path atoms and transform pivot/opacity options', () => {
  const raw = evaluateExpression('path(d="M0 0 H10 V10 H0 Z", fill="currentColor", height=48, width=48)', shapeContext())
  assert.equal(raw.width, 48)
  assert.equal(raw.height, 48)
  assert.equal(raw.body, '<path d="M0 0 H10 V10 H0 Z" fill="currentColor"/>')
  assert.equal(raw.references.length, 0)

  const transformed = evaluateExpression('transform(path(d="M0 0 H10 V10 H0 Z", width=48, height=48), opacity=0.5, pivotX=0, pivotY=0, rotate=90, x=1, y=2)', shapeContext())
  assert.equal(transformed.width, 48)
  assert.equal(transformed.height, 48)
  assert.match(transformed.body, /opacity="0.5"/)
  assert.match(transformed.body, /^<path d="M1 2 L1 12 L-9 12 L-9 2 Z"/)
  expectError(() => evaluateExpression('path(width=24)', shapeContext()), 'invalid-option', /d/)
  expectError(() => evaluateExpression('transform(path(d="M0 0 H1"), opacity=1.5)', shapeContext()), 'invalid-option')
})

test('supports transform and at with canonical option sorting', () => {
  const transformed = evaluateExpression('transform(example:check, flipX=true, rotate=90, scale=2, x=1, y=2)', REAL_CONTEXT)
  assert.equal(transformed.width, 24)
  assert.equal(transformed.height, 24)
  assert.equal(transformed.source, 'transform(example:check, flipX=true, rotate=90, scale=2, x=1, y=2)')
  assert.notEqual(transformed.body, evaluateExpression('example:check', REAL_CONTEXT).body)

  const at = evaluateExpression('at(example:check, x=2, y=3)', REAL_CONTEXT)
  assert.equal(at.width, 26)
  assert.equal(at.height, 27)
  assert.equal(at.source, 'at(example:check, x=2, y=3)')
  assert.notEqual(at.body, transformed.body)
})

test('evaluates derived definitions and detects cycles', () => {
  const definitions = {
    'derived:a': 'overlay(example:check, example:check)',
    'derived:b': 'overlay(derived:a, interface:heart)',
  }
  const result = evaluateExpression('derived:b', {
    ...REAL_CONTEXT,
    definitions,
  })
  assert.equal((result.body.match(/<path /g) ?? []).length, 3)
  assert.deepEqual(result.references.map(item => item.reference), ['example:check', 'interface:heart'])
  assert.equal(result.source, 'derived:b')

  expectError(
    () => evaluateExpression('derived:x', {
      ...REAL_CONTEXT,
      definitions: { 'derived:x': 'derived:x' },
    }),
    'cycle-detected',
    /derived:x/,
  )
  expectError(
    () => evaluateExpression('derived:x', {
      ...REAL_CONTEXT,
      definitions: {
        'derived:x': 'overlay(derived:y, example:check)',
        'derived:y': 'overlay(derived:x, example:check)',
      },
    }),
    'cycle-detected',
    /derived:x -> derived:y/,
  )
})

test('enforces limits and option validation', () => {
  expectError(() => evaluateExpression('overlay(example:check, example:check)', {
    ...REAL_CONTEXT,
    limits: { maxArguments: 1 },
  }), 'arg-limit')
  expectError(() => evaluateExpression('transform(transform(example:check))', {
    ...REAL_CONTEXT,
    limits: { maxDepth: 1 },
  }), 'depth-limit')
  expectError(() => evaluateExpression('overlay(example:check, example:check)', {
    ...REAL_CONTEXT,
    limits: { maxNodes: 2 },
  }), 'node-limit')
  expectError(() => evaluateExpression('overlay(example:check, interface:heart)', {
    ...REAL_CONTEXT,
    limits: { maxPaths: 1 },
  }), 'path-limit')
  expectError(() => evaluateExpression('at(example:check, x=100)', {
    ...REAL_CONTEXT,
    limits: { maxWidth: 100 },
  }), 'size-limit')
  expectError(() => evaluateExpression('example:check', {
    ...REAL_CONTEXT,
    limits: { maxPathCommands: 2 },
  }), 'path-limit')
  expectError(() => evaluateExpression('unknownop(example:check)', REAL_CONTEXT), 'unknown-operation')
  expectError(() => evaluateExpression('overlay(example:check)', REAL_CONTEXT), 'invalid-arguments')
  expectError(() => evaluateExpression('overlay(example:check, example:check, unknown=1)', REAL_CONTEXT), 'invalid-option')
  expectError(() => evaluateExpression('overlay(example:check, example:check, align=middle)', REAL_CONTEXT), 'invalid-option')
  expectError(() => evaluateExpression('overlay(example:check, example:check, fill="url(#grad)")', REAL_CONTEXT), 'invalid-option')
  expectError(() => evaluateExpression('transform(example:check, scale=0)', REAL_CONTEXT), 'invalid-option')
})

test('hashes expression cache keys by canonical source and namespace versions', () => {
  assert.match(stableHash('iconsome'), /^[0-9a-f]{16}$/)
  assert.equal(stableHash('iconsome'), stableHash('iconsome'))
  assert.notEqual(stableHash('a'), stableHash('b'))

  const keyA = expressionCacheKey(' row(example:check, interface:heart, gap=2) ', ['interface@2', 'example@1'])
  const keyB = expressionCacheKey('row(example:check, interface:heart, gap=2)', ['example@1', 'interface@2'])
  assert.equal(keyA, keyB)
  assert.notEqual(keyA, expressionCacheKey('row(example:check, interface:heart, gap=2)', ['example@2', 'interface@2']))
  assert.equal(
    expressionCacheKey('overlay(example:check, example:check)', { example: '1', interface: '2' }),
    expressionCacheKey('overlay(example:check, example:check)', ['interface@2', 'example@1']),
  )
})

test('caches evaluated results by expression + library version and evicts LRU entries', () => {
  const v1: IconifyJSON = {
    prefix: 'ver',
    width: 24,
    height: 24,
    info: { name: 'Versioned', version: '1.0.0' },
    icons: {
      dot: { body: '<path d="M0 0 H12 V12 H0 Z" fill="currentColor"/>' },
    },
  }
  const v2: IconifyJSON = {
    ...v1,
    info: { name: 'Versioned', version: '2.0.0' },
  }
  const registry = new NamespaceRegistry([v1])
  assert.deepEqual(namespaceVersionSignature(registry), ['ver@1.0.0'])
  const cache = new ExpressionCache(2)
  const first = evaluateExpressionCached('ver:dot', { registry }, cache)
  const second = evaluateExpressionCached('  ver:dot  ', { registry }, cache)
  assert.equal(second, first)
  assert.deepEqual(cache.stats(), {
    hits: 1,
    misses: 1,
    size: 1,
    maxEntries: 2,
  })

  const third = evaluateExpressionCached('ver:dot', {
    registry: new NamespaceRegistry([v2]),
  }, cache)
  assert.notEqual(third, first)
  assert.equal(third.references[0]?.namespaceVersion, '2.0.0')
  assert.equal(cache.stats().size, 2)

  evaluateExpressionCached('overlay(ver:dot, ver:dot)', { registry }, cache)
  assert.equal(cache.stats().size, 2)
  cache.clear()
  assert.deepEqual(cache.stats(), {
    hits: 0,
    misses: 0,
    size: 0,
    maxEntries: 2,
  })
})

test('captures reference snapshots and reports version drift', () => {
  const v1: IconifyJSON = {
    prefix: 'ver',
    width: 24,
    height: 24,
    info: { name: 'Versioned', version: '1.0.0' },
    icons: {
      dot: { body: '<path d="M0 0 H12 V12 H0 Z" fill="currentColor"/>' },
    },
  }
  const v2: IconifyJSON = {
    ...v1,
    info: { name: 'Versioned', version: '2.0.0' },
  }
  const first = evaluateExpression('ver:dot', {
    namespaces: [v1],
  })
  assert.deepEqual(diffExpressionReferences(first.references, first.references), [])
  assert.equal(first.references[0]?.namespaceVersion, '1.0.0')

  const second = evaluateExpression('ver:dot', {
    namespaces: [v2],
  })
  const drift = diffExpressionReferences(second.references, first.references)
  assert.deepEqual(drift, [
    {
      reference: 'ver:dot',
      field: 'namespaceVersion',
      expected: '1.0.0',
      actual: '2.0.0',
    },
  ])
})
