import type { ComponentProps, ReactNode } from 'react'
import { cn } from './cn'

type PassProps = Omit<ComponentProps<'article'>, 'children'> & {
  /** Main part of the pass: what it is. */
  children: ReactNode
  /** Tear-off stub: when, where, status, actions. */
  stub?: ReactNode
  /**
   * The pass has been punched: the organisation confirmed the visit (or it took place).
   * 'stamp' plays the punch once when the pass appears (the booking page); 'mark' just shows the holes (lists).
   */
  punched?: 'stamp' | 'mark' | false
}

/**
 * The product's metaphor: a day at a workplace starts with a pass at the entrance.
 * Must sit on the page background (--bg): the notches are circles in that colour.
 */
export function Pass({ children, stub, punched = false, className, ...rest }: PassProps) {
  return (
    <article {...rest} className={cn('pass', className)} data-punched={punched || undefined}>
      <div className="p-5">{children}</div>
      {stub ? (
        <>
          <div className="pass-tear" aria-hidden />
          <div className="relative p-5 pt-4">
            {punched ? <PunchMark animate={punched === 'stamp'} /> : null}
            {stub}
          </div>
        </>
      ) : null}
    </article>
  )
}

/** Three punched holes and a round check stamp in the stub's corner. Decorative: the status text says the same. */
function PunchMark({ animate }: { animate: boolean }) {
  return (
    <span aria-hidden data-decor className={cn('pass-punch', animate && 'pass-punch-animate')}>
      <span className="pass-hole" style={{ '--i': 0 } as React.CSSProperties} />
      <span className="pass-hole" style={{ '--i': 1 } as React.CSSProperties} />
      <span className="pass-hole" style={{ '--i': 2 } as React.CSSProperties} />
      <svg className="pass-stamp" viewBox="0 0 40 40" width="40" height="40">
        <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="3 2.2" />
        <path d="M12.5 20.5l5 5 10-11" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}
