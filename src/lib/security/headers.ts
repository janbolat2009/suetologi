/**
 * Security headers for every response (pages, API, static files), set in next.config.ts.
 *
 * script-src keeps 'unsafe-inline': with Cache Components the static shell carries inline
 * React Server Component payload scripts that differ per page and build, so they cannot be
 * hashed, and a per-request nonce would turn every page dynamic (no instant shell on a slow
 * network, decision 19). Checked: without it the pages do not hydrate. Everything else is
 * closed: no eval, no plugins, no other origins, no <base> or form hijacking, no framing.
 */

/** Map tiles (Leaflet + OpenStreetMap, decision 88). The only third-party origin the pages load. */
export const MAP_TILE_ORIGIN = 'https://tile.openstreetmap.org'

/**
 * Vercel injects its Toolbar (comments on previews) into preview deployments only. Its sources
 * are added there and nowhere else: Production keeps the strict policy.
 * https://vercel.com/docs/vercel-toolbar/managing-toolbar
 */
const VERCEL_TOOLBAR: Record<string, string[]> = {
  'script-src': ['https://vercel.live'],
  'connect-src': ['https://vercel.live', 'wss://ws-us3.pusher.com'],
  'img-src': ['https://vercel.live', 'https://vercel.com'],
  'frame-src': ['https://vercel.live'],
  'style-src': ['https://vercel.live', "'unsafe-inline'"],
  'font-src': ['https://vercel.live', 'https://assets.vercel.com'],
}

/**
 * Pages that show one person's data or carry a token in the path. They send no Referer at all.
 * Elsewhere strict-origin-when-cross-origin stays: map tiles get this site's origin as Referer.
 */
export const PRIVATE_PAGES = ['admin', 'org', 'p', 'b', 'me', 'path', 'result', 'restore', 'passport', 'discover'] as const

type Mode = { dev?: boolean; preview?: boolean }

export function contentSecurityPolicy({ dev = false, preview = false }: Mode = {}): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // 'unsafe-eval' only for `next dev` (React's dev tooling); never in a production build.
    'script-src': ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])],
    // Stylesheets only from this site; no inline <style> elements (checked by tests/e2e/security-headers.spec.ts).
    'style-src': ["'self'"],
    // Inline style attributes stay: React's style={{ '--i': n }} for staggered animations, Leaflet's positioning.
    'style-src-attr': ["'unsafe-inline'"],
    // data: and blob: for the share image drawn on canvas; tiles for the map.
    'img-src': ["'self'", 'data:', 'blob:', MAP_TILE_ORIGIN],
    'font-src': ["'self'"],
    'connect-src': ["'self'"],
    'worker-src': ["'self'"],
    'manifest-src': ["'self'"],
    'media-src': ["'none'"],
    'object-src': ["'none'"],
    'frame-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  }
  if (preview) {
    for (const [name, extra] of Object.entries(VERCEL_TOOLBAR)) {
      directives[name] = [...directives[name]!.filter((v) => v !== "'none'"), ...extra]
    }
  }
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ')
}

/** No feature that could locate or record a minor; the app needs none of them. */
export const PERMISSIONS_POLICY = [
  'camera=()',
  'microphone=()',
  'geolocation=()',
  'payment=()',
  'usb=()',
  'serial=()',
  'bluetooth=()',
  'hid=()',
  'display-capture=()',
  'browsing-topics=()',
].join(', ')

export function securityHeaders(mode: Mode = {}): { key: string; value: string }[] {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(mode) },
    // Two years, subdomains included. Browsers ignore it on plain http://localhost.
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    // Parent and sign-in pages also set no-referrer themselves (decision 43).
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: PERMISSIONS_POLICY },
    // For browsers without frame-ancestors.
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  ]
}
