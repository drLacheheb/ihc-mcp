import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  appendFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  writeFile
} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'

import {
  type GitHubReleaseInfo,
  lookupGitHubRelease,
  readReleaseContext,
  REPOSITORY,
  resolvePublishedVersion
} from './release.ts'

const execute = promisify(execFile)

export type RunCommand = (binary: 'npm' | 'gh', args: string[], cwd: string) => Promise<string>

export interface PackedMcpAsset {
  readonly packageName: string
  readonly version: string
  readonly tarballName: string
  readonly checksumName: string
  readonly tarballPath: string
  readonly checksumPath: string
  readonly sha256: string
}

export interface PublishMcpResult {
  readonly tag: string
  readonly version: string
  readonly assets: readonly PackedMcpAsset[]
}

async function runCli(binary: 'npm' | 'gh', args: string[], cwd: string): Promise<string> {
  const { stdout } = await execute(binary, args, { cwd })
  return stdout.trim()
}

interface AppManifest {
  readonly name?: unknown
  readonly version?: unknown
  readonly bin?: unknown
}

export async function discoverMcpAppDirs(appsRoot: string): Promise<string[]> {
  const entries = await readdir(appsRoot, { withFileTypes: true })
  const dirs: string[] = []
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue
    }
    const candidate = path.join(appsRoot, entry.name)
    try {
      const raw = await readFile(path.join(candidate, 'package.json'), 'utf8')
      const manifest = JSON.parse(raw) as AppManifest
      if (typeof manifest.name === 'string' && manifest.bin) {
        dirs.push(candidate)
      }
    } catch {
      continue
    }
  }
  return dirs.sort()
}

async function readManifestInfo(packageDir: string): Promise<{
  manifestPath: string
  raw: string
  name: string
  version: string
}> {
  const manifestPath = path.join(packageDir, 'package.json')
  const raw = await readFile(manifestPath, 'utf8')
  const parsed = JSON.parse(raw) as AppManifest
  if (typeof parsed.name !== 'string' || parsed.name.trim().length === 0) {
    throw new Error(`Missing package name in ${manifestPath}`)
  }
  const version = typeof parsed.version === 'string' ? parsed.version : '0.0.0'
  return { manifestPath, raw, name: parsed.name.trim(), version }
}

async function writeTarballChecksum(outputDir: string, tarballName: string) {
  const tarballPath = path.join(outputDir, tarballName)
  const checksumName = `${tarballName}.sha256`
  const sha256 = createHash('sha256')
    .update(await readFile(tarballPath))
    .digest('hex')
  const checksumPath = path.join(outputDir, checksumName)
  await writeFile(checksumPath, `${sha256}  ${tarballName}\n`, 'utf8')
  return { tarballPath, checksumName, checksumPath, sha256 }
}

async function packSingleApp(options: {
  packageDir: string
  outputDir: string
  versionOverride?: string | undefined
  run: RunCommand
}): Promise<PackedMcpAsset> {
  const info = await readManifestInfo(options.packageDir)
  const targetVersion = options.versionOverride ?? info.version
  if (options.versionOverride) {
    const parsed = JSON.parse(info.raw) as Record<string, unknown>
    await writeFile(
      info.manifestPath,
      `${JSON.stringify({ ...parsed, version: targetVersion }, null, 2)}\n`,
      'utf8'
    )
  }
  try {
    await options.run('npm', ['pack', '--pack-destination', options.outputDir], options.packageDir)
  } finally {
    if (options.versionOverride) {
      await writeFile(info.manifestPath, info.raw, 'utf8')
    }
  }
  const tarballName = `${info.name}.tgz`
  await rename(
    path.join(options.outputDir, `${info.name}-${targetVersion}.tgz`),
    path.join(options.outputDir, tarballName)
  )
  const checksum = await writeTarballChecksum(options.outputDir, tarballName)
  return { packageName: info.name, version: targetVersion, tarballName, ...checksum }
}

export async function packAllMcpApps(options: {
  appsRoot: string
  outputDir: string
  versionOverride?: string | undefined
  run?: RunCommand | undefined
}): Promise<PackedMcpAsset[]> {
  const run = options.run ?? runCli
  const appDirs = await discoverMcpAppDirs(options.appsRoot)
  if (appDirs.length === 0) {
    throw new Error(`No MCP apps with a bin entry found under ${options.appsRoot}`)
  }
  await mkdir(options.outputDir, { recursive: true })
  const assets: PackedMcpAsset[] = []
  for (const packageDir of appDirs) {
    assets.push(
      await packSingleApp({
        packageDir,
        outputDir: options.outputDir,
        versionOverride: options.versionOverride,
        run
      })
    )
  }
  return assets
}

export async function publishMcpReleaseAssets(
  input: { ref: string; sha: string; appsRoot: string; repository?: string | undefined },
  run: RunCommand = runCli,
  lookup: (tag: string) => Promise<GitHubReleaseInfo> = lookupGitHubRelease
): Promise<PublishMcpResult> {
  const version = await resolvePublishedVersion(input.ref, input.sha, lookup)
  const tag = `v${version}`
  const repo = input.repository ?? REPOSITORY
  const stagingDir = await mkdtemp(path.join(os.tmpdir(), 'ihc-toy-pack-'))
  try {
    const assets = await packAllMcpApps({
      appsRoot: input.appsRoot,
      outputDir: stagingDir,
      versionOverride: version,
      run
    })
    const uploadFiles = assets.flatMap((asset) => [asset.tarballPath, asset.checksumPath])
    await run(
      'gh',
      ['release', 'upload', tag, ...uploadFiles, '--repo', repo, '--clobber'],
      input.appsRoot
    )
    return { tag, version, assets }
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
}

async function writeStepSummary(result: PublishMcpResult, repo: string): Promise<void> {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY
  if (!summaryPath) {
    return
  }
  const lines = [`## IHC Toy Release Assets (${result.tag})`, '']
  for (const asset of result.assets) {
    const url = `https://github.com/${repo}/releases/latest/download/${asset.tarballName}`
    lines.push(`- **${asset.packageName}** (\`${asset.tarballName}\`)`)
    lines.push(`  - SHA256: \`${asset.sha256}\``)
    lines.push(`  - Install or update: \`npm install -g ${url}\``)
  }
  await appendFile(summaryPath, `${lines.join('\n')}\n`)
}

async function runCliMain(): Promise<void> {
  const args = process.argv.slice(2)
  const appsRoot = path.resolve(process.cwd(), 'apps')
  if (args.includes('--pack-only')) {
    const outFlagIdx = args.indexOf('--out')
    const outArg = outFlagIdx >= 0 ? args[outFlagIdx + 1] : undefined
    const outputDir = path.resolve(process.cwd(), outArg ?? 'release')
    const assets = await packAllMcpApps({ appsRoot, outputDir })
    for (const asset of assets) {
      console.info(`Packed ${asset.tarballName} (${asset.version}) -> ${asset.tarballPath}`)
      console.info(`  SHA256: ${asset.sha256}`)
    }
    return
  }
  const ctx = readReleaseContext()
  const result = await publishMcpReleaseAssets({ ...ctx, appsRoot })
  await writeStepSummary(result, ctx.repository)
}

if (import.meta.main) {
  await runCliMain()
}
