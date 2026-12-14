import type { MetadataRoute } from 'next'

/** Installable on Android from the browser menu; the same icon and name in both languages. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Таңдау — Теміртау / Темиртау',
    short_name: 'Таңдау',
    description: 'Теміртаудағы жұмысты ішінен көру · Увидеть работу в Темиртау изнутри',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f6f4ef',
    theme_color: '#f6f4ef',
    lang: 'kk',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
