import Link from 'next/link'
import type { Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { formatSlotTime } from '@/lib/format'
import { DataBadge } from '@/components/ui/DataBadge'

export type InvitationPreview = {
  id: string
  title: string
  hostName: string
  startsAt: Date | null
  seatsLeft: number
  isDemo: boolean
}

export function SuggestedInvitations({ invitations, locale, dict }: {
  invitations: InvitationPreview[]
  locale: 'kk' | 'ru'
  dict: Dictionary
}) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {invitations.map((invitation, i) => (
        <li key={invitation.id} className="rise-in" style={{ '--i': i } as React.CSSProperties}>
          <Link href={`/${locale}/o/${invitation.id}`} className="pressable block space-y-1 py-3">
            <span className="block break-words font-semibold">{invitation.title}</span>
            <span className="block text-sm text-muted">
              {invitation.hostName} · {invitation.startsAt ? formatSlotTime(invitation.startsAt, locale) : dict.opps.noDate}
              {' · '}{fill(dict.opps.seatsLeft, { n: invitation.seatsLeft })}
            </span>
            {invitation.isDemo ? <DataBadge dict={dict} isDemo /> : null}
          </Link>
        </li>
      ))}
    </ul>
  )
}
