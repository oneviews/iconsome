import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const CLI_PATH = fileURLToPath(new URL('../src/cli.ts', import.meta.url))
const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const SETS_ROOT = fileURLToPath(new URL('../../../sets/', import.meta.url))

function runCli(args: string[]) {
  return spawnSync(process.execPath, [
    CLI_PATH,
    ...args,
  ], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  })
}

test('cli evaluates expressions to SVG and JSON', () => {
  const svgResult = runCli([
    'eval',
    'overlay(example:check, interface:heart)',
    '--sets',
    SETS_ROOT,
  ])
  assert.equal(svgResult.status, 0, svgResult.stderr)
  assert.match(svgResult.stdout, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24"><path /)
  assert.equal((svgResult.stdout.match(/<path /g) ?? []).length, 2)

  const jsonResult = runCli([
    'eval',
    'row(example:check, interface:heart, gap=2)',
    '--sets',
    SETS_ROOT,
    '--json',
  ])
  assert.equal(jsonResult.status, 0, jsonResult.stderr)
  const parsed = JSON.parse(jsonResult.stdout) as { source: string, width: number, height: number, references: unknown[] }
  assert.equal(parsed.source, 'row(example:check, interface:heart, gap=2)')
  assert.equal(parsed.width, 50)
  assert.equal(parsed.height, 24)
  assert.equal(parsed.references.length, 2)

  const failed = runCli([
    'eval',
    'unknownop(example:check)',
    '--sets',
    SETS_ROOT,
  ])
  assert.equal(failed.status, 1)
  assert.match(failed.stderr, /未知的造字操作/)

  const usage = runCli(['eval'])
  assert.equal(usage.status, 2)
  assert.match(usage.stderr, /缺少表达式/)
})
