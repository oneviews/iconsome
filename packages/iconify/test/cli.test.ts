import type { IconifyJSON, PreviewIndex, PreviewNamespace } from '../src/index.ts'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { validateIconifyData, validateNamespaceDirectory } from '../src/index.ts'

const CLI_PATH = fileURLToPath(new URL('../src/cli.ts', import.meta.url))
const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url))

function runCli(args: string[], cwd: string = REPO_ROOT, initCwd: string = cwd) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, INIT_CWD: initCwd },
  })
}

function createFixtureSets(root: string): string {
  const ns = join(root, 'fixture')
  mkdirSync(join(ns, 'icons'), { recursive: true })
  const bodies = {
    'arrow-right': '<path d="M4 11 H13.5 V6.5 L21.5 12 L13.5 17.5 V13 H4 Z" fill="currentColor"/>',
    'check': '<path d="M9.5 17.5 L20 7 L21.2 8.2 L9.5 19.9 L2.8 13.2 L4 12 Z" fill="currentColor"/>',
  }
  for (const [name, body] of Object.entries(bodies))
    writeFileSync(join(ns, 'icons', `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>\n`)
  writeFileSync(join(ns, 'iconify.json'), JSON.stringify({
    prefix: 'fixture',
    info: {
      name: 'Fixture',
      author: { name: 'iconsome' },
      license: { title: 'MIT', spdx: 'MIT' },
      category: 'General',
      tags: ['test'],
      palette: false,
    },
    width: 24,
    height: 24,
    icons: {
      'arrow-right': { body: bodies['arrow-right'] },
      'check': { body: bodies.check },
    },
    aliases: {
      tick: { parent: 'check' },
    },
  }, null, 2))
  writeFileSync(join(ns, 'lexicon.json'), JSON.stringify({
    prefix: 'fixture',
    version: '0.1.0',
    glyphs: {
      check: {
        senses: [
          {
            id: 'action.confirm',
            labels: { zh: '确认', en: 'confirm' },
            roles: ['marker'],
            tags: ['test'],
          },
        ],
        roles: ['marker'],
        anchors: ['center'],
      },
    },
  }, null, 2))
  return ns
}

test('cli exits 0 for the repository sets and prints a summary', () => {
  const result = runCli([])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /\[OK\] sets\/carbon \(icons: 2789, aliases: 19\)/)
  assert.match(result.stdout, /\[OK\] sets\/one \(icons: 1263, aliases: 510\)/)
  assert.match(result.stdout, /校验通过：2 个命名空间，4052 个图标/)
})

test('cli accepts explicit namespace and sets directory paths', () => {
  const namespaceResult = runCli(['sets/carbon'])
  assert.equal(namespaceResult.status, 0, namespaceResult.stderr)
  assert.match(namespaceResult.stdout, /\[OK\] sets\/carbon/)

  const setsResult = runCli(['sets'])
  assert.equal(setsResult.status, 0, setsResult.stderr)
  assert.match(setsResult.stdout, /\[OK\] sets\/carbon/)
})

