import type { Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { cn } from './cn'

export type GeoLevel = 'city' | 'region' | 'country'

type Props = {
  dict: Dictionary
  isDemo: boolean
  asOf?: string | null
  geoLevel?: GeoLevel | null
  source?: { name: string; url?: string | null } | null
  className?: string
}

/**
 * Honest mode: every number or record says whether it is test data,
 * how fresh it is, for which territory, and where it comes from.
 */
export function DataBadge({ dict, isDemo, asOf, geoLevel, source, className }: Props) {
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs', className)}>
      {isDemo ? (
        <span className="rounded-full bg-warn-soft px-2 py-0.5 font-bold tracking-wide text-warn">{dict.badge.demo}</span>
      ) : (
        <span className="rounded-full bg-stay-soft px-2 py-0.5 font-semibold text-stay">{dict.badge.real}</span>
      )}
      {asOf ? <span className="text-muted">{fill(dict.badge.asOf, { date: asOf })}</span> : null}
      {geoLevel ? <span className="text-muted">{dict.badge.geo[geoLevel]}</span> : null}
      {source ? (
        source.url ? (
          <a className="inline-flex min-h-11 items-center text-muted underline underline-offset-2" href={source.url} target="_blank" rel="noopener noreferrer">
            {dict.badge.source}: {source.name}
          </a>
        ) : (
          <span className="text-muted">
            {dict.badge.source}: {source.name}
          </span>
        )
      ) : null}
    </span>
  )
}
