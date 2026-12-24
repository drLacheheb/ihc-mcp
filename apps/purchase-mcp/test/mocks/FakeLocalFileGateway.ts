import type { ILocalFileGateway, SavedDownload, WriteDownloadInput } from '../../src/application'
import { sanitizeDownloadFilename } from '../../src/domain'

export class FakeLocalFileGateway implements ILocalFileGateway {
  readonly written: (WriteDownloadInput & { savedPath: string })[] = []

  writeDownload(input: WriteDownloadInput): Promise<SavedDownload> {
    const filename = sanitizeDownloadFilename(input.filename, 'document.pdf')
    const savedPath = `${input.outputDir.replace(/\/+$/, '')}/${filename}`
    this.written.push({ ...input, filename, savedPath })
    return Promise.resolve({
      savedPath,
      filename,
      sizeBytes: input.bytes.byteLength,
      contentType: input.contentType
    })
  }
}