test('cli reports violations with paths, codes and exit code 1', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-'))
  try {
    const ns = join(root, 'BadPrefix')
    mkdirSync(join(ns, 'icons'), { recursive: true })
    writeFileSync(join(ns, 'iconify.json'), JSON.stringify({
      prefix: 'acme',
      width: 0,
      height: 24,
      icons: {
        BadIcon: { body: '' },
      },
      aliases: {
        broken: { parent: 'missing' },
      },
    }))
    const result = runCli([ns])
    assert.equal(result.status, 1)
    assert.match(result.stdout, /\[FAIL\]/)
    assert.match(result.stdout, /invalid-prefix/)
    assert.match(result.stdout, /prefix-mismatch/)
    assert.match(result.stdout, /invalid-size/)
    assert.match(result.stdout, /invalid-icon-name/)
    assert.match(result.stdout, /empty-body/)
    assert.match(result.stdout, /invalid-alias-parent/)
    assert.match(result.stdout, /校验失败/)
    assert.ok(result.stdout.includes('BadIcon'))
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli supports --json output for both valid and invalid runs', () => {
  const valid = runCli(['--json', 'sets/carbon'])
  assert.equal(valid.status, 0, valid.stderr)
  const validJson = JSON.parse(valid.stdout) as { valid: boolean, issues: unknown[], namespaces: Array<{ prefix: string }> }
  assert.equal(validJson.valid, true)
  assert.equal(validJson.issues.length, 0)
  assert.equal(validJson.namespaces[0]?.prefix, 'carbon')

  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-json-'))
  try {
    const ns = join(root, 'acme')
    mkdirSync(ns, { recursive: true })
    writeFileSync(join(ns, 'iconify.json'), '{"prefix":"acme","width":24,"height":24,"icons":{}}')
    const invalid = runCli(['--json', ns])
    assert.equal(invalid.status, 1)
    const invalidJson = JSON.parse(invalid.stdout) as { valid: boolean, issues: Array<{ code: string }> }
    assert.equal(invalidJson.valid, false)
    assert.ok(invalidJson.issues.some(issue => issue.code === 'empty-icons'))
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli handles missing paths, help and invalid options', () => {
  const missing = runCli(['/nonexistent/iconsome-cli-test'])
  assert.equal(missing.status, 1)
  assert.match(missing.stdout, /path-not-found/)

  const help = runCli(['--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /用法：iconify validate/)

  const badOption = runCli(['--unknown'])
  assert.equal(badOption.status, 2)
  assert.match(badOption.stderr, /未知选项/)
})

test('cli resolves relative paths against INIT_CWD when run from the package directory', () => {
  const packageDirectory = fileURLToPath(new URL('..', import.meta.url))
  const result = runCli(['sets/carbon'], packageDirectory, REPO_ROOT)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /\[OK\] sets\/carbon/)
})

test('cli build writes publishable artifacts and previews deterministically', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-build-'))
  try {
    const setsRoot = join(root, 'sets')
    const namespace = createFixtureSets(setsRoot)
    const outA = join(root, 'outA')
    const outB = join(root, 'outB')
    const resultA = runCli(['build', '--out', outA, namespace])
    assert.equal(resultA.status, 0, resultA.stderr)
    assert.match(resultA.stdout, /\[BUILT\] .*fixture -> /)
    assert.match(resultA.stdout, /icons: 2, aliases: 1, total: 3/)

    const artifactText = readFileSync(join(outA, 'fixture', 'iconify.json'), 'utf8')
    const previewText = readFileSync(join(outA, 'fixture', 'preview.json'), 'utf8')
    const indexText = readFileSync(join(outA, 'index.json'), 'utf8')
    const artifact = JSON.parse(artifactText) as IconifyJSON
    const preview = JSON.parse(previewText) as PreviewNamespace
    const index = JSON.parse(indexText) as PreviewIndex
    assert.deepEqual(validateIconifyData(artifact, { expectedPrefix: 'fixture' }), [])
    assert.equal(artifact.info?.total, 3)
    assert.match(artifact.info?.version ?? '', /^0\.1\.0\+[0-9a-f]{8}$/)
    assert.equal(preview.icons.length, 2)
    assert.equal(preview.aliases.length, 1)
    assert.equal(preview.icons[0]?.svg.startsWith('<svg '), true)
    assert.equal(index.namespaces[0]?.prefix, 'fixture')

    const resultB = runCli(['build', '--out', outB, namespace])
    assert.equal(resultB.status, 0, resultB.stderr)
    assert.equal(readFileSync(join(outB, 'fixture', 'iconify.json'), 'utf8'), artifactText)
    assert.equal(readFileSync(join(outB, 'fixture', 'preview.json'), 'utf8'), previewText)
    assert.equal(readFileSync(join(outB, 'index.json'), 'utf8'), indexText)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli build --write syncs the source manifest and reports build errors', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-build-write-'))
  try {
    const namespace = join(root, 'acme')
    mkdirSync(join(namespace, 'icons'), { recursive: true })
    writeFileSync(join(namespace, 'icons', 'line.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24" fill="none" stroke="currentColor"/></svg>')
    writeFileSync(join(namespace, 'iconify.json'), JSON.stringify({
      prefix: 'acme',
      width: 24,
      height: 24,
      icons: {
        line: { body: 'stale' },
      },
    }))
    assert.equal(validateNamespaceDirectory(namespace).valid, false)

    const outDir = join(root, 'out')
    const result = runCli([
      'build',
      '--write',
      '--out',
      outDir,
      namespace,
    ])
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /已同步 1 个源 iconify\.json/)
    assert.equal(validateNamespaceDirectory(namespace).valid, true)
    assert.equal(readFileSync(join(namespace, 'iconify.json'), 'utf8'), readFileSync(join(outDir, 'acme', 'iconify.json'), 'utf8'))

    const bad = join(root, 'bad')
    mkdirSync(join(bad, 'icons'), { recursive: true })
    writeFileSync(join(bad, 'iconify.json'), JSON.stringify({ prefix: 'bad', width: 24, height: 24 }))
    writeFileSync(join(bad, 'icons', 'broken.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>')
    const failed = runCli(['build', bad])
    assert.equal(failed.status, 1)
    assert.match(failed.stderr, /构建失败/)
    assert.match(failed.stderr, /broken\.svg/)
    assert.match(failed.stderr, /viewBox/)

    const missing = runCli(['build', '/nonexistent/iconsome-cli-build'])
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /路径不存在/)

    const badOption = runCli(['build', '--nope'])
    assert.equal(badOption.status, 2)
    assert.match(badOption.stderr, /未知选项/)

    const help = runCli(['build', '--help'])
    assert.equal(help.status, 0)
    assert.match(help.stdout, /用法：iconify build/)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli init creates a namespace scaffold and rejects duplicates', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-init-'))
  try {
    const setsRoot = join(root, 'sets')
    const result = runCli([
      'init',
      'acme',
      '--sets',
      setsRoot,
      '--name',
      'Acme Icons',
      '--author',
      'Alice',
      '--license',
      'MIT',
      '--category',
      'General',
      '--tag',
      'demo',
      '--tag',
      'test',
      '--palette',
    ])
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /\[INIT\] acme -> /)
    assert.match(result.stdout, /下一步：iconify add acme/)

    const manifest = JSON.parse(readFileSync(join(setsRoot, 'acme', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.prefix, 'acme')
    assert.equal(manifest.info?.name, 'Acme Icons')
    const author = Array.isArray(manifest.info?.author)
      ? manifest.info.author[0]
      : manifest.info?.author
    const license = Array.isArray(manifest.info?.license)
      ? manifest.info.license[0]
      : manifest.info?.license
    assert.equal(author?.name, 'Alice')
    assert.equal(license?.spdx, 'MIT')
    assert.equal(manifest.info?.category, 'General')
    assert.deepEqual(manifest.info?.tags, ['demo', 'test'])
    assert.equal(manifest.info?.palette, true)
    assert.deepEqual(manifest.icons, {})
    assert.ok(existsSync(join(setsRoot, 'acme', 'icons')))

    const duplicate = runCli(['init', 'acme', '--sets', setsRoot])
    assert.equal(duplicate.status, 1)
    assert.match(duplicate.stderr, /namespace-exists/)

    const help = runCli(['init', '--help'])
    assert.equal(help.status, 0)
    assert.match(help.stdout, /用法：iconify init/)

    const missing = runCli(['init'])
    assert.equal(missing.status, 2)
    const bad = runCli(['init', 'acme', '--unknown'])
    assert.equal(bad.status, 2)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli add normalizes a source SVG, syncs the manifest and supports --force', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-add-'))
  try {
    const setsRoot = join(root, 'sets')
    const init = runCli(['init', 'acme', '--sets', setsRoot])
    assert.equal(init.status, 0, init.stderr)

    const sourceSvg = join(root, 'circle.svg')
    writeFileSync(sourceSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor"/></svg>')
    const added = runCli([
      'add',
      'acme',
      'circle',
      sourceSvg,
      '--sets',
      setsRoot,
    ])
    assert.equal(added.status, 0, added.stderr)
    assert.match(added.stdout, /\[ADDED\] acme:circle -> /)
    assert.match(added.stdout, /icons: 1, total: 1/)

    const manifestPath = join(setsRoot, 'acme', 'iconify.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as IconifyJSON
    assert.ok(manifest.icons.circle?.body.startsWith('<path '))
    assert.ok(manifest.icons.circle?.body.includes('fill="none"'))
    assert.ok(manifest.icons.circle?.body.includes('stroke="currentColor"'))
    assert.equal(manifest.info?.total, 1)
    assert.match(manifest.info?.version ?? '', /^0\.1\.0\+[0-9a-f]{8}$/)
    const sourceText = readFileSync(join(setsRoot, 'acme', 'icons', 'circle.svg'), 'utf8')
    assert.match(sourceText, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24">/)

    const validated = runCli([
      join(setsRoot, 'acme'),
    ])
    assert.equal(validated.status, 0, validated.stdout)
    assert.match(validated.stdout, /\[OK\]/)
    assert.match(validated.stdout, /icons: 1/)

    const duplicate = runCli([
      'add',
      'acme',
      'circle',
      sourceSvg,
      '--sets',
      setsRoot,
    ])
    assert.equal(duplicate.status, 1)
    assert.match(duplicate.stderr, /icon-exists/)

    const replacementSvg = join(root, 'circle-new.svg')
    writeFileSync(replacementSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="4" cy="4" r="2" fill="currentColor"/></svg>')
    const updated = runCli([
      'add',
      'acme',
      'circle',
      replacementSvg,
      '--sets',
      setsRoot,
      '--force',
    ])
    assert.equal(updated.status, 0, updated.stderr)
    assert.match(updated.stdout, /\[UPDATED\] acme:circle -> /)
    const updatedManifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as IconifyJSON
    assert.ok(updatedManifest.icons.circle?.body.startsWith('<path '))
    assert.ok(updatedManifest.icons.circle?.body.includes('fill="currentColor"'))

    const help = runCli(['add', '--help'])
    assert.equal(help.status, 0)
    assert.match(help.stdout, /用法：iconify add/)
    const missingArgs = runCli(['add', 'acme', 'circle'])
    assert.equal(missingArgs.status, 2)
    const missingSource = runCli([
      'add',
      'acme',
      'ghost',
      join(root, 'missing.svg'),
      '--sets',
      setsRoot,
    ])
    assert.equal(missingSource.status, 1)
    assert.match(missingSource.stderr, /source-not-found/)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli alias adds and updates aliases with options and validates results', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-alias-'))
  try {
    const setsRoot = join(root, 'sets')
    assert.equal(runCli(['init', 'acme', '--sets', setsRoot]).status, 0)
    const circleSvg = join(root, 'circle.svg')
    const squareSvg = join(root, 'square.svg')
    writeFileSync(circleSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor"/></svg>')
    writeFileSync(squareSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" fill="none" stroke="currentColor"/></svg>')
    assert.equal(runCli([
      'add',
      'acme',
      'circle',
      circleSvg,
      '--sets',
      setsRoot,
    ]).status, 0)
    assert.equal(runCli([
      'add',
      'acme',
      'square',
      squareSvg,
      '--sets',
      setsRoot,
    ]).status, 0)

    const added = runCli([
      'alias',
      'acme',
      'tick',
      'circle',
      '--sets',
      setsRoot,
      '--rotate',
      '1',
      '--h-flip',
      '--v-flip',
      '--hidden',
      '--width',
      '20',
      '--height',
      '20',
    ])
    assert.equal(added.status, 0, added.stderr)
    assert.match(added.stdout, /\[ALIAS\] acme:tick -> circle \(added, aliases: 1, total: 3/)

    const manifestPath = join(setsRoot, 'acme', 'iconify.json')
    let manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as IconifyJSON
    assert.deepEqual(manifest.aliases?.tick, {
      parent: 'circle',
      rotate: 1,
      hFlip: true,
      vFlip: true,
      hidden: true,
      width: 20,
      height: 20,
    })
    assert.equal(runCli([
      join(setsRoot, 'acme'),
    ]).status, 0)

    const updated = runCli([
      'alias',
      'acme',
      'tick',
      'square',
      '--sets',
      setsRoot,
    ])
    assert.equal(updated.status, 0, updated.stderr)
    assert.match(updated.stdout, /\[ALIAS\] acme:tick -> square \(updated, aliases: 1, total: 3/)
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as IconifyJSON
    assert.deepEqual(manifest.aliases?.tick, { parent: 'square' })

    const conflict = runCli([
      'alias',
      'acme',
      'circle',
      'square',
      '--sets',
      setsRoot,
    ])
    assert.equal(conflict.status, 1)
    assert.match(conflict.stderr, /icon-conflict/)
    const missingParent = runCli([
      'alias',
      'acme',
      'ghost',
      'missing',
      '--sets',
      setsRoot,
    ])
    assert.equal(missingParent.status, 1)
    assert.match(missingParent.stderr, /parent-not-found/)
    assert.equal(runCli(['alias', '--help']).status, 0)
    assert.equal(runCli(['alias', 'acme', 'a']).status, 2)
    assert.equal(runCli([
      'alias',
      'acme',
      'a',
      'circle',
      '--rotate',
      '9',
      '--sets',
      setsRoot,
    ]).status, 2)
    assert.equal(runCli([
      'alias',
      'acme',
      'a',
      'circle',
      '--width',
      '0',
      '--sets',
      setsRoot,
    ]).status, 2)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli list renders namespace summaries, entries and JSON', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-list-'))
  try {
    const setsRoot = join(root, 'sets')
    assert.equal(runCli([
      'init',
      'acme',
      '--name',
      'Acme',
      '--sets',
      setsRoot,
    ]).status, 0)
    const circleSvg = join(root, 'circle.svg')
    writeFileSync(circleSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor"/></svg>')
    assert.equal(runCli([
      'add',
      'acme',
      'circle',
      circleSvg,
      '--sets',
      setsRoot,
    ]).status, 0)
    assert.equal(runCli([
      'alias',
      'acme',
      'tick',
      'circle',
      '--sets',
      setsRoot,
    ]).status, 0)

    const summary = runCli(['list', '--sets', setsRoot])
    assert.equal(summary.status, 0, summary.stderr)
    assert.match(summary.stdout, /\[LIST\] acme — Acme \(icons: 1, aliases: 1, version: 0\.1\.0\+[0-9a-f]{8}\)/)
    assert.doesNotMatch(summary.stdout, / {2}circle/)

    const detail = runCli(['list', 'acme', '--sets', setsRoot])
    assert.equal(detail.status, 0, detail.stderr)
    assert.match(detail.stdout, / {2}circle\n {2}tick -> circle \(alias\)/)

    const json = runCli([
      'list',
      'acme',
      '--sets',
      setsRoot,
      '--json',
    ])
    assert.equal(json.status, 0, json.stderr)
    const parsed = JSON.parse(json.stdout) as { namespaces: Array<{ prefix: string, icons: string[], aliases: Array<{ name: string, parent: string }> }> }
    assert.equal(parsed.namespaces.length, 1)
    assert.equal(parsed.namespaces[0]?.prefix, 'acme')
    assert.deepEqual(parsed.namespaces[0]?.icons, ['circle'])
    assert.deepEqual(parsed.namespaces[0]?.aliases, [
      { name: 'tick', parent: 'circle' },
    ])

    const missing = runCli(['list', 'ghost', '--sets', setsRoot])
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /namespace-not-found/)
    assert.equal(runCli(['list', '--help']).status, 0)
    assert.equal(runCli(['list', 'a', 'b', '--sets', setsRoot]).status, 2)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli remove handles aliases, icon dependencies and last icon protection', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-remove-'))
  try {
    const setsRoot = join(root, 'sets')
    assert.equal(runCli(['init', 'acme', '--sets', setsRoot]).status, 0)
    const circleSvg = join(root, 'circle.svg')
    const squareSvg = join(root, 'square.svg')
    writeFileSync(circleSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor"/></svg>')
    writeFileSync(squareSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" fill="none" stroke="currentColor"/></svg>')
    assert.equal(runCli([
      'add',
      'acme',
      'circle',
      circleSvg,
      '--sets',
      setsRoot,
    ]).status, 0)
    assert.equal(runCli([
      'add',
      'acme',
      'square',
      squareSvg,
      '--sets',
      setsRoot,
    ]).status, 0)
    assert.equal(runCli([
      'alias',
      'acme',
      'tick',
      'circle',
      '--sets',
      setsRoot,
    ]).status, 0)

    const removeAlias = runCli([
      'remove',
      'acme',
      'tick',
      '--sets',
      setsRoot,
    ])
    assert.equal(removeAlias.status, 0, removeAlias.stderr)
    assert.match(removeAlias.stdout, /\[REMOVED\] acme:tick \(alias\)/)
    assert.equal(runCli([
      'alias',
      'acme',
      'tick',
      'circle',
      '--sets',
      setsRoot,
    ]).status, 0)

    const dependency = runCli([
      'remove',
      'acme',
      'circle',
      '--sets',
      setsRoot,
    ])
    assert.equal(dependency.status, 1)
    assert.match(dependency.stderr, /alias-dependency/)
    assert.match(dependency.stderr, /tick/)

    const forced = runCli([
      'remove',
      'acme',
      'circle',
      '--sets',
      setsRoot,
      '--force',
    ])
    assert.equal(forced.status, 0, forced.stderr)
    assert.match(forced.stdout, /\[REMOVED\] acme:circle \(icon; removed aliases: tick\)/)
    assert.equal(existsSync(join(setsRoot, 'acme', 'icons', 'circle.svg')), false)
    const manifest = JSON.parse(readFileSync(join(setsRoot, 'acme', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.deepEqual(Object.keys(manifest.icons), ['square'])
    assert.equal(manifest.aliases, undefined)
    assert.equal(runCli([
      join(setsRoot, 'acme'),
    ]).status, 0)

    const lastIcon = runCli([
      'remove',
      'acme',
      'square',
      '--sets',
      setsRoot,
    ])
    assert.equal(lastIcon.status, 1)
    assert.match(lastIcon.stderr, /last-icon/)
    const missingEntry = runCli([
      'remove',
      'acme',
      'ghost',
      '--sets',
      setsRoot,
    ])
    assert.equal(missingEntry.status, 1)
    assert.match(missingEntry.stderr, /entry-not-found/)
    assert.equal(runCli(['remove', '--help']).status, 0)
    assert.equal(runCli(['remove', 'acme']).status, 2)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli meta updates namespace info, clears tags and validates options', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-meta-'))
  try {
    const setsRoot = join(root, 'sets')
    assert.equal(runCli([
      'init',
      'acme',
      '--sets',
      setsRoot,
      '--name',
      'Acme',
      '--tag',
      'initial',
    ]).status, 0)
    const circleSvg = join(root, 'circle.svg')
    writeFileSync(circleSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor"/></svg>')
    assert.equal(runCli([
      'add',
      'acme',
      'circle',
      circleSvg,
      '--sets',
      setsRoot,
    ]).status, 0)

    const updated = runCli([
      'meta',
      'acme',
      '--sets',
      setsRoot,
      '--name',
      'Acme Pro',
      '--author',
      'Bob',
      '--license',
      'CC0',
      '--version',
      '3.0.0',
      '--category',
      'Interface',
      '--tag',
      'one',
      '--tag',
      'two',
      '--palette-only',
    ])
    assert.equal(updated.status, 0, updated.stderr)
    assert.match(updated.stdout, /\[META\] acme -> .*version: 3\.0\.0/)
    const manifest = JSON.parse(readFileSync(join(setsRoot, 'acme', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.info?.name, 'Acme Pro')
    const author = Array.isArray(manifest.info?.author)
      ? manifest.info.author[0]
      : manifest.info?.author
    const license = Array.isArray(manifest.info?.license)
      ? manifest.info.license[0]
      : manifest.info?.license
    assert.equal(author?.name, 'Bob')
    assert.equal(license?.spdx, 'CC0')
    assert.equal(manifest.info?.version, '3.0.0')
    assert.equal(manifest.info?.category, 'Interface')
    assert.deepEqual(manifest.info?.tags, ['one', 'two'])
    assert.equal(manifest.info?.palette, 'only')
    assert.ok(manifest.icons.circle)

    const cleared = runCli([
      'meta',
      'acme',
      '--sets',
      setsRoot,
      '--clear-tags',
      '--no-palette',
    ])
    assert.equal(cleared.status, 0, cleared.stderr)
    const clearedManifest = JSON.parse(readFileSync(join(setsRoot, 'acme', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(clearedManifest.info?.tags, undefined)
    assert.equal(clearedManifest.info?.palette, false)

    assert.equal(runCli(['meta', 'acme', '--sets', setsRoot]).status, 2)
    assert.equal(runCli([
      'meta',
      'acme',
      '--sets',
      setsRoot,
      '--clear-tags',
      '--tag',
      'x',
    ]).status, 2)
    assert.equal(runCli(['meta']).status, 2)
    assert.equal(runCli(['meta', '--help']).status, 0)
    assert.equal(runCli(['meta', 'acme', '--unknown']).status, 2)
    const missing = runCli([
      'meta',
      'ghost',
      '--sets',
      setsRoot,
      '--name',
      'X',
    ])
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /namespace-not-found/)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli init supports width/height options and rejects invalid values', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-init-size-'))
  try {
    const setsRoot = join(root, 'sets')
    const result = runCli([
      'init',
      'brand',
      '--sets',
      setsRoot,
      '--width',
      '32',
      '--height',
      '32',
      '--palette',
    ])
    assert.equal(result.status, 0, result.stderr)
    const manifest = JSON.parse(readFileSync(join(setsRoot, 'brand', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.width, 32)
    assert.equal(manifest.height, 32)
    assert.equal(manifest.info?.palette, true)
    assert.equal(runCli([
      'init',
      'other',
      '--sets',
      setsRoot,
      '--width',
      '0',
    ]).status, 2)
    assert.equal(runCli([
      'init',
      'other',
      '--sets',
      setsRoot,
      '--height',
      '-1',
    ]).status, 2)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli show reports namespace and entry details with JSON output', () => {
  const namespace = runCli(['show', 'carbon', '--json'])
  assert.equal(namespace.status, 0, namespace.stderr)
  const parsedNamespace = JSON.parse(namespace.stdout) as {
    kind: string
    prefix: string
    entries: Array<{ name: string, kind: string }>
    dependencies: { derivedReferences: string[] }
    validation: { valid: boolean }
  }
  assert.equal(parsedNamespace.kind, 'namespace')
  assert.equal(parsedNamespace.prefix, 'carbon')
  assert.equal(parsedNamespace.entries.length, 2808)
  assert.equal(parsedNamespace.entries.some(entry => entry.name === 'app-switcher' && entry.kind === 'alias'), true)
  assert.deepEqual(parsedNamespace.dependencies.derivedReferences, [])
  assert.equal(parsedNamespace.validation.valid, true)

  const entry = runCli([
    'show',
    'carbon',
    'checkmark',
    '--json',
  ])
  assert.equal(entry.status, 0, entry.stderr)
  const parsedEntry = JSON.parse(entry.stdout) as { kind: string, entryKind: string, reference: string, aliases: string[] }
  assert.equal(parsedEntry.kind, 'entry')
  assert.equal(parsedEntry.entryKind, 'icon')
  assert.equal(parsedEntry.reference, 'carbon:checkmark')
  assert.deepEqual(parsedEntry.aliases, [])

  const text = runCli(['show', 'carbon'])
  assert.equal(text.status, 0, text.stderr)
  assert.match(text.stdout, /\[SHOW\] carbon — Carbon/)
  const missing = runCli(['show', 'ghost'])
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /查看命名空间失败/)
  assert.equal(runCli(['show', '--help']).status, 0)
  assert.equal(runCli(['show']).status, 2)
  assert.equal(runCli(['show', 'carbon', 'checkmark', 'extra']).status, 2)
})

test('cli search supports query syntax, filters, limits and JSON output', () => {
  const result = runCli([
    'search',
    'carbon',
    '--kind',
    'icons',
    '--limit',
    '5',
    '--json',
  ])
  assert.equal(result.status, 0, result.stderr)
  const parsed = JSON.parse(result.stdout) as {
    query: string
    total: number
    entries: Array<{ reference: string, kind: string }>
  }
  assert.equal(parsed.query, 'carbon')
  assert.equal(parsed.entries.length, 5)
  assert.equal(parsed.entries.every(entry => entry.kind === 'icon' && entry.reference.startsWith('carbon:')), true)

  const alias = runCli(['search', 'carbon app-switcher', '--json'])
  assert.equal(alias.status, 0, alias.stderr)
  const parsedAlias = JSON.parse(alias.stdout) as { entries: Array<{ reference: string, kind: string, parent?: string }> }
  assert.deepEqual(parsedAlias.entries.map(entry => entry.reference), ['carbon:app-switcher'])
  assert.equal(parsedAlias.entries[0]?.parent, 'switcher')

  const filtered = runCli([
    'search',
    '--category',
    'general',
    '--kind',
    'aliases',
    '--json',
  ])
  assert.equal(filtered.status, 0, filtered.stderr)
  const parsedFiltered = JSON.parse(filtered.stdout) as { entries: Array<{ reference: string }> }
  assert.ok(parsedFiltered.entries.length > 0)
  assert.equal(parsedFiltered.entries.every(entry => entry.reference.startsWith('carbon:') || entry.reference.startsWith('one:')), true)

  const palette = runCli(['search', '--palette', '--json'])
  assert.equal(palette.status, 0, palette.stderr)
  const parsedPalette = JSON.parse(palette.stdout) as { entries: Array<{ reference: string }> }
  assert.deepEqual(parsedPalette.entries, [])

  const limited = runCli([
    'search',
    'carbon',
    '--limit',
    '1',
    '--json',
  ])
  assert.equal(limited.status, 0, limited.stderr)
  const parsedLimited = JSON.parse(limited.stdout) as { total: number, entries: unknown[] }
  assert.equal(parsedLimited.entries.length, 1)
  assert.ok(parsedLimited.total > 1)

  const text = runCli(['search', 'carbon:checkmark'])
  assert.equal(text.status, 0, text.stderr)
  assert.match(text.stdout, /carbon:checkmark/)

  const empty = runCli(['search', 'no-such-icon-xyz'])
  assert.equal(empty.status, 0, empty.stderr)
  assert.match(empty.stdout, /没有匹配的图标/)
})
test('cli export writes stdout JSON, files and bundle directories', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-export-'))
  try {
    const setsRoot = join(root, 'sets')
    const namespace = createFixtureSets(setsRoot)
    const stdout = runCli([
      'export',
      'fixture',
      '--sets',
      setsRoot,
    ])
    assert.equal(stdout.status, 0, stdout.stderr)
    const artifact = JSON.parse(stdout.stdout) as IconifyJSON
    assert.equal(artifact.prefix, 'fixture')
    assert.deepEqual(validateIconifyData(artifact, { expectedPrefix: 'fixture' }), [])

    const outFile = join(root, 'out', 'fixture.iconify.json')
    const fileResult = runCli([
      'export',
      'fixture',
      '--sets',
      setsRoot,
      '--out',
      outFile,
      '--json',
    ])
    assert.equal(fileResult.status, 0, fileResult.stderr)
    const summary = JSON.parse(fileResult.stdout) as { mode: string, out: string, iconCount: number, aliasCount: number }
    assert.equal(summary.mode, 'json')
    assert.equal(summary.out, outFile)
    assert.equal(summary.iconCount, 2)
    assert.equal(summary.aliasCount, 1)
    assert.deepEqual(JSON.parse(readFileSync(outFile, 'utf8')), artifact)

    const bundleDir = join(root, 'bundle')
    const bundle = runCli([
      'export',
      'fixture',
      '--sets',
      setsRoot,
      '--bundle',
      '--out',
      bundleDir,
      '--with-lexicon',
      '--json',
    ])
    assert.equal(bundle.status, 0, bundle.stderr)
    const bundleSummary = JSON.parse(bundle.stdout) as { mode: string, files: string[] }
    assert.equal(bundleSummary.mode, 'bundle')
    const bundledArtifact = JSON.parse(readFileSync(join(bundleDir, 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(bundledArtifact.prefix, 'fixture')
    assert.equal(existsSync(join(bundleDir, 'icons', 'check.svg')), true)
    assert.equal(existsSync(join(bundleDir, 'lexicon.json')), true)
    assert.ok(bundleSummary.files.length >= 3)
    assert.equal(validateNamespaceDirectory(namespace).valid, true)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }

  const missing = runCli(['export', 'ghost'])
  assert.equal(missing.status, 1)
  assert.equal(runCli(['export']).status, 2)
  assert.equal(runCli(['export', '--help']).status, 0)
})

test('cli list supports metadata filters, kind filtering and sorting', () => {
  const queried = runCli(['list', '--query', 'carbon', '--json'])
  assert.equal(queried.status, 0, queried.stderr)
  const parsedQuery = JSON.parse(queried.stdout) as { namespaces: Array<{ prefix: string }> }
  assert.deepEqual(parsedQuery.namespaces.map(namespace => namespace.prefix), ['carbon'])

  const category = runCli([
    'list',
    '--category',
    'general',
    '--json',
  ])
  assert.equal(category.status, 0, category.stderr)
  assert.deepEqual((JSON.parse(category.stdout) as { namespaces: Array<{ prefix: string }> }).namespaces.map(ns => ns.prefix), ['carbon', 'one'])

  const palette = runCli(['list', '--palette', '--json'])
  assert.equal(palette.status, 0, palette.stderr)
  assert.deepEqual((JSON.parse(palette.stdout) as { namespaces: Array<{ prefix: string }> }).namespaces, [])

  const sorted = runCli(['list', '--sort', 'icons', '--json'])
  assert.equal(sorted.status, 0, sorted.stderr)
  const sortedNamespaces = (JSON.parse(sorted.stdout) as { namespaces: Array<{ prefix: string, iconCount: number }> }).namespaces
  assert.deepEqual(sortedNamespaces.map(ns => ns.prefix), ['carbon', 'one'])
  assert.equal(sortedNamespaces[0]?.iconCount, 2789)

  const iconsOnly = runCli([
    'list',
    'carbon',
    '--kind',
    'icons',
    '--json',
  ])
  assert.equal(iconsOnly.status, 0, iconsOnly.stderr)
  const parsedIcons = JSON.parse(iconsOnly.stdout) as { namespaces: Array<{ icons: string[], aliases: unknown[] }> }
  assert.equal(parsedIcons.namespaces[0]?.icons.length, 2789)
  assert.deepEqual(parsedIcons.namespaces[0]?.aliases, [])

  const aliasesOnly = runCli([
    'list',
    'carbon',
    '--kind',
    'aliases',
    '--json',
  ])
  assert.equal(aliasesOnly.status, 0, aliasesOnly.stderr)
  const parsedAliases = JSON.parse(aliasesOnly.stdout) as { namespaces: Array<{ icons: string[], aliases: unknown[] }> }
  assert.deepEqual(parsedAliases.namespaces[0]?.icons, [])
  assert.equal(parsedAliases.namespaces[0]?.aliases.length, 19)

  assert.equal(runCli(['list', '--kind', 'bad']).status, 2)
  assert.equal(runCli(['list', '--sort', 'bad']).status, 2)
})

test('cli import supports JSON sources with create/merge/dry-run and JSON output', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-import-'))
  try {
    const setsRoot = join(root, 'sets')
    createFixtureSets(setsRoot)
    const fixtureJson = join(setsRoot, 'fixture', 'iconify.json')
    const secondJson = join(root, 'second.json')
    writeFileSync(secondJson, JSON.stringify({
      prefix: 'second',
      width: 24,
      height: 24,
      icons: {
        dot: { body: '<path d="M6 6 H18 V18 H6 Z" fill="currentColor"/>' },
      },
      aliases: {
        point: { parent: 'dot' },
      },
    }))

    const dry = runCli([
      'import',
      'copy',
      fixtureJson,
      '--sets',
      setsRoot,
      '--dry-run',
      '--json',
    ])
    assert.equal(dry.status, 0, dry.stderr)
    const dryResult = JSON.parse(dry.stdout) as { dryRun: boolean, mode: string, addedIcons: string[], addedAliases: string[] }
    assert.equal(dryResult.dryRun, true)
    assert.equal(dryResult.mode, 'create')
    assert.deepEqual(dryResult.addedIcons, ['arrow-right', 'check'])
    assert.deepEqual(dryResult.addedAliases, ['tick'])
    assert.equal(existsSync(join(setsRoot, 'copy')), false)

    const created = runCli([
      'import',
      'copy',
      fixtureJson,
      '--sets',
      setsRoot,
      '--json',
    ])
    assert.equal(created.status, 0, created.stderr)
    const createdResult = JSON.parse(created.stdout) as { prefix: string, iconCount: number, aliasCount: number }
    assert.equal(createdResult.prefix, 'copy')
    assert.equal(createdResult.iconCount, 2)
    assert.equal(createdResult.aliasCount, 1)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'copy')).valid, true)

    const duplicate = runCli([
      'import',
      'copy',
      fixtureJson,
      '--sets',
      setsRoot,
      '--mode',
      'create',
    ])
    assert.equal(duplicate.status, 1)
    assert.match(duplicate.stderr, /namespace-exists/)

    const merged = runCli([
      'import',
      'copy',
      secondJson,
      '--sets',
      setsRoot,
      '--mode',
      'merge',
      '--json',
    ])
    assert.equal(merged.status, 0, merged.stderr)
    const mergedResult = JSON.parse(merged.stdout) as { addedIcons: string[], addedAliases: string[], conflicts: unknown[] }
    assert.deepEqual(mergedResult.addedIcons, ['dot'])
    assert.deepEqual(mergedResult.addedAliases, ['point'])
    assert.deepEqual(mergedResult.conflicts, [])
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'copy')).valid, true)

    const text = runCli([
      'import',
      'copy2',
      fixtureJson,
      '--sets',
      setsRoot,
    ])
    assert.equal(text.status, 0, text.stderr)
    assert.match(text.stdout, /\[IMPORTED\] copy2/)

    const missing = runCli([
      'import',
      'copy3',
      join(root, 'missing.json'),
      '--sets',
      setsRoot,
    ])
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /source-not-found/)
    assert.equal(runCli([
      'import',
      '--mode',
      'bad',
      'copy',
      fixtureJson,
    ]).status, 2)
    assert.equal(runCli(['import', '--help']).status, 0)
    assert.equal(runCli(['import', 'copy']).status, 2)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli clone copies a namespace with name override and force replace', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-clone-'))
  try {
    const setsRoot = join(root, 'sets')
    createFixtureSets(setsRoot)
    const fixtureJson = join(setsRoot, 'fixture', 'iconify.json')
    assert.equal(runCli([
      'import',
      'copy',
      fixtureJson,
      '--sets',
      setsRoot,
    ]).status, 0)

    const dry = runCli([
      'clone',
      'copy',
      'cloned',
      '--sets',
      setsRoot,
      '--name',
      'Cloned',
      '--dry-run',
      '--json',
    ])
    assert.equal(dry.status, 0, dry.stderr)
    assert.equal((JSON.parse(dry.stdout) as { dryRun: boolean }).dryRun, true)
    assert.equal(existsSync(join(setsRoot, 'cloned')), false)

    const cloned = runCli([
      'clone',
      'copy',
      'cloned',
      '--sets',
      setsRoot,
      '--name',
      'Cloned',
    ])
    assert.equal(cloned.status, 0, cloned.stderr)
    assert.match(cloned.stdout, /\[CLONED\] copy -> cloned/)
    const manifest = JSON.parse(readFileSync(join(setsRoot, 'cloned', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.prefix, 'cloned')
    assert.equal(manifest.info?.name, 'Cloned')
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'cloned')).valid, true)

    const conflict = runCli([
      'clone',
      'copy',
      'cloned',
      '--sets',
      setsRoot,
    ])
    assert.equal(conflict.status, 1)
    assert.match(conflict.stderr, /namespace-exists/)

    const forced = runCli([
      'clone',
      'copy',
      'cloned',
      '--sets',
      setsRoot,
      '--force',
      '--json',
    ])
    assert.equal(forced.status, 0, forced.stderr)
    assert.equal((JSON.parse(forced.stdout) as { targetPrefix: string }).targetPrefix, 'cloned')
    assert.equal(runCli([
      'clone',
      'copy',
      'copy',
      '--sets',
      setsRoot,
    ]).status, 1)
    assert.equal(runCli(['clone', 'copy', '--help']).status, 0)
    assert.equal(runCli(['clone', 'copy']).status, 2)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli add supports batch --from-dir and name=file pairs', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-add-batch-'))
  try {
    const setsRoot = join(root, 'sets')
    assert.equal(runCli(['init', 'acme', '--sets', setsRoot]).status, 0)
    const svgDir = join(root, 'svgs')
    mkdirSync(svgDir)
    writeFileSync(join(svgDir, 'check.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2H22V22H2Z M7 7V17H17V7Z" fill="currentColor"/></svg>')
    writeFileSync(join(svgDir, 'dot.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="currentColor"/></svg>')
    writeFileSync(join(svgDir, 'readme.txt'), 'ignored')

    const added = runCli([
      'add',
      'acme',
      '--from-dir',
      svgDir,
      '--sets',
      setsRoot,
      '--json',
    ])
    assert.equal(added.status, 0, added.stderr)
    const addedJson = JSON.parse(added.stdout) as { added: string[], updated: string[], iconCount: number }
    assert.deepEqual(addedJson.added, ['check', 'dot'])
    assert.deepEqual(addedJson.updated, [])
    assert.equal(addedJson.iconCount, 2)

    const pair = runCli([
      'add',
      'acme',
      `check=${join(svgDir, 'dot.svg')}`,
      `point=${join(svgDir, 'dot.svg')}`,
      '--sets',
      setsRoot,
      '--force',
      '--json',
    ])
    assert.equal(pair.status, 0, pair.stderr)
    const pairJson = JSON.parse(pair.stdout) as { added: string[], updated: string[] }
    assert.deepEqual(pairJson.updated, ['check'])
    assert.deepEqual(pairJson.added, ['point'])

    const dryDir = join(root, 'dry-svgs')
    mkdirSync(dryDir)
    writeFileSync(join(dryDir, 'star.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2L15 9L22 9L16 13L18 21L12 16L6 21L8 13L2 9L9 9Z" fill="currentColor"/></svg>')
    const dry = runCli([
      'add',
      'acme',
      '--from-dir',
      dryDir,
      '--sets',
      setsRoot,
      '--dry-run',
      '--json',
    ])
    assert.equal(dry.status, 0, dry.stderr)
    assert.equal((JSON.parse(dry.stdout) as { dryRun: boolean }).dryRun, true)
    assert.equal(existsSync(join(setsRoot, 'acme', 'icons', 'star.svg')), false)

    const invalidDir = join(root, 'invalid-svgs')
    mkdirSync(invalidDir)
    writeFileSync(join(invalidDir, 'good.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2H22V22H2Z" fill="currentColor"/></svg>')
    writeFileSync(join(invalidDir, 'bad.svg'), '<svg></svg>')
    const invalid = runCli([
      'add',
      'acme',
      '--from-dir',
      invalidDir,
      '--sets',
      setsRoot,
    ])
    assert.equal(invalid.status, 1)
    assert.match(invalid.stderr, /invalid-source/)
    assert.equal(existsSync(join(setsRoot, 'acme', 'icons', 'good.svg')), false)

    const conflict = runCli([
      'add',
      'acme',
      'check',
      join(svgDir, 'check.svg'),
      '--sets',
      setsRoot,
    ])
    assert.equal(conflict.status, 1)
    assert.match(conflict.stderr, /icon-exists/)
    assert.equal(runCli([
      'add',
      'acme',
      '--from-dir',
      svgDir,
      '--sets',
      setsRoot,
      'extra',
    ]).status, 2)
    assert.equal(runCli(['add', '--help']).status, 0)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli rename and delete handle dependency safety, dry-run and JSON output', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-maintain-'))
  try {
    const setsRoot = join(root, 'sets')
    assert.equal(runCli(['init', 'old', '--sets', setsRoot]).status, 0)
    const svg = join(root, 'check.svg')
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2H22V22H2Z" fill="currentColor"/></svg>')
    assert.equal(runCli([
      'add',
      'old',
      'check',
      svg,
      '--sets',
      setsRoot,
    ]).status, 0)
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
          dependencies: [
            { reference: 'old:check', kind: 'base' },
          ],
        },
      },
    }, null, 2)}\n`)

    const blocked = runCli([
      'rename',
      'old',
      'renamed',
      '--sets',
      setsRoot,
      '--derived',
      derivedPath,
    ])
    assert.equal(blocked.status, 1)
    assert.match(blocked.stderr, /dependency-conflict/)
    assert.match(blocked.stderr, /--update-derived/)

    const dry = runCli([
      'rename',
      'old',
      'renamed',
      '--sets',
      setsRoot,
      '--derived',
      derivedPath,
      '--update-derived',
      '--dry-run',
      '--json',
    ])
    assert.equal(dry.status, 0, dry.stderr)
    const dryJson = JSON.parse(dry.stdout) as { dryRun: boolean, updatedDerived: boolean, derivedReferences: string[] }
    assert.equal(dryJson.dryRun, true)
    assert.equal(dryJson.updatedDerived, true)
    assert.deepEqual(dryJson.derivedReferences, ['old:check'])
    assert.equal(existsSync(join(setsRoot, 'old')), true)
    assert.equal(existsSync(join(setsRoot, 'renamed')), false)

    const renamed = runCli([
      'rename',
      'old',
      'renamed',
      '--sets',
      setsRoot,
      '--derived',
      derivedPath,
      '--update-derived',
      '--json',
    ])
    assert.equal(renamed.status, 0, renamed.stderr)
    const renamedJson = JSON.parse(renamed.stdout) as { oldPrefix: string, newPrefix: string, updatedDerived: boolean }
    assert.equal(renamedJson.oldPrefix, 'old')
    assert.equal(renamedJson.newPrefix, 'renamed')
    assert.equal(renamedJson.updatedDerived, true)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'renamed')).valid, true)
    assert.equal(JSON.parse(readFileSync(derivedPath, 'utf8')).glyphs.combo.expression, 'row(renamed:check)')

    const textRename = runCli([
      'rename',
      'renamed',
      'renamed2',
      '--sets',
      setsRoot,
      '--derived',
      derivedPath,
    ])
    assert.equal(textRename.status, 1)
    assert.match(textRename.stderr, /dependency-conflict/)
    assert.equal(runCli(['rename', '--help']).status, 0)
    assert.equal(runCli(['rename', 'renamed']).status, 2)

    const noForce = runCli([
      'delete',
      'renamed',
      '--sets',
      setsRoot,
      '--derived',
      derivedPath,
    ])
    assert.equal(noForce.status, 1)
    assert.match(noForce.stderr, /force-required/)
    assert.equal(existsSync(join(setsRoot, 'renamed')), true)

    const deleteDry = runCli([
      'delete',
      'renamed',
      '--sets',
      setsRoot,
      '--derived',
      derivedPath,
      '--dry-run',
      '--json',
    ])
    assert.equal(deleteDry.status, 0, deleteDry.stderr)
    const deleteDryJson = JSON.parse(deleteDry.stdout) as { deleted: boolean, dryRun: boolean, derivedReferences: string[] }
    assert.equal(deleteDryJson.deleted, false)
    assert.equal(deleteDryJson.dryRun, true)
    assert.deepEqual(deleteDryJson.derivedReferences, ['renamed:check'])
    assert.equal(existsSync(join(setsRoot, 'renamed')), true)

    const deleted = runCli([
      'delete',
      'renamed',
      '--sets',
      setsRoot,
      '--derived',
      derivedPath,
      '--force',
      '--json',
    ])
    assert.equal(deleted.status, 0, deleted.stderr)
    assert.equal((JSON.parse(deleted.stdout) as { deleted: boolean }).deleted, true)
    assert.equal(existsSync(join(setsRoot, 'renamed')), false)
    assert.equal(runCli(['delete', '--help']).status, 0)
    assert.equal(runCli(['delete']).status, 2)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli meta supports extended fields and default dimensions', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-meta-ext-'))
  try {
    const setsRoot = join(root, 'sets')
    assert.equal(runCli([
      'init',
      'acme',
      '--sets',
      setsRoot,
      '--name',
      'Acme',
    ]).status, 0)
    const svg = join(root, 'check.svg')
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2H22V22H2Z" fill="currentColor"/></svg>')
    assert.equal(runCli([
      'add',
      'acme',
      'check',
      svg,
      '--sets',
      setsRoot,
    ]).status, 0)

    const meta = runCli([
      'meta',
      'acme',
      '--sets',
      setsRoot,
      '--author',
      'Alice',
      '--author-url',
      'https://example.com',
      '--author-email',
      'alice@example.com',
      '--license',
      'MIT',
      '--license-spdx',
      'MIT',
      '--license-url',
      'https://opensource.org/license/mit',
      '--samples',
      'one,two',
      '--width',
      '20',
      '--height',
      '20',
      '--category',
      'UI',
    ])
    assert.equal(meta.status, 0, meta.stderr)
    let manifest = JSON.parse(readFileSync(join(setsRoot, 'acme', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.deepEqual(manifest.info?.author, { name: 'Alice', url: 'https://example.com', email: 'alice@example.com' })
    assert.deepEqual(manifest.info?.license, { title: 'MIT', spdx: 'MIT', url: 'https://opensource.org/license/mit' })
    assert.deepEqual(manifest.info?.samples, ['one', 'two'])
    assert.equal(manifest.width, 20)
    assert.equal(manifest.height, 20)
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'acme')).valid, true)

    const cleared = runCli([
      'meta',
      'acme',
      '--sets',
      setsRoot,
      '--clear',
      'samples,category,author,license',
    ])
    assert.equal(cleared.status, 0, cleared.stderr)
    manifest = JSON.parse(readFileSync(join(setsRoot, 'acme', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.info?.samples, undefined)
    assert.equal(manifest.info?.category, undefined)
    assert.equal(manifest.info?.author, undefined)
    assert.equal(manifest.info?.license, undefined)
    assert.doesNotMatch(cleared.stdout + cleared.stderr, /unknown option/i)
    assert.equal(runCli([
      'meta',
      'acme',
      '--sets',
      setsRoot,
      '--width',
      '0',
    ]).status, 2)
    assert.equal(runCli([
      'meta',
      'acme',
      '--sets',
      setsRoot,
      '--clear',
      'bogus',
    ]).status, 1)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('cli edit updates metadata, renames with dependency safety and outputs JSON', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-cli-edit-'))
  try {
    const setsRoot = join(root, 'sets')
    assert.equal(runCli(['init', 'old', '--sets', setsRoot]).status, 0)
    const svg = join(root, 'check.svg')
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2H22V22H2Z" fill="currentColor"/></svg>')
    assert.equal(runCli([
      'add',
      'old',
      'check',
      svg,
      '--sets',
      setsRoot,
    ]).status, 0)

    const edited = runCli([
      'edit',
      'old',
      'check',
      '--sets',
      setsRoot,
      '--hidden',
      '--rotate',
      '1',
      '--h-flip',
      '--json',
    ])
    assert.equal(edited.status, 0, edited.stderr)
    const editedJson = JSON.parse(edited.stdout) as { kind: string, changes: string[], name: string }
    assert.equal(editedJson.kind, 'icon')
    assert.equal(editedJson.name, 'check')
    assert.deepEqual(editedJson.changes, ['hidden', 'hFlip', 'rotate'])
    let manifest = JSON.parse(readFileSync(join(setsRoot, 'old', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(manifest.icons.check?.hidden, true)
    assert.equal(manifest.icons.check?.rotate, 1)
    assert.equal(manifest.icons.check?.hFlip, true)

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
    }, null, 2)}\n`)
    const blocked = runCli([
      'edit',
      'old',
      'check',
      '--rename',
      'done',
      '--sets',
      setsRoot,
      '--derived',
      derivedPath,
    ])
    assert.equal(blocked.status, 1)
    assert.match(blocked.stderr, /dependency-conflict/)

    const dry = runCli([
      'edit',
      'old',
      'check',
      '--rename',
      'done',
      '--sets',
      setsRoot,
      '--derived',
      derivedPath,
      '--update-derived',
      '--dry-run',
      '--json',
    ])
    assert.equal(dry.status, 0, dry.stderr)
    assert.equal((JSON.parse(dry.stdout) as { dryRun: boolean }).dryRun, true)
    assert.equal(existsSync(join(setsRoot, 'old', 'icons', 'done.svg')), false)

    const renamed = runCli([
      'edit',
      'old',
      'check',
      '--rename',
      'done',
      '--sets',
      setsRoot,
      '--derived',
      derivedPath,
      '--update-derived',
      '--json',
    ])
    assert.equal(renamed.status, 0, renamed.stderr)
    assert.equal((JSON.parse(renamed.stdout) as { updatedDerived: boolean }).updatedDerived, true)
    manifest = JSON.parse(readFileSync(join(setsRoot, 'old', 'iconify.json'), 'utf8')) as IconifyJSON
    assert.equal(Object.hasOwn(manifest.icons, 'check'), false)
    assert.equal(Object.hasOwn(manifest.icons, 'done'), true)
    assert.equal(JSON.parse(readFileSync(derivedPath, 'utf8')).glyphs.combo.expression, 'row(old:done)')
    assert.equal(validateNamespaceDirectory(join(setsRoot, 'old')).valid, true)

    const reset = runCli([
      'edit',
      'old',
      'done',
      '--sets',
      setsRoot,
      '--no-hidden',
      '--reset-width',
      '--json',
    ])
    assert.equal(reset.status, 0, reset.stderr)
    assert.equal(runCli(['edit', '--help']).status, 0)
    assert.equal(runCli(['edit', 'old']).status, 2)
    assert.equal(runCli(['edit', 'old', 'done']).status, 2)
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})
