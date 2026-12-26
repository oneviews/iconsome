import type { NamespaceLexicon } from '../src/index.ts'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  findGlyphSemantics,
  glyphSemantics,
  LexiconValidationError,
  semanticSearchText,
  semanticsForReference,
  validateNamespaceLexicon,
} from '../src/index.ts'
import { LexiconLoadError, loadNamespaceLexicon, loadSetsLexicons, validateSetsLexicons } from '../src/node.ts'

const VALID_LEXICON: NamespaceLexicon = {
  prefix: 'acme',
  version: '0.1.0',
  glyphs: {
    heart: {
      senses: [
        {
          id: 'emotion.love',
          labels: { zh: '爱', en: 'love' },
          roles: ['symbol', 'semantic'],
          tags: ['emotion', 'favorite'],
          related: ['ui.favorite'],
        },
        {
          id: 'ui.favorite',
          labels: { zh: '收藏', en: 'favorite' },
          roles: ['action'],
          tags: ['ui'],
        },
      ],
      roles: ['semantic', 'symbol'],
      anchors: ['center', 'top-right'],
      related: ['acme:star'],
    },
  },
}

test('validates a well-formed namespace lexicon', () => {
  assert.deepEqual(validateNamespaceLexicon(VALID_LEXICON, {
    expectedPrefix: 'acme',
    validGlyphs: new Set(['heart']),
  }), [])
})

test('reports invalid lexicon fields with specific codes', () => {
  const issues = validateNamespaceLexicon({
    prefix: 'other',
    version: '',
    extra: true,
    glyphs: {
      missing: {
        senses: [],
      },
      broken: 'not-an-object',
      bad: {
        senses: [
          { id: 'Bad ID', labels: {} },
          {
            id: 'ok.sense',
            labels: { 'zh': '', 'bad locale': 'x' },
            roles: ['bad', 'symbol', 'symbol'],
            tags: ['a', ' A '],
            related: ['not related'],
          },
          {
            id: 'ok.sense',
            labels: { en: 'dup' },
          },
        ],
        roles: ['bad'],
        anchors: ['middle', 'center', 'center'],
        related: ['a:b'],
      },
      unknown: {
        senses: [
          {
            id: 'valid.id',
            labels: { en: 'ok' },
          },
        ],
      },
    },
  }, {
    expectedPrefix: 'acme',
    validGlyphs: new Set(['heart', 'bad']),
  })
  const codes = issues.map(issue => issue.code)
  assert.ok(codes.includes('prefix-mismatch'))
  assert.ok(codes.includes('unknown-field'))
  assert.ok(codes.includes('invalid-version'))
  assert.ok(codes.includes('empty-senses'))
  assert.ok(codes.includes('invalid-glyph'))
  assert.ok(codes.includes('invalid-sense-id'))
  assert.ok(codes.includes('invalid-labels'))
  assert.ok(codes.includes('invalid-label'))
  assert.ok(codes.includes('invalid-label-locale'))
  assert.ok(codes.includes('invalid-role'))
  assert.ok(codes.includes('duplicate-role'))
  assert.ok(codes.includes('duplicate-tag'))
  assert.ok(codes.includes('invalid-related'))
  assert.ok(codes.includes('duplicate-sense-id'))
  assert.ok(codes.includes('invalid-anchor'))
  assert.ok(codes.includes('duplicate-anchor'))
  assert.ok(codes.includes('unknown-glyph'))
  assert.ok(validateNamespaceLexicon([]).some(issue => issue.code === 'invalid-json'))
})

test('aggregates glyph semantics and semantic search text', () => {
  const lexicons = [VALID_LEXICON]
  const semantics = semanticsForReference(lexicons, 'acme:heart')!
  assert.deepEqual(semantics.roles, ['semantic', 'symbol', 'action'])
  assert.deepEqual(semantics.anchors, ['center', 'top-right'])
  assert.deepEqual(semantics.related, ['acme:star', 'ui.favorite'])
  assert.match(semantics.searchText, /爱/)
  assert.match(semantics.searchText, /love/)
  assert.match(semantics.searchText, /favorite/)
  assert.equal(glyphSemantics(VALID_LEXICON, 'heart')?.glyph, 'heart')
  assert.equal(glyphSemantics(VALID_LEXICON, 'missing'), undefined)
  assert.equal(findGlyphSemantics(lexicons, 'acme', 'heart')?.prefix, 'acme')
  assert.equal(findGlyphSemantics(lexicons, 'other', 'heart'), undefined)
  assert.equal(semanticsForReference(lexicons, 'heart'), undefined)
  assert.equal(semanticSearchText(undefined), '')
})

test('validates schema directly with assert helper', () => {
  assert.throws(() => {
    const invalid = { prefix: 'acme', glyphs: {} }
    const issues = validateNamespaceLexicon(invalid)
    if (issues.length > 0)
      throw new LexiconValidationError(issues)
  }, (error: unknown) => error instanceof LexiconValidationError && error.issues.some(issue => issue.code === 'empty-glyphs'))
})

test('loads optional lexicon sidecars from sets directories and fails on invalid files', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-lexicon-'))
  try {
    const acme = join(root, 'acme')
    mkdirSync(join(acme, 'icons'), { recursive: true })
    writeFileSync(join(acme, 'iconify.json'), JSON.stringify({
      prefix: 'acme',
      width: 24,
      height: 24,
      icons: {
        heart: { body: '<path d="M0 0"/>' },
      },
      aliases: {
        love: { parent: 'heart' },
      },
    }))
    writeFileSync(join(acme, 'lexicon.json'), JSON.stringify(VALID_LEXICON))
    const plain = join(root, 'plain')
    mkdirSync(plain, { recursive: true })
    writeFileSync(join(plain, 'iconify.json'), JSON.stringify({
      prefix: 'plain',
      width: 24,
      height: 24,
      icons: {
        dot: { body: '<path d="M0 0"/>' },
      },
    }))

    assert.equal(loadNamespaceLexicon(plain), null)
    const lexicons = loadSetsLexicons(root)
    assert.deepEqual(lexicons.map(item => item.prefix), ['acme'])
    assert.equal(validateSetsLexicons(root).valid, true)

    writeFileSync(join(acme, 'lexicon.json'), JSON.stringify({
      prefix: 'acme',
      glyphs: {
        ghost: { senses: [] },
      },
    }))
    const result = validateSetsLexicons(root)
    assert.equal(result.valid, false)
    assert.ok(result.issues.some(issue => issue.code === 'unknown-glyph'))
    assert.throws(() => loadSetsLexicons(root), LexiconLoadError)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('loads repository lexicon sidecars', () => {
  const setsRoot = new URL('../../../sets/', import.meta.url).pathname
  const lexicons = loadSetsLexicons(setsRoot)
  assert.deepEqual(lexicons.map(item => item.prefix), ['example', 'interface'])
  const heart = semanticsForReference(lexicons, 'interface:heart')!
  assert.ok(heart.senses.some(sense => sense.id === 'ui.favorite' && sense.labels.zh === '收藏'))
  assert.ok(heart.anchors.includes('top-right'))
})
