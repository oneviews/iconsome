import type { IconifyJSON, PreviewIndex, PreviewNamespace } from '../src/index.ts'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  buildNamespace,
  buildSetsRoot,
  IconifyBuildError,
  normalizeIconSvg,
  validateIconifyData,
  writeBuiltNamespaces,
} from '../src/index.ts'

interface TempNamespace {
  root: string
  directory: string
  prefix: string
  cleanup: () => void
}

function createTempNamespace(prefix: string = 'acme'): TempNamespace {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-build-'))
  const directory = join(root, prefix)
  mkdirSync(join(directory, 'icons'), { recursive: true })
  return {
    root,
    directory,
    prefix,
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  }
}

function svgSource(size: number, path = 'M0 0h24'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><path d="${path}" fill="none" stroke="currentColor"/></svg>`
}

test('buildNamespace merges sources with metadata, adds new icons and computes stats', () => {
  const ns = createTempNamespace()
  try {
    const data = {
      prefix: 'acme',
      info: {
        name: 'Acme',
        author: { name: 'iconsome' },
        tags: ['test'],
        palette: false,
      },
      width: 24,
      height: 24,
      icons: {
        line: {
          body: 'stale body',
          width: 12,
          height: 12,
          rotate: 90,
          hidden: true,
        },
      },
      aliases: {
        dash: { parent: 'line', hFlip: true },
        spark: { parent: 'star' },
      },
    }
    writeFileSync(join(ns.directory, 'iconify.json'), `${JSON.stringify(data, null, 2)}\n`)
    writeFileSync(join(ns.directory, 'icons', 'line.svg'), svgSource(24))
    writeFileSync(join(ns.directory, 'icons', 'star.svg'), svgSource(48, 'M12 0l24 48H0z'))

    const built = buildNamespace(ns.directory, { displayPath: 'sets/acme' })
    assert.equal(built.prefix, 'acme')
    assert.equal(built.displayPath, 'sets/acme')
    assert.equal(built.preview.prefix, 'acme')
    assert.equal(built.preview.name, 'Acme')
    assert.equal(built.preview.total, 4)
    assert.match(built.artifact.info?.version ?? '', /^0\.1\.0\+[0-9a-f]{8}$/)
    assert.equal(built.preview.version, built.artifact.info?.version)
    assert.equal(built.artifact.info?.total, 4)
    assert.deepEqual(Object.keys(built.artifact.icons), ['line', 'star'])
    assert.deepEqual(built.artifact.icons.line, {
      body: normalizeIconSvg(svgSource(24)).body,
      rotate: 90,
      hidden: true,
    })
    assert.deepEqual(built.artifact.icons.star, {
      body: normalizeIconSvg(svgSource(48, 'M12 0l24 48H0z')).body,
      width: 48,
      height: 48,
    })
    assert.deepEqual(built.artifact.aliases, {
      dash: { parent: 'line', hFlip: true },
      spark: { parent: 'star' },
    })
    assert.deepEqual(validateIconifyData(built.artifact, { expectedPrefix: 'acme' }), [])

    const preview: PreviewNamespace = built.preview
    assert.equal(preview.width, 24)
    assert.equal(preview.height, 24)
    assert.deepEqual(preview.icons.map(icon => [
      icon.name,
      icon.width,
      icon.height,
      icon.hidden,
    ]), [
      ['line', 24, 24, true],
      ['star', 48, 48, false],
    ])
    assert.equal(preview.icons[0]!.svg, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${preview.icons[0]!.body}</svg>`)
    assert.equal(preview.icons[1]!.svg, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${preview.icons[1]!.body}</svg>`)
    assert.deepEqual(preview.aliases, [
      { name: 'dash', parent: 'line' },
      { name: 'spark', parent: 'star' },
    ])

    assert.ok(built.iconifyJson.endsWith('\n'))
    assert.ok(built.previewJson.endsWith('\n'))
    assert.deepEqual(JSON.parse(built.iconifyJson) as unknown, built.artifact)
    assert.deepEqual(JSON.parse(built.previewJson) as unknown, built.preview)
    assert.deepEqual(Object.keys(built.artifact), [
      'prefix',
      'info',
      'width',
      'height',
      'icons',
      'aliases',
    ])
    assert.deepEqual(Object.keys(built.artifact.info ?? {}), [
      'name',
      'total',
      'version',
      'author',
      'tags',
      'palette',
    ])

    const again = buildNamespace(ns.directory, { displayPath: 'sets/acme' })
    assert.deepEqual(again, built)
    assert.equal(again.iconifyJson, built.iconifyJson)
    assert.equal(again.previewJson, built.previewJson)
  }
  finally {
    ns.cleanup()
  }
})

test('buildNamespace preserves explicit versions and only sets per-icon size overrides when needed', () => {
  const ns = createTempNamespace()
  try {
    writeFileSync(join(ns.directory, 'iconify.json'), JSON.stringify({
      prefix: 'acme',
      info: { name: 'Acme', version: '2.3.4' },
      width: 24,
      height: 24,
      icons: {},
    }))
    writeFileSync(join(ns.directory, 'icons', 'wide.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24"><path d="M0 0h48"/></svg>')
    const built = buildNamespace(ns.directory)
    assert.equal(built.artifact.info?.version, '2.3.4')
    assert.deepEqual(built.artifact.icons.wide, {
      body: normalizeIconSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24"><path d="M0 0h48"/></svg>').body,
      width: 48,
    })
    assert.equal('height' in built.artifact.icons.wide!, false)
  }
  finally {
    ns.cleanup()
  }
})

test('buildNamespace falls back to prefix when info is omitted and hashes change with content', () => {
  const ns = createTempNamespace()
  try {
    writeFileSync(join(ns.directory, 'iconify.json'), JSON.stringify({ prefix: 'acme', width: 24, height: 24 }))
    writeFileSync(join(ns.directory, 'icons', 'line.svg'), svgSource(24))
    const first = buildNamespace(ns.directory)
    assert.equal(first.artifact.info?.name, 'acme')
    assert.equal(first.artifact.info?.total, 1)
    assert.deepEqual(first.preview.aliases, [])
    assert.equal('aliases' in first.artifact, false)

    writeFileSync(join(ns.directory, 'icons', 'line.svg'), svgSource(24, 'M0 0h12'))
    const second = buildNamespace(ns.directory)
    assert.notEqual(second.artifact.info?.version, first.artifact.info?.version)
    assert.notEqual(second.artifact.icons.line?.body, first.artifact.icons.line?.body)
  }
  finally {
    ns.cleanup()
  }
})

test('buildNamespace reports clear errors for invalid inputs and sources', () => {
  assert.throws(() => buildNamespace('/nonexistent/iconsome-build/acme'), (error: unknown) => {
    assert.ok(error instanceof IconifyBuildError)
    assert.match(error.message, /不存在/)
    return true
  })

  const badPrefix = createTempNamespace('BadPrefix')
  try {
    assert.throws(() => buildNamespace(badPrefix.directory), /合法的 prefix/)
  }
  finally {
    badPrefix.cleanup()
  }

  const ns = createTempNamespace()
  try {
    writeFileSync(join(ns.directory, 'iconify.json'), '{ broken')
    assert.throws(() => buildNamespace(ns.directory), /无法解析 JSON/)
    writeFileSync(join(ns.directory, 'iconify.json'), '[]')
    assert.throws(() => buildNamespace(ns.directory), /根必须是 JSON 对象/)
  }
  finally {
    ns.cleanup()
  }

  const valid = createTempNamespace()
  try {
    const writeData = (data: unknown): void => {
      writeFileSync(join(valid.directory, 'iconify.json'), JSON.stringify(data))
    }
    writeData({
      prefix: 'acme',
      width: 24,
      height: 24,
      extra: true,
    })
    assert.throws(() => buildNamespace(valid.directory), /未知的顶层字段/)
    writeData({ prefix: 'other', width: 24, height: 24 })
    assert.throws(() => buildNamespace(valid.directory), /目录名/)
    writeData({ prefix: 'acme', width: 0, height: 24 })
    assert.throws(() => buildNamespace(valid.directory), /width 必须是大于 0/)

    writeData({
      prefix: 'acme',
      info: { version: 2 },
      width: 24,
      height: 24,
    })
    assert.throws(() => buildNamespace(valid.directory), /info\.version/)

    writeData({
      prefix: 'acme',
      width: 24,
      height: 24,
      icons: {
        line: { body: 'x', bogus: 1 },
      },
    })
    assert.throws(() => buildNamespace(valid.directory), /未知字段 "bogus"/)

    writeData({
      prefix: 'acme',
      width: 24,
      height: 24,
      icons: {
        line: { body: 'x' },
      },
    })
    assert.throws(() => buildNamespace(valid.directory), /缺少图标源文件 icons\/line\.svg/)

    writeData({
      prefix: 'acme',
      width: 24,
      height: 24,
      aliases: {
        bad: { parent: 'missing' },
      },
    })
    writeFileSync(join(valid.directory, 'icons', 'line.svg'), svgSource(24))
    assert.throws(() => buildNamespace(valid.directory), /parent "missing" 不存在/)

    rmSync(join(valid.directory, 'icons'), { recursive: true, force: true })
    mkdirSync(join(valid.directory, 'icons'))
    writeData({ prefix: 'acme', width: 24, height: 24 })
    assert.throws(() => buildNamespace(valid.directory), /至少需要包含 1 个图标/)

    writeFileSync(join(valid.directory, 'icons', 'line.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>')
    assert.throws(() => buildNamespace(valid.directory), /不包含可用的图形内容/)

    writeFileSync(join(valid.directory, 'icons', 'line.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>')
    assert.throws(() => buildNamespace(valid.directory), /缺少 viewBox/)

    writeFileSync(join(valid.directory, 'icons', 'Bad.svg'), svgSource(24))
    assert.throws(() => buildNamespace(valid.directory), /合法图标名/)
    rmSync(join(valid.directory, 'icons', 'Bad.svg'))
    writeFileSync(join(valid.directory, 'icons', 'line.svg'), svgSource(24))
    writeFileSync(join(valid.directory, 'icons', 'readme.txt'), 'no')
    assert.throws(() => buildNamespace(valid.directory), /只允许 \.svg/)
  }
  finally {
    valid.cleanup()
  }
})

test('buildSetsRoot builds namespaces in deterministic order and ignores hidden entries', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-build-sets-'))
  try {
    for (const prefix of ['beta', 'acme']) {
      const directory = join(root, prefix)
      mkdirSync(join(directory, 'icons'), { recursive: true })
      writeFileSync(join(directory, 'iconify.json'), JSON.stringify({ prefix, width: 24, height: 24 }))
      writeFileSync(join(directory, 'icons', 'line.svg'), svgSource(24))
    }
    mkdirSync(join(root, '.hidden'), { recursive: true })
    writeFileSync(join(root, 'README.md'), '# sets')
    const built = buildSetsRoot(root, { displayPath: 'sets' })
    assert.deepEqual(built.map(item => item.prefix), ['acme', 'beta'])
    assert.equal(built[0]!.displayPath, 'sets/acme')
    assert.throws(() => buildSetsRoot('/nonexistent/iconsome-build-sets'), /sets 目录不存在/)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('writeBuiltNamespaces writes deterministic artifacts, previews, index and optional sources', () => {
  const ns = createTempNamespace()
  try {
    const stale = {
      prefix: 'acme',
      width: 24,
      height: 24,
      icons: {
        line: { body: 'stale' },
      },
    }
    writeFileSync(join(ns.directory, 'iconify.json'), JSON.stringify(stale))
    writeFileSync(join(ns.directory, 'icons', 'line.svg'), svgSource(24))
    const built = buildNamespace(ns.directory, { displayPath: 'sets/acme' })

    const outA = join(ns.root, 'out-a')
    const outB = join(ns.root, 'out-b')
    const writtenA = writeBuiltNamespaces([built], { outDir: outA })
    const writtenB = writeBuiltNamespaces([built], { outDir: outB })
    assert.equal(writtenA.artifactPaths.length, 1)
    assert.equal(writtenA.previewPaths.length, 1)
    assert.equal(writtenA.sourcePaths.length, 0)
    assert.equal(existsSync(writtenA.collectionsPath), true)

    const indexA = readFileSync(writtenA.indexPath, 'utf8')
    const indexB = readFileSync(writtenB.indexPath, 'utf8')
    assert.equal(indexA, indexB)
    const index = JSON.parse(indexA) as PreviewIndex
    assert.deepEqual(index, {
      namespaces: [
        {
          id: 'acme',
          prefix: 'acme',
          name: 'acme',
          version: built.artifact.info?.version ?? null,
          total: 1,
          iconCount: 1,
          aliasCount: 0,
          width: 24,
          height: 24,
          category: null,
          tags: [],
          palette: null,
          author: [],
          license: [],
        },
      ],
    })
    const collectionsPath = join(outA, 'collections.json')
    assert.equal(readFileSync(collectionsPath, 'utf8'), readFileSync(join(outB, 'collections.json'), 'utf8'))
    assert.deepEqual(JSON.parse(readFileSync(collectionsPath, 'utf8')), {
      collections: index.namespaces,
    })
    for (const name of ['iconify.json', 'preview.json']) {
      assert.equal(
        readFileSync(join(outA, 'acme', name), 'utf8'),
        readFileSync(join(outB, 'acme', name), 'utf8'),
      )
    }
    assert.equal(readFileSync(join(outA, 'acme', 'iconify.json'), 'utf8'), built.iconifyJson)
    assert.equal(readFileSync(join(outA, 'acme', 'preview.json'), 'utf8'), built.previewJson)
    assert.deepEqual(JSON.parse(readFileSync(join(ns.directory, 'iconify.json'), 'utf8')) as IconifyJSON, stale)

    const writtenSync = writeBuiltNamespaces([built], { outDir: outA, writeSources: true })
    assert.equal(writtenSync.sourcePaths.length, 1)
    assert.equal(readFileSync(join(ns.directory, 'iconify.json'), 'utf8'), built.iconifyJson)
  }
  finally {
    ns.cleanup()
  }
})
