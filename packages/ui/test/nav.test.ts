import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderWorkbenchNav, WORKBENCH_APPS } from '../src/nav.ts'

test('workbench apps cover site, draw and compose', () => {
  assert.deepEqual(WORKBENCH_APPS.map(app => app.id), ['site', 'draw', 'compose'])
  assert.deepEqual(WORKBENCH_APPS.map(app => app.href), ['/', '/draw/', '/compose/'])
})

test('renderWorkbenchNav marks the current app with aria-current', () => {
  const html = renderWorkbenchNav('draw')
  assert.match(html, /aria-label="应用切换"/)
  assert.match(html, /<a href="\/draw\/" title="[^"]+" aria-current="page">单图标编辑器<\/a>/)
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1)
})

test('renderWorkbenchNav uses a dedicated link for each app', () => {
  const html = renderWorkbenchNav('site')
  assert.match(html, />预览站点<\/a>/)
  assert.match(html, />单图标编辑器<\/a>/)
  assert.match(html, />组合编辑器<\/a>/)
})
