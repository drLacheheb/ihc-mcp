import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

import type { LookupUseCases } from '../../application'

export const DEFAULTS_RESOURCE_URI = 'ihc://defaults'

export function registerIhcResources(server: McpServer, lookups: LookupUseCases): void {
  server.registerResource(
    'ihc_clinic_defaults',
    DEFAULTS_RESOURCE_URI,
    {
      title: 'ERP Clinic Defaults & Safe Configuration',
      description:
        'Active ERP base URL, dry-run status, and IHC default reference IDs (zero credentials).',
      mimeType: 'application/json'
    },
    (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(lookups.getSafeConfig(), null, 2)
        }
      ]
    })
  )
}
