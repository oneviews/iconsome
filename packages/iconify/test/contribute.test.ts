import type { IconifyJSON } from '../src/index.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  addIconToNamespace,
  createNamespaceScaffold,
  IconifyContributeError,
  normalizeIconSvg,
  validateNamespaceDirectory,
} from '../src/index.ts'

const CIRCLE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
const WIDE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24"><path d="M2 2h44v20H2z" fill="currentColor"/></svg>'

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
