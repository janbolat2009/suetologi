import type { ReactNode } from 'react'
import { LinkButton } from '@/components/ui/Button'
import { cn } from '@/components/ui/cn'

/**
 * One of the two paths. Both cards are built here so they cannot drift apart:
 * same size, same layout, same entrance, same filled button — only the colour differs (stay / go).
 * Put the pair in <PathPair> so the two cards also get the same height on a phone, where they stack.
 */
export function PathCard({
  tone,
  title,
  children,
  cta,
  badge,
}: {
  tone: 'stay' | 'go'
  title: string
  children: ReactNode
  cta?: { href: string; label: string }
  /** A slot under the title. Pass the same `reserve` to both cards so a badge on one side does not shift the other. */
  badge?: { node: ReactNode; reserve: boolean }
}) {
  return (
    <section className={cn('rise-in flex h-full flex-col gap-4 rounded-3xl p-5', tone === 'stay' ? 'bg-stay-soft' : 'bg-go-soft')} data-path={tone}>
      <h2 className={cn('font-display text-2xl font-bold leading-tight', tone === 'stay' ? 'text-stay' : 'text-go')}>{title}</h2>
      {badge?.reserve ? <div className="flex min-h-6 items-center">{badge.node}</div> : null}
      <div className="flex-1 space-y-3">{children}</div>
      {cta ? (
        // Fixed height for one or two lines of label, so a longer label on one side never makes its button taller.
        <LinkButton href={cta.href} variant={tone} size="lg" className="h-16 w-full px-5 leading-tight text-balance" data-testid={`path-cta-${tone}`}>
          {cta.label}
        </LinkButton>
      ) : null}
    </section>
  )
}

/** Two paths side by side on wide screens; stacked on a phone, but always the same height (rows of 1fr). */
export function PathPair({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <div className="grid auto-rows-fr gap-4 sm:grid-cols-2" data-testid={testId}>
      {children}
    </div>
  )
}
