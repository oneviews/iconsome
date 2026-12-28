import type { IconifyJSON } from '../src/index.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  addIconToNamespace,
  createNamespaceScaffold,
  IconifyContributeError,
  listNamespaces,
  normalizeIconSvg,
  removeFromNamespace,
  updateNamespaceMeta,
  upsertIconAlias,
  validateNamespaceDirectory,
} from '../src/index.ts'

const CIRCLE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
const WIDE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24"><path d="M2 2h44v20H2z" fill="currentColor"/></svg>'

function writeTempSvg(root: string, name: string, content: string): string {
  const file = join(root, name)
  writeFileSync(file, content)
  return file
}

function withTempRoot(run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-contribute-'))
  try {
    run(root)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function writeSvg(root: string, name: string, content: string): string {
  const path = join(root, name)
  writeFileSync(path, content)
  return path
}

test('createNamespaceScaffold creates a minimal namespace layout with options', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    const result = createNamespaceScaffold({
      prefix: 'acme',
      setsRoot,
      name: 'Acme Icons',
      author: 'Alice',
      license: 'MIT',
      category: 'General',
      tags: ['demo', 'demo', ' test '],
      palette: true,
    })

    assert.equal(result.prefix, 'acme')
    assert.equal(result.directory, join(setsRoot, 'acme'))
    assert.equal(result.iconsDirectory, join(setsRoot, 'acme', 'icons'))
    assert.ok(existsSync(result.manifestPath))
    assert.ok(existsSync(result.iconsDirectory))

    const manifest = JSON.parse(readFileSync(result.manifestPath, 'utf8')) as IconifyJSON
    assert.deepEqual(manifest, {
      prefix: 'acme',
      info: {
        name: 'Acme Icons',
        author: { name: 'Alice' },
        license: { title: 'MIT', spdx: 'MIT' },
        category: 'General',
        tags: ['demo', 'test'],
        palette: true,
      },
      width: 24,
      height: 24,
      icons: {},
    })
    assert.deepEqual(result.manifest, manifest)

    const defaults = createNamespaceScaffold({ prefix: 'plain', setsRoot })
    const defaultsManifest = JSON.parse(readFileSync(defaults.manifestPath, 'utf8')) as IconifyJSON
    assert.equal(defaultsManifest.info?.name, 'plain')
    assert.equal(defaultsManifest.info?.palette, false)
    assert.equal(defaultsManifest.width, 24)
    assert.equal(defaultsManifest.height, 24)
  })
})

