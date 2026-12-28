import type { IconifyJSON } from '../src/index.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  addIconsBatch,
  addIconToNamespace,
  cloneNamespace,
  createNamespaceScaffold,
  exportNamespace,
  IconifyContributeError,
  importNamespace,
  upsertIconAlias,
  validateNamespaceDirectory,
} from '../src/index.ts'

const CHECK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2H22V22H2Z M7 7V17H17V7Z" fill="currentColor"/></svg>'
const DOT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="currentColor"/></svg>'
const ARROW_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24"><path d="M2 2H46V22H2Z" fill="currentColor"/></svg>'

function withTempRoot(run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-transfer-'))
  try {
    run(root)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function writeSvg(root: string, name: string, content = CHECK_SVG): string {
  const path = join(root, name)
  writeFileSync(path, content)
  return path
}

function createSourceNamespace(root: string): string {
  const setsRoot = join(root, 'sets')
  createNamespaceScaffold({
    prefix: 'source',
    setsRoot,
    name: 'Source Set',
    author: 'Alice',
    license: 'MIT',
    category: 'Test',
    tags: ['demo'],
  })
  addIconToNamespace({
    prefix: 'source',
    setsRoot,
    iconName: 'check',
    svgPath: writeSvg(root, 'check.svg'),
  })
  addIconToNamespace({
    prefix: 'source',
    setsRoot,
    iconName: 'arrow',
    svgPath: writeSvg(root, 'arrow.svg', ARROW_SVG),
  })
  upsertIconAlias({
    prefix: 'source',
    setsRoot,
    aliasName: 'tick',
    parent: 'check',
    rotate: 1,
    hidden: true,
  })
  writeFileSync(join(setsRoot, 'source', 'lexicon.json'), `${JSON.stringify({
    prefix: 'source',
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
      },
    },
  }, null, 2)}\n`)
  writeFileSync(join(setsRoot, 'source', 'README.md'), '# Source\n')
  return setsRoot
}

function expectContributeError(code: string, action: () => unknown): void {
  assert.throws(action, (error: unknown) => {
    assert.ok(error instanceof IconifyContributeError)
    assert.equal(error.code, code)
    return true
  })
}

test('importNamespace imports JSON sources with create/merge/replace and dry-run', () => {
  withTempRoot((root) => {
    const setsRoot = createSourceNamespace(root)
    const sourceFile = join(root, 'source.iconify.json')
    const exported = exportNamespace({ prefix: 'source', setsRoot })
    writeFileSync(sourceFile, exported.iconifyJson)

    const dry = importNamespace({
      prefix: 'copy',
      sourcePath: sourceFile,
      setsRoot,
      dryRun: true,
      mode: 'create',
    })
    assert.equal(dry.dryRun, true)
    assert.deepEqual(dry.addedIcons, ['arrow', 'check'])
    assert.deepEqual(dry.addedAliases, ['tick'])
    assert.equal(dry.version, exported.artifact.info?.version)
    assert.equal(existsSync(join(setsRoot, 'copy')), false)

    const created = importNamespace({
      prefix: 'copy',
      sourcePath: sourceFile,
      setsRoot,
      mode: 'create',
    })
    assert.equal(created.mode, 'create')
    assert.equal(created.iconCount, 2)
    assert.equal(created.aliasCount, 1)
    const manifest = JSON.parse(readFileSync(join(setsRoot, 'copy', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.prefix, 'copy')
    assert.equal(manifest.info?.name, 'Source Set')
    assert.deepEqual(manifest.aliases?.tick, { parent: 'check', rotate: 1, hidden: true })
    assert.equal(manifest.icons.arrow?.width, 48)
    assert.equal(existsSync(join(setsRoot, 'copy', 'icons', 'arrow.svg')), true)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'copy')).valid, true)
    expectContributeError('namespace-exists', () => importNamespace({
      prefix: 'copy',
      sourcePath: sourceFile,
      setsRoot,
      mode: 'create',
    }))

    const mergeSource = JSON.parse(exported.iconifyJson) as IconifyJSON
    mergeSource.prefix = 'other'
    mergeSource.icons.check = { body: '<path d="M2 2H12V12H2Z" fill="currentColor"/>' }
    mergeSource.icons.dot = { body: '<path d="M2 2H6V6H2Z" fill="currentColor"/>' }
    delete mergeSource.aliases
    const mergeFile = join(root, 'merge.iconify.json')
    writeFileSync(mergeFile, JSON.stringify(mergeSource))

    const merged = importNamespace({
      prefix: 'copy',
      sourcePath: mergeFile,
      setsRoot,
      mode: 'merge',
    })
    assert.deepEqual(merged.skippedIcons, ['arrow', 'check'])
    assert.deepEqual(merged.addedIcons, ['dot'])
    assert.deepEqual(merged.conflicts.map(conflict => `${conflict.name}:${conflict.reason}`), ['arrow:icon-exists', 'check:icon-exists'])
    const mergedManifest = JSON.parse(readFileSync(join(setsRoot, 'copy', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(mergedManifest.icons.check?.body, exported.artifact.icons.check?.body)
    assert.equal(Object.hasOwn(mergedManifest.icons, 'dot'), true)
    assert.deepEqual(mergedManifest.aliases?.tick, { parent: 'check', rotate: 1, hidden: true })

    const forced = importNamespace({
      prefix: 'copy',
      sourcePath: mergeFile,
      setsRoot,
      mode: 'merge',
      force: true,
    })
    assert.deepEqual(forced.updatedIcons, ['arrow', 'check', 'dot'])
    assert.deepEqual(forced.addedIcons, [])
    const forcedManifest = JSON.parse(readFileSync(join(setsRoot, 'copy', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.notEqual(forcedManifest.icons.check?.body, exported.artifact.icons.check?.body)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'copy')).valid, true)

    const replaced = importNamespace({
      prefix: 'copy',
      sourcePath: sourceFile,
      setsRoot,
      mode: 'replace',
    })
    assert.equal(replaced.mode, 'replace')
    assert.equal(replaced.iconCount, 2)
    assert.deepEqual(replaced.addedIcons, ['arrow', 'check'])
    const replacedManifest = JSON.parse(readFileSync(join(setsRoot, 'copy', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(Object.hasOwn(replacedManifest.icons, 'dot'), false)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'copy')).valid, true)

    expectContributeError('namespace-not-found', () => importNamespace({
      prefix: 'ghost',
      sourcePath: sourceFile,
      setsRoot,
      mode: 'merge',
      dryRun: true,
    }))
    expectContributeError('source-not-found', () => importNamespace({
      prefix: 'xy',
      sourcePath: join(root, 'missing.json'),
      setsRoot,
      dryRun: true,
    }))
    expectContributeError('invalid-import', () => importNamespace({
      prefix: 'xy',
      sourcePath: writeSvg(root, 'bad.json', '{bad'),
      setsRoot,
      dryRun: true,
    }))
    const forcedReplace = importNamespace({
      prefix: 'copy',
      sourcePath: sourceFile,
      setsRoot,
      force: true,
    })
    assert.equal(forcedReplace.mode, 'replace')
  })
})

test('importNamespace supports bare SVG directories and bundle directories with lexicon', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    const svgDir = join(root, 'svgs')
    mkdirSync(svgDir)
    writeFileSync(join(svgDir, 'check.svg'), CHECK_SVG)
    writeFileSync(join(svgDir, 'dot.svg'), DOT_SVG)
    writeFileSync(join(svgDir, 'README.md'), 'ignored')

    const imported = importNamespace({
      prefix: 'bare',
      sourcePath: svgDir,
      setsRoot,
      mode: 'create',
    })
    assert.equal(imported.sourceKind, 'svg-dir')
    assert.deepEqual(imported.addedIcons, ['check', 'dot'])
    const manifest = JSON.parse(readFileSync(join(setsRoot, 'bare', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.info?.name, 'bare')
    assert.equal(manifest.icons.check?.body.includes('<path '), true)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'bare')).valid, true)

    const sourceSetsRoot = createSourceNamespace(join(root, 'src-root'))
    const exported = exportNamespace({ prefix: 'source', setsRoot: sourceSetsRoot, withLexicon: true })
    const bundleDir = join(root, 'bundle')
    mkdirSync(join(bundleDir, 'icons'), { recursive: true })
    writeFileSync(join(bundleDir, 'iconify.json'), exported.iconifyJson)
    for (const [name, content] of Object.entries(exported.sourceFiles))
      writeFileSync(join(bundleDir, 'icons', name), content)
    writeFileSync(join(bundleDir, 'lexicon.json'), exported.lexiconJson!)
    writeFileSync(join(bundleDir, 'README.md'), '# Bundle\n')

    const bunded = importNamespace({
      prefix: 'from-bundle',
      sourcePath: bundleDir,
      setsRoot,
      mode: 'create',
    })
    assert.equal(bunded.sourceKind, 'bundle')
    assert.equal(bunded.lexiconCopied, true)
    assert.equal(bunded.iconCount, 2)
    assert.equal(bunded.aliasCount, 1)
    const lexicon = JSON.parse(readFileSync(join(setsRoot, 'from-bundle', 'lexicon.json'), 'utf8')) as { prefix: string }
    assert.equal(lexicon.prefix, 'from-bundle')
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'from-bundle')).valid, true)

    const emptyDir = join(root, 'empty')
    mkdirSync(emptyDir)
    expectContributeError('invalid-import', () => importNamespace({
      prefix: 'empty',
      sourcePath: emptyDir,
      setsRoot,
      dryRun: true,
    }))
  })
})

