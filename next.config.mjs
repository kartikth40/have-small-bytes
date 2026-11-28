import { withPayload } from '@payloadcms/next/withPayload'

import { buildCsp, mediaHostFromBaseUrl } from './lib/csp.mjs'

/**
 * Spike R-7 (task 9.19): `CSP_TEST=1 npm run dev` adds the production CSP (lib/csp.mjs) to every
 * route so the Admin_Panel and live preview can be checked for violations. Off unless the flag is
 * exactly '1'. Never set it in production: nginx sends the CSP there (design section 9).
 * `headers()` is evaluated when the server starts (dev) or at build time (`next build`).
 */
const cspTest = process.env.CSP_TEST === '1'

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  ...(cspTest
    ? {
        headers: async () => [
          {
            source: '/:path*',
            headers: [
              {
                key: 'Content-Security-Policy',
                value: buildCsp({ mediaHost: mediaHostFromBaseUrl(process.env.MEDIA_BASE_URL) }),
              },
            ],
          },
        ],
      }
    : {}),
}

export default withPayload(nextConfig)
