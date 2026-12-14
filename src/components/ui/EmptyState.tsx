import type { ReactNode } from 'react'
import { cn } from './cn'

/**
 * One empty state for the whole product: a quiet dashed frame, an honest sentence, at most one action.
 * No illustration, no emoji, no invented numbers: "nothing yet" is said plainly.
 */
export function EmptyState({
  title,
  children,
  action,
  className,
  testId,
}: {
  title?: string
  children?: ReactNode
  action?: ReactNode
  className?: string
  testId?: string
}) {
  return (
    <div className={cn('rise-in space-y-3 rounded-3xl border-2 border-dashed border-line px-5 py-6', className)} data-testid={testId} role="status">
      {title ? <p className="font-display text-lg font-semibold leading-snug">{title}</p> : null}
      {children ? <div className="text-muted [&_p]:text-pretty">{children}</div> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  )
}
