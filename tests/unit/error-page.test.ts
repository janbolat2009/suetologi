import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ErrorScreen as ErrorPage, readErrorCopy } from '@/components/shell/ErrorScreen'
import ru from '@/i18n/messages/ru.json'
import kk from '@/i18n/messages/kk.json'

describe('error page', () => {
  it.each([
    ['ru', ru.errorPage],
    ['kk', kk.errorPage],
  ])('speaks %s and offers exactly one button', (_, copy) => {
    const html = renderToStaticMarkup(createElement(ErrorPage, { error: new Error('x'), retry: () => {}, copy }))
    expect(html).toContain(copy.title)
    expect(html).toContain(copy.retry)
    expect(html.match(/<button/g)).toHaveLength(1)
    expect(html).not.toMatch(/something went wrong|try again/i)
  })

  it('reads its words from the template the layout leaves in the page', () => {
    const doc = { getElementById: () => ({ dataset: { title: 'T', lead: 'L', retry: 'R' } }) } as unknown as Document
    expect(readErrorCopy(doc)).toEqual({ title: 'T', lead: 'L', retry: 'R' })
    expect(readErrorCopy({ getElementById: () => null } as unknown as Document)).toBeNull()
  })
})