test('createNamespaceScaffold rejects invalid prefixes and existing namespaces', () => {
  withTempRoot((root) => {
    assert.throws(
      () => createNamespaceScaffold({
        prefix: 'Bad_Prefix',
        setsRoot: join(root, 'sets'),
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-prefix',
    )
    assert.throws(
      () => createNamespaceScaffold({
        prefix: 'icons',
        setsRoot: join(root, 'sets'),
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-prefix',
    )
    createNamespaceScaffold({
      prefix: 'acme',
      setsRoot: join(root, 'sets'),
    })
    assert.throws(
      () => createNamespaceScaffold({
        prefix: 'acme',
        setsRoot: join(root, 'sets'),
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'namespace-exists',
    )
  })
})

test('addIconToNamespace normalizes source, syncs manifest and passes validation', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    const scaffold = createNamespaceScaffold({ prefix: 'acme', setsRoot })
    const svgPath = writeSvg(root, 'circle.svg', CIRCLE_SVG)

    const added = addIconToNamespace({
      prefix: 'acme',
      iconName: 'circle',
      svgPath,
      setsRoot,
    })
    assert.equal(added.replaced, false)
    assert.equal(added.sourcePath, join(scaffold.iconsDirectory, 'circle.svg'))
    assert.equal(added.width, 24)
    assert.equal(added.height, 24)

    const manifest = JSON.parse(readFileSync(scaffold.manifestPath, 'utf8')) as IconifyJSON
    const icon = manifest.icons.circle!
    assert.equal(icon.body, added.body)
    assert.equal(icon.width, undefined)
    assert.equal(icon.height, undefined)
    assert.equal(manifest.info?.total, 1)
    assert.match(manifest.info?.version ?? '', /^0\.1\.0\+[0-9a-f]{8}$/)

    const sourceText = readFileSync(added.sourcePath, 'utf8')
    assert.ok(sourceText.endsWith('\n'))
    const normalizedSource = normalizeIconSvg(sourceText)
    assert.equal(normalizedSource.body, icon.body)
    assert.equal(normalizedSource.width, 24)
    assert.equal(normalizedSource.height, 24)
    assert.deepEqual(validateNamespaceDirectory(scaffold.directory).issues, [])
    assert.deepEqual(added.manifest.icons.circle?.body, icon.body)

    // A differently sized icon records width/height overrides.
    const widePath = writeSvg(root, 'wide.svg', WIDE_SVG)
    const wide = addIconToNamespace({
      prefix: 'acme',
      iconName: 'wide',
      svgPath: widePath,
      setsRoot,
    })
    assert.equal(wide.width, 48)
    assert.equal(wide.height, 24)
    const updated = JSON.parse(readFileSync(scaffold.manifestPath, 'utf8')) as IconifyJSON
    assert.equal(updated.icons.wide?.width, 48)
    assert.equal(updated.icons.wide?.height, undefined)
    assert.equal(updated.info?.total, 2)
    assert.deepEqual(validateNamespaceDirectory(scaffold.directory).issues, [])
  })
})

test('addIconToNamespace protects existing icons, aliases and preserves metadata on force', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    const scaffold = createNamespaceScaffold({ prefix: 'acme', setsRoot })
    const svgPath = writeSvg(root, 'circle.svg', CIRCLE_SVG)
    addIconToNamespace({
      prefix: 'acme',
      iconName: 'circle',
      svgPath,
      setsRoot,
    })

    // Add alias metadata to the manifest and an optional icon flag.
    const manifest = JSON.parse(readFileSync(scaffold.manifestPath, 'utf8')) as IconifyJSON
    manifest.aliases = {
      dot: { parent: 'circle' },
    }
    manifest.icons.circle = { ...manifest.icons.circle!, hidden: true }
    writeFileSync(scaffold.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

    assert.throws(
      () => addIconToNamespace({
        prefix: 'acme',
        iconName: 'circle',
        svgPath,
        setsRoot,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'icon-exists',
    )
    assert.throws(
      () => addIconToNamespace({
        prefix: 'acme',
        iconName: 'dot',
        svgPath,
        setsRoot,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'alias-conflict',
    )

    const replacementSource = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="8" cy="8" r="4" fill="currentColor"/></svg>'
    const replacementPath = writeSvg(root, 'circle-new.svg', replacementSource)
    const replaced = addIconToNamespace({
      prefix: 'acme',
      iconName: 'circle',
      svgPath: replacementPath,
      setsRoot,
      force: true,
    })
    assert.equal(replaced.replaced, true)
    const updated = JSON.parse(readFileSync(scaffold.manifestPath, 'utf8')) as IconifyJSON
    assert.equal(updated.icons.circle?.hidden, true)
    assert.equal(updated.icons.circle?.body, normalizeIconSvg(replacementSource).body)
    assert.deepEqual(updated.aliases, {
      dot: { parent: 'circle' },
    })
    assert.equal(updated.info?.total, 2)
    assert.deepEqual(validateNamespaceDirectory(scaffold.directory).issues, [])
  })
})

test('addIconToNamespace reports typed errors for invalid inputs and rolls back failed builds', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    assert.throws(
      () => addIconToNamespace({
        prefix: 'acme',
        iconName: 'circle',
        svgPath: writeSvg(root, 'c.svg', CIRCLE_SVG),
        setsRoot,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'namespace-not-found',
    )

    const scaffold = createNamespaceScaffold({ prefix: 'acme', setsRoot })
    assert.throws(
      () => addIconToNamespace({
        prefix: 'Bad_Prefix',
        iconName: 'circle',
        svgPath: writeSvg(root, 'c.svg', CIRCLE_SVG),
        setsRoot,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-prefix',
    )
    assert.throws(
      () => addIconToNamespace({
        prefix: 'acme',
        iconName: 'Bad_Name',
        svgPath: writeSvg(root, 'c.svg', CIRCLE_SVG),
        setsRoot,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-icon-name',
    )
    assert.throws(
      () => addIconToNamespace({
        prefix: 'acme',
        iconName: 'circle',
        svgPath: join(root, 'missing.svg'),
        setsRoot,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'source-not-found',
    )
    assert.throws(
      () => addIconToNamespace({
        prefix: 'acme',
        iconName: 'circle',
        svgPath: writeSvg(root, 'empty.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>'),
        setsRoot,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-source',
    )

    // Reference a missing source to trigger a build failure; the new source must be rolled back.
    const brokenManifest = JSON.parse(readFileSync(scaffold.manifestPath, 'utf8')) as IconifyJSON
    brokenManifest.icons = {
      ghost: { body: '<path d="M0 0h1"/>' },
    }
    writeFileSync(scaffold.manifestPath, `${JSON.stringify(brokenManifest, null, 2)}\n`)
    const beforeManifest = readFileSync(scaffold.manifestPath, 'utf8')
    const validSvg = writeSvg(root, 'ok.svg', CIRCLE_SVG)
    assert.throws(
      () => addIconToNamespace({
        prefix: 'acme',
        iconName: 'ok',
        svgPath: validSvg,
        setsRoot,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'build-failed',
    )
    assert.equal(existsSync(join(scaffold.iconsDirectory, 'ok.svg')), false)
    assert.equal(readFileSync(scaffold.manifestPath, 'utf8'), beforeManifest)
  })
})

test('addIconToNamespace handles malformed manifests and missing manifests', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    const scaffold = createNamespaceScaffold({ prefix: 'acme', setsRoot })
    const svgPath = writeSvg(root, 'circle.svg', CIRCLE_SVG)

    writeFileSync(scaffold.manifestPath, '{broken')
    assert.throws(
      () => addIconToNamespace({
        prefix: 'acme',
        iconName: 'circle',
        svgPath,
        setsRoot,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-manifest',
    )

    rmSync(scaffold.manifestPath)
    assert.throws(
      () => addIconToNamespace({
        prefix: 'acme',
        iconName: 'circle',
        svgPath,
        setsRoot,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'missing-manifest',
    )
  })
})

test('upsertIconAlias adds, updates and validates aliases with options', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    const scaffold = createNamespaceScaffold({ prefix: 'acme', setsRoot })
    addIconToNamespace({
      prefix: 'acme',
      iconName: 'circle',
      svgPath: writeSvg(root, 'circle.svg', CIRCLE_SVG),
      setsRoot,
    })
    addIconToNamespace({
      prefix: 'acme',
      iconName: 'wide',
      svgPath: writeSvg(root, 'wide.svg', WIDE_SVG),
      setsRoot,
    })

    const added = upsertIconAlias({
      prefix: 'acme',
      setsRoot,
      aliasName: 'tick',
      parent: 'circle',
      rotate: 1,
      hFlip: true,
      vFlip: true,
      hidden: true,
      width: 20,
      height: 20,
    })
    assert.equal(added.updated, false)
    assert.equal(added.parent, 'circle')
    assert.deepEqual(added.manifest.aliases?.tick, {
      parent: 'circle',
      rotate: 1,
      hFlip: true,
      vFlip: true,
      hidden: true,
      width: 20,
      height: 20,
    })
    assert.equal(added.manifest.info?.total, 3)
    assert.deepEqual(validateNamespaceDirectory(scaffold.directory).issues, [])

    const updated = upsertIconAlias({
      prefix: 'acme',
      setsRoot,
      aliasName: 'tick',
      parent: 'wide',
    })
    assert.equal(updated.updated, true)
    assert.deepEqual(updated.manifest.aliases?.tick, { parent: 'wide' })
    assert.equal(updated.manifest.info?.total, 3)
    assert.equal(updated.manifest.info?.version, added.manifest.info?.version)
    assert.deepEqual(validateNamespaceDirectory(scaffold.directory).issues, [])

    assert.throws(
      () => upsertIconAlias({
        prefix: 'acme',
        setsRoot,
        aliasName: 'circle',
        parent: 'wide',
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'icon-conflict',
    )
    assert.throws(
      () => upsertIconAlias({
        prefix: 'acme',
        setsRoot,
        aliasName: 'ghost',
        parent: 'missing',
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'parent-not-found',
    )
    assert.throws(
      () => upsertIconAlias({
        prefix: 'acme',
        setsRoot,
        aliasName: 'self',
        parent: 'self',
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-alias',
    )
    assert.throws(
      () => upsertIconAlias({
        prefix: 'acme',
        setsRoot,
        aliasName: 'Bad_Alias',
        parent: 'wide',
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-icon-name',
    )
    assert.throws(
      () => upsertIconAlias({
        prefix: 'acme',
        setsRoot,
        aliasName: 'rot',
        parent: 'wide',
        rotate: 4,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-alias',
    )
    assert.throws(
      () => upsertIconAlias({
        prefix: 'acme',
        setsRoot,
        aliasName: 'sized',
        parent: 'wide',
        width: 0,
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-alias',
    )
    assert.throws(
      () => upsertIconAlias({
        prefix: 'missing',
        setsRoot,
        aliasName: 'tick',
        parent: 'circle',
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'namespace-not-found',
    )
  })
})

test('upsertIconAlias rolls back the manifest when the build fails', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    const scaffold = createNamespaceScaffold({ prefix: 'acme', setsRoot })
    addIconToNamespace({
      prefix: 'acme',
      iconName: 'circle',
      svgPath: writeSvg(root, 'circle.svg', CIRCLE_SVG),
      setsRoot,
    })
    const manifest = JSON.parse(readFileSync(scaffold.manifestPath, 'utf8')) as IconifyJSON
    manifest.aliases = {
      broken: { parent: 'missing' },
    }
    writeFileSync(scaffold.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
    const before = readFileSync(scaffold.manifestPath, 'utf8')

    assert.throws(
      () => upsertIconAlias({
        prefix: 'acme',
        setsRoot,
        aliasName: 'tick',
        parent: 'circle',
      }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'build-failed',
    )
    assert.equal(readFileSync(scaffold.manifestPath, 'utf8'), before)
  })
})

test('removeFromNamespace removes aliases, icons and dependent aliases safely', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    const scaffold = createNamespaceScaffold({ prefix: 'acme', setsRoot })
    const circle = addIconToNamespace({
      prefix: 'acme',
      iconName: 'circle',
      svgPath: writeSvg(root, 'circle.svg', CIRCLE_SVG),
      setsRoot,
    })
    addIconToNamespace({
      prefix: 'acme',
      iconName: 'wide',
      svgPath: writeSvg(root, 'wide.svg', WIDE_SVG),
      setsRoot,
    })
    upsertIconAlias({
      prefix: 'acme',
      setsRoot,
      aliasName: 'tick',
      parent: 'circle',
    })
    upsertIconAlias({
      prefix: 'acme',
      setsRoot,
      aliasName: 'dot',
      parent: 'circle',
    })

    const removedAlias = removeFromNamespace({ prefix: 'acme', setsRoot, name: 'tick' })
    assert.equal(removedAlias.kind, 'alias')
    assert.deepEqual(Object.keys(removedAlias.manifest.aliases ?? {}), ['dot'])
    assert.equal(removedAlias.manifest.info?.total, 3)
    assert.deepEqual(validateNamespaceDirectory(scaffold.directory).issues, [])

    assert.throws(
      () => removeFromNamespace({ prefix: 'acme', setsRoot, name: 'circle' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'alias-dependency',
    )
    assert.ok(existsSync(circle.sourcePath))

    const removedIcon = removeFromNamespace({
      prefix: 'acme',
      setsRoot,
      name: 'circle',
      force: true,
    })
    assert.equal(removedIcon.kind, 'icon')
    assert.deepEqual(removedIcon.removedAliases, ['dot'])
    assert.equal(existsSync(circle.sourcePath), false)
    assert.deepEqual(Object.keys(removedIcon.manifest.icons ?? {}), ['wide'])
    assert.equal(removedIcon.manifest.aliases, undefined)
    assert.equal(removedIcon.manifest.info?.total, 1)
    assert.deepEqual(validateNamespaceDirectory(scaffold.directory).issues, [])

    assert.throws(
      () => removeFromNamespace({ prefix: 'acme', setsRoot, name: 'wide' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'last-icon',
    )
    assert.ok(existsSync(join(scaffold.iconsDirectory, 'wide.svg')))
    assert.throws(
      () => removeFromNamespace({ prefix: 'acme', setsRoot, name: 'ghost' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'entry-not-found',
    )
    assert.throws(
      () => removeFromNamespace({ prefix: 'missing', setsRoot, name: 'wide' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'namespace-not-found',
    )
  })
})

test('removeFromNamespace rolls back source and manifest when the build fails', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    const scaffold = createNamespaceScaffold({ prefix: 'acme', setsRoot })
    const circle = addIconToNamespace({
      prefix: 'acme',
      iconName: 'circle',
      svgPath: writeSvg(root, 'circle.svg', CIRCLE_SVG),
      setsRoot,
    })
    addIconToNamespace({
      prefix: 'acme',
      iconName: 'wide',
      svgPath: writeSvg(root, 'wide.svg', WIDE_SVG),
      setsRoot,
    })
    // Add an invalid orphan source so the next build fails.
    writeFileSync(join(scaffold.iconsDirectory, 'broken.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>')
    const beforeManifest = readFileSync(scaffold.manifestPath, 'utf8')
    const beforeSource = readFileSync(circle.sourcePath, 'utf8')

    assert.throws(
      () => removeFromNamespace({ prefix: 'acme', setsRoot, name: 'circle' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'build-failed',
    )
    assert.equal(readFileSync(scaffold.manifestPath, 'utf8'), beforeManifest)
    assert.ok(existsSync(circle.sourcePath))
    assert.equal(readFileSync(circle.sourcePath, 'utf8'), beforeSource)
  })
})

test('listNamespaces summarizes namespaces and optional entries', () => {
  withTempRoot((root) => {
    const setsRoot = join(root, 'sets')
    assert.throws(
      () => listNamespaces({ setsRoot }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'sets-not-found',
    )
    mkdirSync(setsRoot, { recursive: true })
    mkdirSync(join(setsRoot, 'ignored'), { recursive: true })
    assert.deepEqual(listNamespaces({ setsRoot }), [])

    const scaffold = createNamespaceScaffold({ prefix: 'acme', name: 'Acme Icons', setsRoot })
    addIconToNamespace({
      prefix: 'acme',
      iconName: 'circle',
      svgPath: writeSvg(root, 'circle.svg', CIRCLE_SVG),
      setsRoot,
    })
    upsertIconAlias({
      prefix: 'acme',
      setsRoot,
      aliasName: 'tick',
      parent: 'circle',
    })
    const manifest = JSON.parse(readFileSync(scaffold.manifestPath, 'utf8')) as IconifyJSON

    const all = listNamespaces({ setsRoot })
    assert.equal(all.length, 1)
    assert.deepEqual(all[0], {
      prefix: 'acme',
      directory: scaffold.directory,
      name: 'Acme Icons',
      version: manifest.info?.version ?? null,
      width: 24,
      height: 24,
      category: null,
      tags: [],
      palette: false,
      authors: [],
      icons: ['circle'],
      aliases: [
        { name: 'tick', parent: 'circle' },
      ],
      iconCount: 1,
      aliasCount: 1,
      total: 2,
    })

    const single = listNamespaces({ setsRoot, prefix: 'acme' })
    assert.equal(single.length, 1)
    assert.equal(single[0]?.prefix, 'acme')
    assert.throws(
      () => listNamespaces({ setsRoot, prefix: 'missing' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'namespace-not-found',
    )
    assert.throws(
      () => listNamespaces({ setsRoot, prefix: 'Bad_Prefix' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-prefix',
    )
    writeFileSync(scaffold.manifestPath, '{broken')
    assert.throws(
      () => listNamespaces({ setsRoot, prefix: 'acme' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-manifest',
    )
  })
})

test('updateNamespaceMeta updates info fields, preserves others and rebuilds', () => {
  withTempRoot((root) => {
    const options = {
      prefix: 'acme',
      setsRoot: root,
      name: 'Acme Icons',
      author: 'Alice',
      license: 'MIT',
      category: 'General',
      tags: ['ui', 'ui', 'demo'],
      palette: true as const,
    }
    const scaffold = createNamespaceScaffold({ ...options, category: undefined, tags: [] })
    addIconToNamespace({
      prefix: 'acme',
      iconName: 'circle',
      svgPath: writeTempSvg(root, 'circle.svg', CIRCLE_SVG),
      setsRoot: root,
    })
    upsertIconAlias({
      prefix: 'acme',
      setsRoot: root,
      aliasName: 'ring',
      parent: 'circle',
    })
    const before = JSON.parse(readFileSync(scaffold.manifestPath, 'utf8')) as IconifyJSON
    assert.notEqual(before.info?.version, '2.0.0')

    const result = updateNamespaceMeta({
      prefix: 'acme',
      setsRoot: root,
      name: 'Acme Icons',
      author: 'Alice',
      license: 'MIT',
      version: '2.0.0',
      category: 'Interface',
      tags: ['UI', 'demo', 'ui'],
      palette: 'only',
    })
    assert.equal(result.updated, true)
    assert.deepEqual(result.changes, [
      'name',
      'author',
      'license',
      'version',
      'category',
      'tags',
      'palette',
    ])
    assert.equal(result.manifest.info?.name, 'Acme Icons')
    assert.deepEqual(result.manifest.info?.author, { name: 'Alice' })
    assert.deepEqual(result.manifest.info?.license, { title: 'MIT', spdx: 'MIT' })
    assert.equal(result.manifest.info?.version, '2.0.0')
    assert.equal(result.manifest.info?.category, 'Interface')
    assert.deepEqual(result.manifest.info?.tags, ['UI', 'demo'])
    assert.equal(result.manifest.info?.palette, 'only')
    assert.equal(result.manifest.info?.total, 2)
    assert.ok(result.manifest.icons.circle)
    assert.equal(result.manifest.aliases?.ring?.parent, 'circle')
    assert.deepEqual(validateNamespaceDirectory(join(root, 'acme')).issues, [])

    // Clearing tags and toggling palette preserves other fields.
    const cleared = updateNamespaceMeta({
      prefix: 'acme',
      setsRoot: root,
      clearTags: true,
      palette: false,
    })
    assert.equal(cleared.manifest.info?.tags, undefined)
    assert.equal(cleared.manifest.info?.palette, false)
    assert.equal(cleared.manifest.info?.name, 'Acme Icons')
    assert.deepEqual(cleared.changes, ['tags', 'palette'])
  })
})

test('updateNamespaceMeta reports typed errors for invalid input and rolls back builds', () => {
  withTempRoot((root) => {
    assert.throws(
      () => updateNamespaceMeta({ prefix: 'acme', setsRoot: root, name: 'X' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'namespace-not-found',
    )
    createNamespaceScaffold({ prefix: 'acme', setsRoot: root })
    addIconToNamespace({
      prefix: 'acme',
      iconName: 'circle',
      svgPath: writeTempSvg(root, 'circle.svg', CIRCLE_SVG),
      setsRoot: root,
    })
    assert.throws(
      () => updateNamespaceMeta({ prefix: 'acme', setsRoot: root, name: '   ' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-meta',
    )
    assert.throws(
      () => updateNamespaceMeta({ prefix: 'acme', setsRoot: root }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-meta',
    )
    // Abort the build after writing the manifest and verify rollback.
    const manifestPath = join(root, 'acme', 'iconify.json')
    const original = readFileSync(manifestPath, 'utf8')
    writeFileSync(join(root, 'acme', 'icons', 'circle.svg'), '<svg><broken')
    assert.throws(
      () => updateNamespaceMeta({ prefix: 'acme', setsRoot: root, version: '2.0.0' }),
      (error: unknown) => error instanceof IconifyContributeError && error.code === 'build-failed',
    )
    assert.equal(readFileSync(manifestPath, 'utf8'), original)
  })
})

test('createNamespaceScaffold supports custom width/height and validates sizes', () => {
  withTempRoot((root) => {
    const scaffold = createNamespaceScaffold({
      prefix: 'wide',
      setsRoot: root,
      width: 32,
      height: 16,
    })
    assert.equal(scaffold.manifest.width, 32)
    assert.equal(scaffold.manifest.height, 16)
    const manifest = JSON.parse(readFileSync(scaffold.manifestPath, 'utf8')) as IconifyJSON
    assert.equal(manifest.width, 32)
    assert.equal(manifest.height, 16)
    for (const bad of [0, -1, Number.NaN]) {
      assert.throws(
        () => createNamespaceScaffold({ prefix: 'bad', setsRoot: root, width: bad }),
        (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-meta',
      )
      assert.throws(
        () => createNamespaceScaffold({ prefix: 'bad2', setsRoot: root, height: bad }),
        (error: unknown) => error instanceof IconifyContributeError && error.code === 'invalid-meta',
      )
    }
  })
})
