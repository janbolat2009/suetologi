'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'

type Lines = { title: string; line: string; footer: string; shareText: string; button: string; note: string }

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let current = ''
  for (const w of words) {
    const next = current ? `${current} ${w}` : w
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current)
      current = w
    } else current = next
  }
  if (current) lines.push(current)
  return lines
}

/**
 * A square picture to send to friends or family. Drawn on the phone (canvas) with the page's own fonts,
 * so Kazakh letters render and the server stores nothing. Only numbers: no nickname, no answers.
 */
async function draw(have: number, total: number, t: Lines): Promise<Blob | null> {
  await document.fonts.ready
  const size = 1080
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#faf6ef'
  ctx.fillRect(0, 0, size, size)
  // Two equal halves of the bottom band: stay and go.
  ctx.fillStyle = '#dff0e6'
  ctx.fillRect(0, 820, size / 2, 260)
  ctx.fillStyle = '#e0e9f8'
  ctx.fillRect(size / 2, 820, size / 2, 260)
  ctx.fillStyle = '#c93f0b'
  ctx.font = '600 44px "Montserrat Variable", sans-serif'
  ctx.fillText(t.title.toUpperCase(), 80, 140)
  ctx.fillStyle = '#1b1a2b'
  ctx.font = '800 260px "Montserrat Variable", sans-serif'
  ctx.fillText(`${have}/${total}`, 70, 440)
  ctx.font = '600 56px "Montserrat Variable", sans-serif'
  wrap(ctx, t.line, size - 160).forEach((l, i) => ctx.fillText(l, 80, 560 + i * 72))
  ctx.font = '800 46px "Montserrat Variable", sans-serif'
  ctx.fillStyle = '#1b1a2b'
  wrap(ctx, t.footer, size - 160).forEach((l, i) => ctx.fillText(l, 80, 930 + i * 60))
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export function ShareImage({ have, total, t }: { have: number; total: number; t: Lines }) {
  const [busy, setBusy] = useState(false)
  async function share() {
    setBusy(true)
    try {
      const blob = await draw(have, total, t)
      if (!blob) return
      const file = new File([blob], 'tandau-path.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: t.shareText }).catch(() => undefined)
      } else {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = file.name
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 5000)
      }
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-2">
      <Button variant="secondary" loading={busy} onClick={share} data-testid="share-image">
        {t.button}
      </Button>
      <p className="text-sm text-muted">{t.note}</p>
    </div>
  )
}