test('cloneNamespace copies files, rewrites prefix, name and optional lexicon', () => {
  withTempRoot((root) => {
    const setsRoot = createSourceNamespace(root)
    const dry = cloneNamespace({
      sourcePrefix: 'source',
      targetPrefix: 'clone',
      setsRoot,
      name: 'Clone Set',
      withLexicon: true,
      dryRun: true,
    })
    assert.equal(dry.dryRun, true)
    assert.equal(existsSync(join(setsRoot, 'clone')), false)

    const cloned = cloneNamespace({
      sourcePrefix: 'source',
      targetPrefix: 'clone',
      setsRoot,
      name: 'Clone Set',
      withLexicon: true,
    })
    assert.equal(cloned.name, 'Clone Set')
    assert.equal(cloned.iconCount, 2)
    assert.equal(cloned.aliasCount, 1)
    assert.equal(cloned.lexiconCopied, true)
    assert.equal(cloned.readmeCopied, true)
    const manifest = JSON.parse(readFileSync(join(setsRoot, 'clone', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.prefix, 'clone')
    assert.equal(manifest.info?.name, 'Clone Set')
    assert.deepEqual(manifest.aliases?.tick, { parent: 'check', rotate: 1, hidden: true })
    assert.equal(JSON.parse(readFileSync(join(setsRoot, 'clone', 'lexicon.json'), 'utf8')).prefix, 'clone')
    assert.equal(readFileSync(join(setsRoot, 'clone', 'README.md'), 'utf8'), '# Source\n')
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'clone')).valid, true)

    expectContributeError('namespace-exists', () => cloneNamespace({ sourcePrefix: 'source', targetPrefix: 'clone', setsRoot }))
    const replaced = cloneNamespace({
      sourcePrefix: 'source',
      targetPrefix: 'clone',
      setsRoot,
      force: true,
      name: 'Clone 2',
    })
    assert.equal(replaced.name, 'Clone 2')
    assert.equal(replaced.lexiconCopied, false)
    expectContributeError('invalid-prefix', () => cloneNamespace({ sourcePrefix: 'source', targetPrefix: 'source', setsRoot }))
    expectContributeError('namespace-not-found', () => cloneNamespace({ sourcePrefix: 'ghost', targetPrefix: 'xy', setsRoot }))
  })
})

