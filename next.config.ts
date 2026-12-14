import type { NextConfig } from 'next'
import { PRIVATE_PAGES, securityHeaders } from './src/lib/security/headers'

const nextConfig: NextConfig = {
  // Static shell + streamed dynamic parts (fast first paint on slow networks).
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // CSP, HSTS, nosniff, Referrer-Policy, Permissions-Policy on every response: see src/lib/security/headers.ts.
  async headers() {
    // VERCEL_ENV is set by Vercel at build time: 'preview' adds the Vercel Toolbar's sources, 'production' does not.
    const mode = { dev: process.env.NODE_ENV === 'development', preview: process.env.VERCEL_ENV === 'preview' }
    return [
      { source: '/:path*', headers: securityHeaders(mode) },
      // Personal pages and links with tokens: no Referer at all, even to this site (the last matching rule wins).
      ...PRIVATE_PAGES.map((page) => ({ source: `/:lang(kk|ru)/${page}/:path*`, headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] })),
    ]
  },
  // Lost network: navigations wait and retry instead of failing; useOffline() tells the UI.
  experimental: { useOffline: true },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
