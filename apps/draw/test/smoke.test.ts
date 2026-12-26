import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getRootElement, parseSvg } from '@iconsome/svg'
import {
  appendElement,
  createShapeElement,
  deleteElements,
  duplicateElements,
  reorderElements,
} from '../src/elements.ts'
import { buildSvgExport } from '../src/export.ts'
import { alignSelection, transformSelection } from '../src/transform.ts'
import { createNewWorkspaceState, updateWorkspaceDocument } from '../src/workspace.ts'

test('smoke: draw shapes, transform, duplicate, reorder, delete and export', () => {
  let workspace = createNewWorkspaceState()
  const rect = createShapeElement('rect', { x: 2, y: 3 }, { x: 10, y: 7 })!
  const ellipse = createShapeElement('ellipse', { x: 14, y: 4 }, { x: 22, y: 10 }, { constrain: true })!
  const line = createShapeElement('line', { x: 2, y: 16 }, { x: 20, y: 20 })!
  assert.equal(rect.name, 'rect')
  assert.equal(ellipse.name, 'circle')
  assert.equal(line.name, 'line')

  let document = appendElement(workspace.document, rect)
  document = appendElement(document, ellipse)
  document = appendElement(document, line)
  document = transformSelection(document, [
    [0],
  ], { type: 'move', dx: 2, dy: 1 })!
  document = alignSelection(document, [
    [0],
    [1],
  ], 'top')!
  const duplicated = duplicateElements(document, [
    [0],
  ])!
  assert.equal(duplicated.paths.length, 1)
  document = reorderElements(duplicated.document, duplicated.paths, 'top')!
  document = deleteElements(document, [
    [0],
  ])!
  workspace = updateWorkspaceDocument(workspace, document)

  const root = getRootElement(workspace.document)
  assert.equal(root.children.length, 3)
  const exported = buildSvgExport(workspace.document, 'smoke', { sizePreset: '32', fitContent: true, optimize: true })
  assert.equal(exported.fileName, 'smoke.svg')
  assert.ok(exported.content.includes('width="32"'))
  const reparsed = parseSvg(exported.content)
  assert.equal(getRootElement(reparsed).name, 'svg')
  assert.ok(getRootElement(reparsed).children.length > 0)
})
