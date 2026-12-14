import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { PathCard } from '@/components/features/PathCard'

const card = (tone: 'stay' | 'go') =>
  renderToStaticMarkup(PathCard({ tone, title: tone, cta: { href: `/ru/${tone}`, label: 'Шаг' }, children: createElement('p', null, 'текст') }))
const buttonClass = (html: string) => html.match(/<a [^>]*class="([^"]+)"/)![1]!

describe('PathCard', () => {
  it('"stay" and "go" get the same button: same size and weight, only the colour token differs', () => {
    const stay = buttonClass(card('stay'))
    const go = buttonClass(card('go'))
    expect(stay).toContain('min-h-14')
    expect(stay.replaceAll('stay', 'X')).toBe(go.replaceAll('go', 'X'))
  })

  it('the cards differ only in colour too', () => {
    const strip = (html: string, tone: string) => html.replaceAll(tone, 'X')
    expect(strip(card('stay'), 'stay')).toBe(strip(card('go'), 'go'))
  })

  it('without a button and with a reserved badge row, the two cards still differ only in colour', () => {
    const bare = (tone: 'stay' | 'go', badge: string | null) =>
      renderToStaticMarkup(PathCard({ tone, title: 'T', badge: { reserve: true, node: badge ? createElement('span', null, badge) : null }, children: createElement('p', null, 'x') }))
    // The badge row is reserved on both sides, so a demo badge on one side does not push the other card's rows.
    expect(bare('stay', null).replaceAll('stay', 'X')).toBe(bare('go', null).replaceAll('go', 'X'))
    expect(bare('go', 'DEMO')).toContain('min-h-6')
    expect(bare('stay', null)).toContain('min-h-6')
  })
})
