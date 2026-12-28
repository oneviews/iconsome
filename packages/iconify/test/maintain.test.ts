import type { IconifyJSON } from '../src/index.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  addIconToNamespace,
  createNamespaceScaffold,
  deleteNamespace,
  IconifyContributeError,
  renameNamespace,
  upsertIconAlias,
  validateNamespaceDirectory,
} from '../src/index.ts'

const CHECK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2H22V22H2Z M7 7V17H17V7Z" fill="currentColor"/></svg>'

function withTempRoot(run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-maintain-'))
  try {
    run(root)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function createNamespace(setsRoot: string, root: string, prefix: string, name = prefix): void {
  createNamespaceScaffold({ prefix, setsRoot, name })
  const svgPath = join(root, `${prefix}.svg`)
  writeFileSync(svgPath, CHECK_SVG)
  addIconToNamespace({
    prefix,
    setsRoot,
    iconName: 'check',
    svgPath,
  })
  upsertIconAlias({
    prefix,
    setsRoot,
    aliasName: 'tick',
    parent: 'check',
  })
}

function expectContributeError(code: string, action: () => unknown): IconifyContributeError {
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

test('renameNamespace guards derived/lexicon references and rewrites them explicitly', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    createNamespace(setsRoot, root, 'old')
    createNamespace(setsRoot, root, 'ext')
    writeFileSync(join(setsRoot, 'old', 'lexicon.json'), `${JSON.stringify({
      prefix: 'old',
      version: '0.1.0',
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
    writeFileSync(join(setsRoot, 'ext', 'lexicon.json'), `${JSON.stringify({
      prefix: 'ext',
      version: '0.1.0',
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
    const derivedPath = join(root, 'derived', 'registry.json')
    mkdirSync(join(root, 'derived'), { recursive: true })
    writeFileSync(derivedPath, `${JSON.stringify({
      format: 'iconsome-derived',
      formatVersion: 1,
      prefix: 'derived',
      glyphs: {
        combo: {
          reference: 'derived:combo',
          expression: 'row(old:check, ext:check, gap=2)',
          body: '<path d="M0 0H10V10H0Z" fill="currentColor"/>',
          svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M0 0H10V10H0Z" fill="currentColor"/></svg>',
          references: [
            { reference: 'old:check' },
          ],
          dependencies: [
            { reference: 'old:check', kind: 'base', version: '0.1.0' },
          ],
        },
      },
    }, null, 2)}\n`)

    const blocked = expectContributeError('dependency-conflict', () => renameNamespace({
      prefix: 'old',
      newPrefix: 'renamed',
      setsRoot,
      derivedManifestPath: derivedPath,
    }))
    assert.match(blocked.message, /old:check/)
    assert.equal(existsSync(join(setsRoot, 'renamed')), false)
    assert.equal(JSON.parse(readFileSync(derivedPath, 'utf8')).glyphs.combo.expression.includes('old:'), true)

    const dry = renameNamespace({
      prefix: 'old',
      newPrefix: 'renamed',
      setsRoot,
      derivedManifestPath: derivedPath,
      updateDerived: true,
      dryRun: true,
    })
    assert.equal(dry.dryRun, true)
    assert.deepEqual(dry.derivedReferences, ['old:check'])
    assert.equal(dry.lexiconReferences.includes('old:check'), true)
    assert.equal(dry.updatedDerived, true)
    assert.deepEqual(dry.updatedLexicons, ['ext'])
    assert.equal(existsSync(join(setsRoot, 'old')), true)
    assert.equal(existsSync(join(setsRoot, 'renamed')), false)
    assert.equal(JSON.parse(readFileSync(derivedPath, 'utf8')).glyphs.combo.expression.includes('old:'), true)

    const result = renameNamespace({
      prefix: 'old',
      newPrefix: 'renamed',
      setsRoot,
      derivedManifestPath: derivedPath,
      updateDerived: true,
    })
    assert.equal(result.dryRun, false)
    assert.equal(result.lexiconRenamed, true)
    assert.equal(result.updatedDerived, true)
    assert.equal(existsSync(join(setsRoot, 'old')), false)
    assert.equal(existsSync(join(setsRoot, 'renamed')), true)
    const manifest = JSON.parse(readFileSync(join(setsRoot, 'renamed', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.prefix, 'renamed')
    assert.deepEqual(manifest.aliases?.tick, { parent: 'check' })
    const ownLexicon = JSON.parse(readFileSync(join(setsRoot, 'renamed', 'lexicon.json'), 'utf8'))
    assert.equal(ownLexicon.prefix, 'renamed')
    assert.deepEqual(ownLexicon.glyphs.check.related, ['renamed:check'])
    const externalLexicon = JSON.parse(readFileSync(join(setsRoot, 'ext', 'lexicon.json'), 'utf8'))
    assert.equal(externalLexicon.prefix, 'ext')
    assert.deepEqual(externalLexicon.glyphs.check.related, ['renamed:check'])
    const derived = JSON.parse(readFileSync(derivedPath, 'utf8'))
    assert.equal(derived.glyphs.combo.expression, 'row(renamed:check, ext:check, gap=2)')
    assert.equal(derived.glyphs.combo.references[0].reference, 'renamed:check')
    assert.equal(derived.glyphs.combo.dependencies[0].reference, 'renamed:check')
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'renamed')).valid, true)
  })
})

test('renameNamespace handles target conflicts, force replacement and dependency-free namespaces', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    createNamespace(setsRoot, root, 'old')
    createNamespace(setsRoot, root, 'new')

    expectContributeError('namespace-exists', () => renameNamespace({ prefix: 'old', newPrefix: 'new', setsRoot }))
    const replaced = renameNamespace({
      prefix: 'old',
      newPrefix: 'new',
      setsRoot,
      force: true,
    })
    assert.equal(replaced.dryRun, false)
    assert.equal(existsSync(join(setsRoot, 'old')), false)
    const manifest = JSON.parse(readFileSync(join(setsRoot, 'new', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.prefix, 'new')
    assert.equal(manifest.icons.check?.body.includes('<path '), true)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'new')).valid, true)

    expectContributeError('invalid-prefix', () => renameNamespace({ prefix: 'new', newPrefix: 'new', setsRoot }))
    expectContributeError('namespace-not-found', () => renameNamespace({ prefix: 'ghost', newPrefix: 'other', setsRoot }))
    expectContributeError('invalid-prefix', () => renameNamespace({ prefix: 'new', newPrefix: 'Bad', setsRoot }))
  })
})

