import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchesSearchQuery, matchesSearchTokens, tokenizeSearchQuery } from '../src/search.ts'

test('tokenizeSearchQuery keeps legacy terms, exclusions and quoted phrases', () => {
  assert.deepEqual(tokenizeSearchQuery('  arrow -tick "right arrow"  '), [
    { value: 'arrow', exclude: false, phrase: false },
    { value: 'tick', exclude: true, phrase: false },
    { value: 'right arrow', exclude: false, phrase: true },
  ])
  assert.deepEqual(tokenizeSearchQuery(''), [])
  assert.deepEqual(tokenizeSearchQuery('-'), [])
  assert.deepEqual(tokenizeSearchQuery('!'), [])
})

test('tokenizeSearchQuery supports fzf-lite operators', () => {
  assert.deepEqual(tokenizeSearchQuery('home | house'), [
    { value: 'home', exclude: false, phrase: false },
    {
      value: 'house',
      exclude: false,
      phrase: false,
      orWithPrevious: true,
    },
  ])
  assert.deepEqual(tokenizeSearchQuery('!outline ^home$'), [
    { value: 'outline', exclude: true, phrase: false },
    {
      value: 'home',
      exclude: false,
      phrase: false,
      prefix: true,
      suffix: true,
    },
  ])
  assert.deepEqual(tokenizeSearchQuery('^"arrow right"'), [
    {
      value: 'arrow right',
      exclude: false,
      phrase: true,
      prefix: true,
    },
  ])
  assert.deepEqual(tokenizeSearchQuery('-"right arrow"'), [
    { value: 'right arrow', exclude: true, phrase: true },
  ])
})

test('matchesSearchTokens combines AND, OR and exclusion groups', () => {
  assert.equal(matchesSearchQuery('example:arrow-right', 'example arrow'), true)
  assert.equal(matchesSearchQuery('example:arrow-right', 'example tick'), false)
  assert.equal(matchesSearchQuery('example:arrow-right', 'example -tick'), true)
  assert.equal(matchesSearchQuery('example:tick', 'example !tick'), false)
  assert.equal(matchesSearchQuery('example:home', 'home | house'), true)
  assert.equal(matchesSearchQuery('example:house', 'home | house'), true)
  assert.equal(matchesSearchQuery('example:arrow', 'home | house'), false)
  assert.equal(matchesSearchQuery('example:home outline', 'home | house outline'), true)
  assert.equal(matchesSearchQuery('example:house', 'home | house outline'), false)
  assert.equal(matchesSearchQuery('example:arrow-right', '^example:arrow'), true)
  assert.equal(matchesSearchQuery('example:arrow-right', '^right'), false)
  assert.equal(matchesSearchQuery('example:arrow-right', '^example:arrow-right'), true)
  assert.equal(matchesSearchQuery('example:arrow-right', '^arrow'), false)
  assert.equal(matchesSearchQuery('example:arrow-right', 'right$'), true)
  assert.equal(matchesSearchQuery('example:arrow-right', 'arrow$'), false)
})

test('matchesSearchTokens returns true for empty queries and accepts pre-tokenized input', () => {
  assert.equal(matchesSearchQuery('anything', ''), true)
  assert.equal(matchesSearchTokens('anything', tokenizeSearchQuery('"any"')), true)
})
