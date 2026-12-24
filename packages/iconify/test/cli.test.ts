import type { IconifyJSON, PreviewIndex, PreviewNamespace } from '../src/index.ts'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
  assert.match(result.stdout, /\[OK\] sets\/example \(icons: 2, aliases: 1\)/)
  assert.match(result.stdout, /校验通过：1 个命名空间，2 个图标/)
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