test('addIconsBatch adds atomically, supports force and dry-run, and rolls back failures', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    createNamespaceScaffold({ prefix: 'acme', setsRoot, name: 'Acme' })
    addIconToNamespace({
      prefix: 'acme',
      setsRoot,
      iconName: 'check',
      svgPath: writeSvg(root, 'check.svg'),
    })
    const dotPath = writeSvg(root, 'dot.svg', DOT_SVG)
    const arrowPath = writeSvg(root, 'arrow.svg', ARROW_SVG)

    const dry = addIconsBatch({
      prefix: 'acme',
      setsRoot,
      icons: [
        { name: 'dot', svgPath: dotPath },
        { name: 'arrow', svgPath: arrowPath },
      ],
      dryRun: true,
    })
    assert.equal(dry.dryRun, true)
    assert.deepEqual(dry.added, ['dot', 'arrow'])
    assert.equal(existsSync(join(setsRoot, 'acme', 'icons', 'dot.svg')), false)
    assert.equal(JSON.parse(readFileSync(join(setsRoot, 'acme', 'iconify.json'), 'utf8')).icons.dot, undefined)

    const added = addIconsBatch({
      prefix: 'acme',
      setsRoot,
      icons: [
        { name: 'dot', svgPath: dotPath },
        { name: 'arrow', svgPath: arrowPath },
      ],
    })
    assert.deepEqual(added.added, ['dot', 'arrow'])
    assert.equal(added.iconCount, 3)
    assert.equal(JSON.parse(readFileSync(join(setsRoot, 'acme', 'iconify.json'), 'utf8')).icons.arrow.width, 48)

    expectContributeError('icon-exists', () => addIconsBatch({
      prefix: 'acme',
      setsRoot,
      icons: [
        { name: 'dot', svgPath: dotPath },
        { name: 'new-one', svgPath: arrowPath },
      ],
    }))
    assert.equal(existsSync(join(setsRoot, 'acme', 'icons', 'new-one.svg')), false)

    const updated = addIconsBatch({
      prefix: 'acme',
      setsRoot,
      icons: [
        { name: 'dot', svgPath: arrowPath },
      ],
      force: true,
    })
    assert.deepEqual(updated.updated, ['dot'])
    assert.equal(JSON.parse(readFileSync(join(setsRoot, 'acme', 'iconify.json'), 'utf8')).icons.dot.width, 48)

    const invalidSvg = writeSvg(root, 'bad.svg', '<svg></svg>')
    expectContributeError('invalid-source', () => addIconsBatch({
      prefix: 'acme',
      setsRoot,
      icons: [
        { name: 'fresh', svgPath: arrowPath },
        { name: 'bad', svgPath: invalidSvg },
      ],
    }))
    assert.equal(existsSync(join(setsRoot, 'acme', 'icons', 'fresh.svg')), false)

    expectContributeError('icon-conflict', () => addIconsBatch({
      prefix: 'acme',
      setsRoot,
      icons: [
        { name: 'dup', svgPath: dotPath },
        { name: 'dup', svgPath: arrowPath },
      ],
      dryRun: true,
    }))
    expectContributeError('source-not-found', () => addIconsBatch({
      prefix: 'acme',
      setsRoot,
      icons: [
        {
          name: 'missing',
          svgPath: join(root, 'missing.svg'),
        },
      ],
      dryRun: true,
    }))
    expectContributeError('invalid-icon-name', () => addIconsBatch({
      prefix: 'acme',
      setsRoot,
      icons: [
        { name: 'Bad', svgPath: dotPath },
      ],
      dryRun: true,
    }))
  })
})
