// Renders the logo into PNG app icons (run once: node scripts/make-icons.mjs). Same drawing as components/ui/Logo.tsx.
import { chromium } from 'playwright'
const logo = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${32 + 2 * pad} ${32 + 2 * pad}" width="100%" height="100%">
  <rect x="${-pad}" y="${-pad}" width="${32 + 2 * pad}" height="${32 + 2 * pad}" fill="#faf6ef"/>
  <circle cx="16" cy="18" r="8" fill="#c93f0b"/>
  <path d="M3 19.5h26" stroke="#1b1a2b" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M6 24h20" stroke="#1b1a2b" stroke-width="2.4" stroke-linecap="round" opacity=".35"/>
  <path d="M16 4.5v3M7.2 8.2l2 2M24.8 8.2l-2 2" stroke="#c93f0b" stroke-width="2.2" stroke-linecap="round"/>
</svg>`
const icons = [
  ['icon-192.png', 192, 3],
  ['icon-512.png', 512, 3],
  ['icon-maskable-512.png', 512, 10], // safe zone: logo inside the inner 80%
  ['apple-touch-icon.png', 180, 4],
]
;(async () => {
  const browser = await chromium.launch()
  for (const [name, size, pad] of icons) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(`<body style="margin:0">${logo(pad)}</body>`)
    await page.screenshot({ path: `public/icons/${name}` })
    await page.close()
  }
  await browser.close()
})()
