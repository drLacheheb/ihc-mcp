export interface SavedDownload {
  readonly savedPath: string
  readonly filename: string
  readonly sizeBytes: number
  readonly contentType: string
}

export interface WriteDownloadInput {
  readonly outputDir: string
  readonly filename: string
  readonly bytes: Uint8Array
  readonly contentType: string
}

export interface ILocalFileGateway {
  writeDownload(input: WriteDownloadInput): Promise<SavedDownload>
}
