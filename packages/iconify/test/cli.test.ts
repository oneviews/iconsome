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

test('cli exits 0 for the repository sets and prints a summary', () => {
  const result = runCli([])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /\[OK\] sets\/brand \(icons: 4, aliases: 0\)/)
  assert.match(result.stdout, /\[OK\] sets\/example \(icons: 2, aliases: 1\)/)
  assert.match(result.stdout, /\[OK\] sets\/interface \(icons: 6, aliases: 3\)/)
  assert.match(result.stdout, /校验通过：3 个命名空间，12 个图标/)
})

test('cli accepts explicit namespace and sets directory paths', () => {
  const namespaceResult = runCli(['sets/example'])
  assert.equal(namespaceResult.status, 0, namespaceResult.stderr)
  assert.match(namespaceResult.stdout, /\[OK\] sets\/example/)

  const setsResult = runCli(['sets'])
  assert.equal(setsResult.status, 0, setsResult.stderr)
  assert.match(setsResult.stdout, /\[OK\] sets\/example/)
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
  const valid = runCli(['--json', 'sets/example'])
  assert.equal(valid.status, 0, valid.stderr)
  const validJson = JSON.parse(valid.stdout) as { valid: boolean, issues: unknown[], namespaces: Array<{ prefix: string }> }
  assert.equal(validJson.valid, true)
  assert.equal(validJson.issues.length, 0)
  assert.equal(validJson.namespaces[0]?.prefix, 'example')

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
  const result = runCli(['sets/example'], packageDirectory, REPO_ROOT)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /\[OK\] sets\/example/)
})

test('cli build writes publishable artifacts and previews deterministically', () => {
  const outA = mkdtempSync(join(tmpdir(), 'iconsome-cli-build-a-'))
  const outB = mkdtempSync(join(tmpdir(), 'iconsome-cli-build-b-'))
  try {
    const resultA = runCli(['build', '--out', outA, 'sets/example'])
    assert.equal(resultA.status, 0, resultA.stderr)
    assert.match(resultA.stdout, /\[BUILT\] sets\/example -> /)
    assert.match(resultA.stdout, /icons: 2, aliases: 1, total: 3/)

    const artifactText = readFileSync(join(outA, 'example', 'iconify.json'), 'utf8')
    const previewText = readFileSync(join(outA, 'example', 'preview.json'), 'utf8')
    const indexText = readFileSync(join(outA, 'index.json'), 'utf8')
    const artifact = JSON.parse(artifactText) as IconifyJSON
    const preview = JSON.parse(previewText) as PreviewNamespace
    const index = JSON.parse(indexText) as PreviewIndex
    assert.deepEqual(validateIconifyData(artifact, { expectedPrefix: 'example' }), [])
    assert.equal(artifact.info?.total, 3)
    assert.match(artifact.info?.version ?? '', /^0\.1\.0\+[0-9a-f]{8}$/)
    assert.equal(preview.icons.length, 2)
    assert.equal(preview.aliases.length, 1)
    assert.equal(preview.icons[0]?.svg.startsWith('<svg '), true)
    assert.equal(index.namespaces[0]?.prefix, 'example')

    const resultB = runCli(['build', '--out', outB, 'sets/example'])
    assert.equal(resultB.status, 0, resultB.stderr)
    assert.equal(readFileSync(join(outB, 'example', 'iconify.json'), 'utf8'), artifactText)
    assert.equal(readFileSync(join(outB, 'example', 'preview.json'), 'utf8'), previewText)
    assert.equal(readFileSync(join(outB, 'index.json'), 'utf8'), indexText)
  }
  finally {
    rmSync(outA, { recursive: true, force: true })
    rmSync(outB, { recursive: true, force: true })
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
