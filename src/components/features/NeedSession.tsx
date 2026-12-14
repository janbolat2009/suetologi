import type { Dictionary } from '@/i18n/dictionaries'
import { LinkButton } from '@/components/ui/Button'

/** Shown on personal pages when this device has no answers yet. */
export function NeedSession({ locale, dict, invitation }: { locale: 'kk' | 'ru'; dict: Dictionary; invitation?: string }) {
  const query = invitation ? `?opportunity=${encodeURIComponent(invitation)}` : ''
  return (
    <section className="space-y-4">
      <p className="text-lg font-semibold">{dict.conditions.noSession}</p>
      <div className="flex flex-wrap gap-3">
        <LinkButton href={`/${locale}/start${query}`} size="lg">
          {dict.conditions.start}
        </LinkButton>
        <LinkButton href={`/${locale}/restore${query}`} variant="ghost" size="lg">
          {dict.onboarding.haveCode}
        </LinkButton>
      </div>
    </section>
  )
}
