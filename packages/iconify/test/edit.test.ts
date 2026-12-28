import type { IconifyJSON } from '../src/index.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  addIconToNamespace,
  createNamespaceScaffold,
  editNamespaceEntry,
  IconifyContributeError,
  upsertIconAlias,
  validateNamespaceDirectory,
} from '../src/index.ts'

const CHECK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2H22V22H2Z M7 7V17H17V7Z" fill="currentColor"/></svg>'

function withTempRoot(run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-edit-'))
  try {
    run(root)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function expectError(code: string, action: () => unknown): IconifyContributeError {
  try {
    action()
  }
  catch (error) {
    assert.ok(error instanceof IconifyContributeError)
    assert.equal(error.code, code)
    return error
  }
  assert.fail(`expected ${code}`)
}

function setup(root: string): { setsRoot: string, derivedPath: string } {
  const setsRoot = join(root, 'sets')
  createNamespaceScaffold({ prefix: 'old', setsRoot, name: 'Old' })
  const svg = join(root, 'check.svg')
  writeFileSync(svg, CHECK_SVG)
  addIconToNamespace({
    prefix: 'old',
    setsRoot,
    iconName: 'check',
    svgPath: svg,
  })
  upsertIconAlias({
    prefix: 'old',
    setsRoot,
    aliasName: 'tick',
    parent: 'check',
  })
  writeFileSync(join(setsRoot, 'old', 'lexicon.json'), `${JSON.stringify({
    prefix: 'old',
    glyphs: {
      check: {
        senses: [
          {
            id: 'confirm',
            labels: { en: 'confirm' },
            roles: ['action'],
          },
        ],
        related: ['old:check'],
      },
    },
  }, null, 2)}\n`)
  createNamespaceScaffold({ prefix: 'ext', setsRoot, name: 'Ext' })
  writeFileSync(join(setsRoot, 'ext', 'lexicon.json'), `${JSON.stringify({
    prefix: 'ext',
    glyphs: {
      thing: {
        senses: [
          {
            id: 'thing',
            labels: { en: 'thing' },
            roles: ['object'],
          },
        ],
        related: ['old:check'],
      },
    },
  }, null, 2)}\n`)
  const derivedPath = join(root, 'derived', 'registry.json')
  mkdirSync(join(root, 'derived'), { recursive: true })
  writeFileSync(derivedPath, `${JSON.stringify({
    format: 'iconsome-derived',
    formatVersion: 1,
    prefix: 'derived',
    glyphs: {
      combo: {
        expression: 'row(old:check)',
        references: [
          { reference: 'old:check' },
        ],
      },
    },
  }, null, 2)}\n`)
  return { setsRoot, derivedPath }
}

test('editNamespaceEntry updates icon and alias metadata and scales icon dimensions', () => {
  withTempRoot((root) => {
    const { setsRoot } = setup(root)
    const iconEdited = editNamespaceEntry({
      prefix: 'old',
      name: 'check',
      setsRoot,
      patch: { hidden: true, rotate: 1, hFlip: true },
    })
    assert.equal(iconEdited.kind, 'icon')
    assert.deepEqual(iconEdited.changes, ['hidden', 'hFlip', 'rotate'])
    let manifest = JSON.parse(readFileSync(join(setsRoot, 'old', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.icons.check?.hidden, true)
    assert.equal(manifest.icons.check?.rotate, 1)
    assert.equal(manifest.icons.check?.hFlip, true)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'old')).valid, true)

    const aliasEdited = editNamespaceEntry({
      prefix: 'old',
      name: 'tick',
      setsRoot,
      patch: { hidden: true, rotate: 2, width: 20 },
      dryRun: true,
    })
    assert.equal(aliasEdited.kind, 'alias')
    assert.equal(aliasEdited.dryRun, true)
    manifest = JSON.parse(readFileSync(join(setsRoot, 'old', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.deepEqual(manifest.aliases?.tick, { parent: 'check' })
    editNamespaceEntry({
      prefix: 'old',
      name: 'tick',
      setsRoot,
      patch: { hidden: true, rotate: 2, width: 20 },
    })
    manifest = JSON.parse(readFileSync(join(setsRoot, 'old', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.deepEqual(manifest.aliases?.tick, {
      parent: 'check',
      hidden: true,
      rotate: 2,
      width: 20,
    })

    const scaled = editNamespaceEntry({
      prefix: 'old',
      name: 'check',
      setsRoot,
      patch: { width: 48 },
    })
    assert.equal(scaled.changes.includes('width'), true)
    manifest = JSON.parse(readFileSync(join(setsRoot, 'old', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.icons.check?.width, 48)
    assert.equal(manifest.icons.check?.height, undefined)
    const source = readFileSync(join(setsRoot, 'old', 'icons', 'check.svg'), 'utf8')
    assert.match(source, /viewBox="0 0 48 24"/)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'old')).valid, true)

    editNamespaceEntry({
      prefix: 'old',
      name: 'check',
      setsRoot,
      patch: { width: null },
    })
    manifest = JSON.parse(readFileSync(join(setsRoot, 'old', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.icons.check?.width, undefined)
    assert.match(readFileSync(join(setsRoot, 'old', 'icons', 'check.svg'), 'utf8'), /viewBox="0 0 24 24"/)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'old')).valid, true)

    expectError('entry-not-found', () => editNamespaceEntry({
      prefix: 'old',
      name: 'ghost',
      setsRoot,
      patch: { hidden: true },
    }))
    expectError('invalid-meta', () => editNamespaceEntry({
      prefix: 'old',
      name: 'check',
      setsRoot,
      patch: {},
    }))
    expectError('invalid-icon-name', () => editNamespaceEntry({
      prefix: 'old',
      name: 'check',
      setsRoot,
      patch: { rename: 'Bad' },
    }))
  })
})

test('editNamespaceEntry rename guards/rewrites derived and lexicon references', () => {
  withTempRoot((root) => {
    const { setsRoot, derivedPath } = setup(root)
    expectError('dependency-conflict', () => editNamespaceEntry({
      prefix: 'old',
      name: 'check',
      setsRoot,
      patch: { rename: 'done' },
      derivedManifestPath: derivedPath,
    }))

    const dry = editNamespaceEntry({
      prefix: 'old',
      name: 'check',
      setsRoot,
      patch: { rename: 'done' },
      derivedManifestPath: derivedPath,
      updateDerived: true,
      dryRun: true,
    })
    assert.equal(dry.dryRun, true)
    assert.equal(dry.name, 'done')
    assert.equal(dry.updatedDerived, true)
    assert.equal(dry.lexiconUpdated, true)
    assert.equal(existsSync(join(setsRoot, 'old', 'icons', 'done.svg')), false)
    assert.equal(JSON.parse(readFileSync(derivedPath, 'utf8')).glyphs.combo.expression, 'row(old:check)')

    const renamed = editNamespaceEntry({
      prefix: 'old',
      name: 'check',
      setsRoot,
      patch: { rename: 'done' },
      derivedManifestPath: derivedPath,
      updateDerived: true,
    })
    assert.equal(renamed.previousName, 'check')
    assert.equal(renamed.name, 'done')
    assert.deepEqual(renamed.updatedAliases, ['tick'])
    assert.deepEqual(renamed.updatedLexicons, ['ext'])
    assert.equal(existsSync(join(setsRoot, 'old', 'icons', 'check.svg')), false)
    assert.equal(existsSync(join(setsRoot, 'old', 'icons', 'done.svg')), true)
    const manifest = JSON.parse(readFileSync(join(setsRoot, 'old', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(Object.hasOwn(manifest.icons, 'check'), false)
    assert.equal(Object.hasOwn(manifest.icons, 'done'), true)
    assert.equal(manifest.aliases?.tick?.parent, 'done')
    const ownLexicon = JSON.parse(readFileSync(join(setsRoot, 'old', 'lexicon.json'), 'utf8'))
    assert.equal(Object.hasOwn(ownLexicon.glyphs, 'check'), false)
    assert.equal(Object.hasOwn(ownLexicon.glyphs, 'done'), true)
    assert.deepEqual(ownLexicon.glyphs.done.related, ['old:done'])
    const extLexicon = JSON.parse(readFileSync(join(setsRoot, 'ext', 'lexicon.json'), 'utf8'))
    assert.deepEqual(extLexicon.glyphs.thing.related, ['old:done'])
    const derived = JSON.parse(readFileSync(derivedPath, 'utf8'))
    assert.equal(derived.glyphs.combo.expression, 'row(old:done)')
    assert.equal(derived.glyphs.combo.references[0].reference, 'old:done')
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'old')).valid, true)
  })
})
