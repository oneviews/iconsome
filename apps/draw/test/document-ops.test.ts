import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAttribute, getRootElement, parseSvg } from '@iconsome/svg'
import {
  centerContentInDocument,
  cropDocumentToContent,
  updateDocumentDimensions,
} from '../src/index.ts'

test('updates root dimensions and viewBox with validation', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24" width="24" height="24"><path d="M2 2 H10 V10 H2 Z"/></svg>')
  const resized = updateDocumentDimensions(doc, { width: 32, height: 32, viewBox: '0 0 32 32' })!
  const root = getRootElement(resized)
  assert.equal(getAttribute(root, 'width'), '32')
  assert.equal(getAttribute(root, 'height'), '32')
  assert.equal(getAttribute(root, 'viewBox'), '0 0 32 32')
  assert.equal(updateDocumentDimensions(doc, { width: 0 }), null)
  assert.equal(updateDocumentDimensions(doc, { height: -4 }), null)
  assert.equal(updateDocumentDimensions(doc, { viewBox: 'bad' }), null)
  assert.equal(updateDocumentDimensions(doc, {}), null)
})

test('centers content inside the viewBox and crops to content bounds', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24" width="24" height="24"><path d="M0 0 H4 V4 H0 Z"/></svg>')
  const centered = centerContentInDocument(doc)!
  const path = getRootElement(centered).children[0] as { attributes: Array<{ name: string, value: string }> }
  assert.equal(path.attributes.find(attribute => attribute.name === 'd')?.value, 'M10 10 L14 10 L14 14 L10 14 Z')
  assert.equal(centerContentInDocument(centerContentInDocument(doc)!), null)

  const cropped = cropDocumentToContent(doc)!
  const root = getRootElement(cropped)
  assert.equal(getAttribute(root, 'viewBox'), '0 0 4 4')
  assert.equal(getAttribute(root, 'width'), '4')
  assert.equal(getAttribute(root, 'height'), '4')
  assert.equal(cropDocumentToContent(parseSvg('<svg viewBox="0 0 24 24"></svg>')), null)
  assert.equal(centerContentInDocument(parseSvg('<svg width="24" height="24"></svg>')), null)
})
