import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contentHash, sha256Hex, stableStringify } from '../src/hash.ts'

test('sha256Hex matches standard SHA-256 vectors', () => {
  assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  assert.equal(
    sha256Hex('The quick brown fox jumps over the lazy dog'),
    'd7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592',
  )
})

test('stableStringify and contentHash are deterministic regardless of key order', () => {
  assert.equal(stableStringify({
    b: 1,
    a: [
      2,
      { d: true, c: null },
    ],
  }), '{"a":[2,{"c":null,"d":true}],"b":1}')
  assert.equal(contentHash({ a: 1, b: 2 }), contentHash({ b: 2, a: 1 }))
  assert.match(contentHash({ a: 1 }), /^[0-9a-f]{8}$/)
})
