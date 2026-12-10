import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ensureDevCliBuilt, isDevCliFresh, prepareDevCliBuild } from './dev-cli-freshness.mjs'

const tempRoots = []

function makeTempWorkspace() {
  const root = mkdtempSync(path.join(tmpdir(), 'orca-dev-cli-freshness-'))
  tempRoots.push(root)
  mkdirSync(path.join(root, 'config'), { recursive: true })
  mkdirSync(path.join(root, 'src', 'cli'), { recursive: true })
  mkdirSync(path.join(root, 'src', 'shared'), { recursive: true })
  writeFileSync(path.join(root, 'config', 'tsconfig.cli.json'), '{}')
  writeFileSync(path.join(root, 'config', 'tsconfig.build.cli.json'), '{}')
  writeFileSync(path.join(root, 'src', 'cli', 'index.ts'), 'export const v = 1\n')
  return root
}

function writeCompiledCliOutputs(root, timestamp = new Date(Date.now() + 5000)) {
  mkdirSync(path.join(root, 'out', 'cli'), { recursive: true })
  const cliPath = path.join(root, 'out', 'cli', 'index.js')
  const pkgPath = path.join(root, 'out', 'package.json')
  writeFileSync(cliPath, '#!/usr/bin/env node\nconsole.log("ok")\n')
  writeFileSync(pkgPath, '{"type":"commonjs"}\n')
  utimesSync(cliPath, timestamp, timestamp)
  utimesSync(pkgPath, timestamp, timestamp)
}

afterEach(() => {
  while (tempRoots.length > 0) {
    rmSync(tempRoots.pop(), { recursive: true, force: true })
  }
})

describe('dev-cli-freshness', () => {
  it('rebuilds when out/cli/index.js is missing and skips repeat runs when unchanged', async () => {
    const root = makeTempWorkspace()
    expect(isDevCliFresh(root)).toBe(false)

    const build = vi.fn(async () => {
      mkdirSync(path.join(root, 'out', 'cli'), { recursive: true })
      writeFileSync(path.join(root, 'out', 'cli', 'index.js'), '#!/usr/bin/env node\n')
    })
    const verify = vi.fn(() => {
      writeFileSync(path.join(root, 'out', 'package.json'), '{"type":"commonjs"}\n')
    })
    const log = vi.fn()

    expect(await ensureDevCliBuilt({ root, build, verify, log })).toEqual({ rebuilt: true })
    expect(build).toHaveBeenCalledTimes(1)
    expect(verify).toHaveBeenCalledTimes(1)
    expect(isDevCliFresh(root)).toBe(true)

    expect(await ensureDevCliBuilt({ root, build, verify, log })).toEqual({ rebuilt: false })
    expect(build).toHaveBeenCalledTimes(1)
  })

  it('treats missing out/package.json as stale and triggers rebuild', async () => {
    const root = makeTempWorkspace()
    mkdirSync(path.join(root, 'out', 'cli'), { recursive: true })
    writeFileSync(path.join(root, 'out', 'cli', 'index.js'), '#!/usr/bin/env node\n')
    expect(isDevCliFresh(root)).toBe(false)

    const build = vi.fn(async () => {})
    const verify = vi.fn(() => {
      writeFileSync(path.join(root, 'out', 'package.json'), '{"type":"commonjs"}\n')
    })
    expect(await ensureDevCliBuilt({ root, build, verify, log: vi.fn() })).toEqual({
      rebuilt: true
    })
    expect(isDevCliFresh(root)).toBe(true)
  })

  it('invalidates cache when CLI source changes while ignoring test files', async () => {
    const root = makeTempWorkspace()
    const past = new Date(Date.now() - 10_000)
    const srcFile = path.join(root, 'src', 'cli', 'index.ts')
    utimesSync(srcFile, past, past)
    utimesSync(path.join(root, 'src', 'cli'), past, past)
    utimesSync(path.join(root, 'src', 'shared'), past, past)
    utimesSync(path.join(root, 'config', 'tsconfig.cli.json'), past, past)
    utimesSync(path.join(root, 'config', 'tsconfig.build.cli.json'), past, past)
    writeCompiledCliOutputs(root, new Date(Date.now() - 1000))

    expect(isDevCliFresh(root)).toBe(true)

    writeFileSync(path.join(root, 'src', 'cli', 'foo.test.ts'), 'expect(1).toBe(1)\n')
    expect(isDevCliFresh(root)).toBe(true)

    writeFileSync(srcFile, 'export const v = 2\n')
    expect(isDevCliFresh(root)).toBe(false)

    const build = vi.fn(async () => writeCompiledCliOutputs(root))
    const verify = vi.fn()
    expect(await ensureDevCliBuilt({ root, build, verify, log: vi.fn() })).toEqual({
      rebuilt: true
    })
    expect(build).toHaveBeenCalledTimes(1)
  })

  it('catches build errors gracefully in prepareDevCliBuild and honors skip', async () => {
    const root = makeTempWorkspace()
    const log = vi.fn()
    const build = vi.fn(async () => {
      throw new Error('simulated failure')
    })

    expect(await prepareDevCliBuild({ root, skip: true, build, log })).toEqual({
      rebuilt: false,
      skipped: true
    })
    expect(build).not.toHaveBeenCalled()

    expect(await prepareDevCliBuild({ root, build, log })).toEqual({
      rebuilt: false,
      failed: true
    })
    expect(log).toHaveBeenCalledWith('[orca-dev] Dev CLI build failed: simulated failure')
  })
})