test('deleteNamespace requires explicit force, supports dry-run and reports stale references', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    createNamespace(setsRoot, root, 'old')
    const derivedPath = join(root, 'derived', 'registry.json')
    mkdirSync(join(root, 'derived'), { recursive: true })
    writeFileSync(derivedPath, `${JSON.stringify({
      glyphs: {
        combo: {
          expression: 'row(old:check)',
          references: [
            { reference: 'old:check' },
          ],
        },
      },
    })}\n`)

    expectContributeError('force-required', () => deleteNamespace({ prefix: 'old', setsRoot, derivedManifestPath: derivedPath }))
    assert.equal(existsSync(join(setsRoot, 'old')), true)

    const dry = deleteNamespace({
      prefix: 'old',
      setsRoot,
      derivedManifestPath: derivedPath,
      dryRun: true,
    })
    assert.equal(dry.dryRun, true)
    assert.equal(dry.deleted, false)
    assert.deepEqual(dry.derivedReferences, ['old:check'])
    assert.equal(existsSync(join(setsRoot, 'old')), true)

    const deleted = deleteNamespace({
      prefix: 'old',
      setsRoot,
      derivedManifestPath: derivedPath,
      force: true,
    })
    assert.equal(deleted.deleted, true)
    assert.deepEqual(deleted.derivedReferences, ['old:check'])
    assert.equal(existsSync(join(setsRoot, 'old')), false)
    expectContributeError('namespace-not-found', () => deleteNamespace({ prefix: 'old', setsRoot, force: true }))
    expectContributeError('invalid-prefix', () => deleteNamespace({ prefix: 'Bad', setsRoot, force: true }))
  })
})
