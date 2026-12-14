import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDictionary, getLocale, type Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { GRADE_BANDS, type GradeBand } from '@/lib/catalog/interests'
import { formatSlotTime } from '@/lib/format'
import { listLessonInvitations } from '@/server/repos/opportunities'
import { buildLesson } from '@/lib/lesson'
import { HOME_PLACE } from '@/lib/calc/places'
import { listTeenOrgs } from '@/server/repos/teen-orgs'
import { pageSeesDemo } from '@/server/viewer'
import { LinkButton } from '@/components/ui/Button'
import { DataBadge } from '@/components/ui/DataBadge'
import { Skeleton } from '@/components/ui/Skeleton'
import { PrintButton } from '@/components/shell/PrintButton'

export async function generateMetadata() {
  const dict = await getDictionary()
  return { title: `${dict.lesson.metaTitle} — ${dict.brand.name}` }
}

/** F21: a 45-minute homeroom lesson for a teacher. `?grade=9|10|11`. Printable. */
export default async function LessonPage({ searchParams }: PageProps<'/[lang]/lesson'>) {
  const locale = await getLocale()
  const dict = await getDictionary()
  return (
    <div className="space-y-8">
      <header className="space-y-3 print:hidden">
        <h1 className="text-display">{dict.lesson.title}</h1>
        <p className="text-lg text-muted">{dict.lesson.lead}</p>
      </header>
      <Suspense fallback={<Skeleton className="h-[36rem] w-full" />}>
        <LessonPlan query={searchParams} locale={locale} dict={dict} />
      </Suspense>
    </div>
  )
}

async function LessonPlan({ query, locale, dict }: { query: Promise<Record<string, string | string[] | undefined>>; locale: 'kk' | 'ru'; dict: Dictionary }) {
  await connection()
  const g = (await query).grade
  const grade: GradeBand = GRADE_BANDS.find((b) => b === g) ?? '9'
  const visibility = { showDemo: await pageSeesDemo() }
  const [orgs, invitations] = await Promise.all([listTeenOrgs(HOME_PLACE, visibility), listLessonInvitations(locale)])
  const lesson = buildLesson(grade, orgs, dict.lesson, invitations.length > 0)
  const t = dict.lesson
  return (
    <div className="space-y-6">
      <nav aria-label={t.gradeLabel} className="flex flex-wrap gap-2 print:hidden">
        {GRADE_BANDS.map((b) => (
          <LinkButton key={b} href={`/${locale}/lesson?grade=${b}`} variant={b === grade ? 'primary' : 'secondary'} aria-current={b === grade ? 'page' : undefined}>
            {t.grades[b]}
          </LinkButton>
        ))}
        <PrintButton label={t.print} />
      </nav>
      <article className="space-y-6 rounded-3xl bg-surface p-5 shadow-card print:shadow-none" data-testid="lesson">
        <h2 className="font-display text-2xl font-bold">
          {t.title} · {t.grades[grade]}
        </h2>
        <ol className="space-y-6">
          {lesson.blocks.map((b) => (
            <li key={b.kind} className="space-y-2" data-block={b.kind}>
              <p className="text-eyebrow text-accent">{fill(t.minutes, { from: b.from, to: b.to })}</p>
              <h3 className="text-lg font-bold">{b.title}</h3>
              <ul className="list-disc space-y-1 pl-5">
                {b.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
              {b.kind === 'orgs' ? (
                <>
                  {lesson.orgs.some((o) => o.isDemo) ? <DataBadge dict={dict} isDemo /> : null}
                  <p className="text-sm text-muted">{t.orgsNote}</p>
                </>
              ) : null}
              {b.kind === 'book' && invitations.length ? (
                <ul className="space-y-3" data-testid="lesson-invitations">
                  {invitations.map((invitation) => (
                    <li key={invitation.id} className="space-y-1">
                      <p className="font-semibold">{invitation.title}</p>
                      <p className="text-sm">
                        {invitation.hostName} · {invitation.startsAt ? formatSlotTime(invitation.startsAt, locale) : dict.opps.noDate}
                        {' · '}{fill(dict.opps.seatsLeft, { n: invitation.seatsLeft })}
                        {' · '}{fill(dict.org.form.ageOption, { n: invitation.minAge })}
                      </p>
                      <LinkButton href={`/${locale}/poster?o=${invitation.id}`} variant="secondary" className="print:hidden">
                        {t.posterLink}
                      </LinkButton>
                    </li>
                  ))}
                </ul>
              ) : b.kind === 'book' && lesson.hasInvites ? (
                <LinkButton href={`/${locale}/poster`} variant="secondary" className="print:hidden">
                  {t.posterLink}
                </LinkButton>
              ) : null}
            </li>
          ))}
        </ol>
      </article>
    </div>
  )
}
