import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

import type { ILocalFileGateway, SavedDownload, WriteDownloadInput } from '../application'
import { sanitizeDownloadFilename } from '../domain'

function resolveOutputDir(rawDir: string): string {
  const trimmed = rawDir.trim()
  if (trimmed === '~') {
    return homedir()
  }
  if (trimmed.startsWith('~/')) {
    return join(homedir(), trimmed.slice(2))
  }
  return resolve(trimmed)
}

export class NodeLocalFileGateway implements ILocalFileGateway {
  async writeDownload(input: WriteDownloadInput): Promise<SavedDownload> {
    const resolvedDir = resolveOutputDir(input.outputDir)
    await mkdir(resolvedDir, { recursive: true })
    const filename = sanitizeDownloadFilename(input.filename, 'document.pdf')
    const savedPath = join(resolvedDir, filename)
    await writeFile(savedPath, input.bytes)
    return {
      savedPath,
      filename,
      sizeBytes: input.bytes.byteLength,
      contentType: input.contentType
    }
  }
}
