import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ErrorPage from '@/app/[lang]/error'
import { ErrorCopyProvider } from '@/components/shell/ErrorCopy'
import ru from '@/i18n/messages/ru.json'
import kk from '@/i18n/messages/kk.json'

const render = (copy: typeof ru.errorPage) =>
  renderToStaticMarkup(createElement(ErrorCopyProvider, { value: copy, children: createElement(ErrorPage, { error: new Error('x'), retry: () => {} }) }))

describe('error page', () => {
  it.each([
    ['ru', ru.errorPage],
    ['kk', kk.errorPage],
  ])('speaks %s and offers exactly one button', (_, copy) => {
    const html = render(copy)
    expect(html).toContain(copy.title)
    expect(html).toContain(copy.retry)
    expect(html.match(/<button/g)).toHaveLength(1)
    expect(html).not.toMatch(/something went wrong|try again/i)
  })
})
