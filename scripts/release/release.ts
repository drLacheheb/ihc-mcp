import { execFile } from 'node:child_process'
import process from 'node:process'
import { promisify } from 'node:util'

const execute = promisify(execFile)

export const REPOSITORY = 'drLacheheb/ihc-mcp'

export interface GitHubReleaseInfo {
  readonly sha: string
  readonly tagName: string
  readonly isDraft?: boolean | undefined
  readonly isPrerelease?: boolean | undefined
  readonly publishedAt: string | null
}

export function parseReleaseTag(ref: string, sha: string): string {
  if (!/^[a-f0-9]{40}$/.test(sha)) {
    throw new Error('Expected a full 40-character Git commit SHA')
  }
  const match = /^refs\/tags\/v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/.exec(ref)
  if (!match?.[1] || match[1].length > 128) {
    throw new Error('Only stable vMAJOR.MINOR.PATCH tags can publish MCP releases')
  }
  return match[1]
}

export async function lookupGitHubRelease(
  tag: string,
  repo = REPOSITORY
): Promise<GitHubReleaseInfo> {
  const { stdout } = await execute('gh', [
    'release',
    'view',
    tag,
    '--repo',
    repo,
    '--json',
    'tagName,isDraft,isPrerelease,publishedAt'
  ])
  const commit = await execute('gh', ['api', `repos/${repo}/commits/tags/${tag}`, '--jq', '.sha'])
  return { ...(JSON.parse(stdout) as GitHubReleaseInfo), sha: commit.stdout.trim() }
}

export async function resolvePublishedVersion(
  ref: string,
  sha: string,
  lookup: (tag: string) => Promise<GitHubReleaseInfo> = lookupGitHubRelease
): Promise<string> {
  const version = parseReleaseTag(ref, sha)
  const tag = `v${version}`
  const release = await lookup(tag)
  if (
    release.tagName !== tag ||
    release.sha !== sha ||
    release.isDraft !== false ||
    release.isPrerelease !== false ||
    !release.publishedAt
  ) {
    throw new Error(`Expected a published stable GitHub release for ${tag} at ${sha}`)
  }
  return version
}

export function readReleaseContext(env: NodeJS.ProcessEnv = process.env): {
  ref: string
  sha: string
  repository: string
} {
  const { GITHUB_EVENT_NAME, GITHUB_REPOSITORY, GITHUB_REF, GITHUB_SHA } = env
  const allowedEvent = GITHUB_EVENT_NAME === 'release' || GITHUB_EVENT_NAME === 'workflow_dispatch'
  if (!allowedEvent || GITHUB_REPOSITORY !== REPOSITORY || !GITHUB_REF || !GITHUB_SHA) {
    throw new Error(`Publishing requires the ${REPOSITORY} release workflow`)
  }
  return { ref: GITHUB_REF, sha: GITHUB_SHA, repository: GITHUB_REPOSITORY }
}
