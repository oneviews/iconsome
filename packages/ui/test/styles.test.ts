import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const STYLES_DIR = fileURLToPath(new URL('../src/styles/', import.meta.url))
const tokensCss = readFileSync(`${STYLES_DIR}tokens.css`, 'utf8')
const baseCss = readFileSync(`${STYLES_DIR}base.css`, 'utf8')
const componentsCss = readFileSync(`${STYLES_DIR}components.css`, 'utf8')

test('tokens define semantic colors, typography, spacing, motion and dark theme', () => {
  for (const token of [
    '--ui-color-bg',
    '--ui-color-surface',
    '--ui-color-text',
    '--ui-color-muted',
    '--ui-color-border',
    '--ui-color-accent',
    '--ui-color-accent-soft',
    '--ui-color-danger',
    '--ui-color-success',
    '--ui-color-warning',
    '--ui-color-focus-ring',
    '--ui-font-sans',
    '--ui-text-md',
    '--ui-space-4',
    '--ui-radius-md',
    '--ui-shadow-md',
    '--ui-duration-normal',
    '--ui-ease-standard',
    '--ui-z-dialog',
    '--ui-touch-target',
  ]) {
    assert.ok(tokensCss.includes(`${token}:`), `missing token ${token}`)
  }
  assert.match(tokensCss, /:root\[data-theme='dark'\] \{/)
  assert.match(tokensCss, /color-scheme: light;/)
  assert.match(tokensCss, /color-scheme: dark;/)
  assert.match(tokensCss, /--accent: var\(--ui-color-accent\);/)
  assert.match(tokensCss, /--bg: var\(--ui-color-bg\);/)
})

test('shared components use semantic tokens only and ui- BEM-lite classes', () => {
  assert.match(componentsCss, /\.ui-button \{/)
  assert.match(componentsCss, /\.ui-button--primary \{/)
  assert.match(componentsCss, /\.ui-field__label \{/)
  assert.match(componentsCss, /\.ui-input,/)
  assert.match(componentsCss, /\.ui-dialog::backdrop \{/)
  assert.match(componentsCss, /prefers-reduced-motion: reduce/)
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(componentsCss), false, 'components.css must not hardcode colors')
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(baseCss), false, 'base.css must not hardcode colors')
})

test('base styles respect hidden, visually hidden and kbd conventions', () => {
  assert.match(baseCss, /\[hidden\] \{/)
  assert.match(baseCss, /display: none !important;/)
  assert.match(baseCss, /\.ui-visually-hidden \{/)
  assert.match(baseCss, /\.ui-kbd \{/)
})
