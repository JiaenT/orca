import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildCli } from '../../cli-build/build-cli.mjs'
import { verifyPackageCliBin } from '../../cli-build/verify-cli-bin.mjs'

const SNAPSHOT_FILENAME = '.orca-dev-cli-inputs.json'
const INPUT_PATHS = [
  'config/tsconfig.cli.json',
  'config/tsconfig.build.cli.json',
  'src/cli',
  'src/shared',
  'src/main/persistence/profile-state/backup/profile-state-backup-worker-entry.ts'
]
const EXCLUDED_DIRS = new Set([
  'node_modules',
  'bot-automation-eval',
  'bot-orchestration-eval',
  '__fixtures__'
])
const TEST_SOURCE_PATTERN = /\.(?:test|spec)\.[cm]?[jt]sx?$/

function collectInputs(targetPath, relativePath, files) {
  let stat
  try {
    stat = statSync(targetPath, { bigint: true })
  } catch {
    return 0
  }
  const mtimeMs = Number(stat.mtimeNs) / 1e6
  if (!stat.isDirectory()) {
    files.push([
      relativePath,
      ...[stat.mtimeNs, stat.ctimeNs, stat.dev, stat.ino, stat.size].map(String)
    ])
    return mtimeMs
  }
  let latest = mtimeMs
  for (const entry of readdirSync(targetPath, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  )) {
    if (
      entry.name.startsWith('.') ||
      EXCLUDED_DIRS.has(entry.name) ||
      (!entry.isDirectory() && TEST_SOURCE_PATTERN.test(entry.name))
    ) {
      continue
    }
    latest = Math.max(
      latest,
      collectInputs(join(targetPath, entry.name), join(relativePath, entry.name), files)
    )
  }
  return latest
}

export function captureDevCliInputs(root) {
  const files = []
  const latestMtime = Math.max(
    ...INPUT_PATHS.map((input) => collectInputs(join(root, input), input, files))
  )
  return {
    signature: createHash('sha256').update(JSON.stringify(files)).digest('hex'),
    latestMtime
  }
}

function outputIdentity(root) {
  const cliStat = statSync(join(root, 'out', 'cli', 'index.js'))
  const pkgStat = statSync(join(root, 'out', 'package.json'))
  return [cliStat.mtimeMs, cliStat.size, pkgStat.mtimeMs, pkgStat.size]
}

export function recordDevCliInputs(root, inputs) {
  try {
    writeFileSync(
      join(root, 'out', 'cli', SNAPSHOT_FILENAME),
      JSON.stringify({ version: 1, output: outputIdentity(root), signature: inputs.signature })
    )
  } catch {
    // A missing cache must never prevent dev startup.
  }
}

export function isDevCliFresh(root) {
  let output
  try {
    output = outputIdentity(root)
  } catch {
    return false
  }
  if (output[0] === 0 || output[1] === 0) {
    return false
  }
  const inputs = captureDevCliInputs(root)
  try {
    const previous = JSON.parse(readFileSync(join(root, 'out', 'cli', SNAPSHOT_FILENAME), 'utf8'))
    if (previous.version === 1 && JSON.stringify(previous.output) === JSON.stringify(output)) {
      return previous.signature === inputs.signature
    }
  } catch {
    // Existing manual builds can be adopted without rebuilding when sources are older.
  }
  if (inputs.latestMtime > output[0]) {
    return false
  }
  recordDevCliInputs(root, inputs)
  return true
}

export async function ensureDevCliBuilt({
  root,
  build = () => buildCli({ root }),
  verify = () =>
    verifyPackageCliBin({ projectDir: root, fixExecutable: true, fixPackageJson: true }),
  log = (msg) => console.error(msg)
}) {
  if (isDevCliFresh(root)) {
    return { rebuilt: false }
  }
  const inputs = captureDevCliInputs(root)
  log('[orca-dev] Building dev CLI (out/cli/index.js)...')
  await build()
  verify()
  recordDevCliInputs(root, inputs)
  log('[orca-dev] Dev CLI is ready')
  return { rebuilt: true }
}

export async function prepareDevCliBuild({
  root,
  skip = false,
  log = (msg) => console.error(msg),
  ...rest
}) {
  if (skip) {
    return { rebuilt: false, skipped: true }
  }
  try {
    return await ensureDevCliBuilt({ root, log, ...rest })
  } catch (error) {
    log(
      `[orca-dev] Dev CLI build failed: ${error instanceof Error ? error.message : String(error)}`
    )
    return { rebuilt: false, failed: true }
  }
}
