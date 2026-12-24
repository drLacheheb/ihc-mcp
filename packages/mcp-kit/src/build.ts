import { chmod } from 'node:fs/promises'
import { resolve } from 'node:path'

import { build } from 'esbuild'

export interface BuildMcpBundleOptions {
  readonly appRoot: string
  readonly external?: readonly string[] | undefined
}

export async function buildMcpBundle(options: BuildMcpBundleOptions): Promise<string> {
  const outfile = resolve(options.appRoot, 'dist/index.js')
  await build({
    entryPoints: [resolve(options.appRoot, 'src/index.ts')],
    bundle: true,
    minify: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    external: [...(options.external ?? [])],
    banner: {
      js: "#!/usr/bin/env node\nimport { createRequire as __ihcCreateRequire } from 'node:module'; const require = __ihcCreateRequire(import.meta.url);"
    },
    outfile
  })
  await chmod(outfile, 0o755)
  return outfile
}
