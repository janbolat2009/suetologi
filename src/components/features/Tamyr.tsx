'use client'

import { useState, useSyncExternalStore } from 'react'
import type { Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { CATEGORIES, isDataCategory, normalizePicked, preparedSummary, type Category, type SideValues, type TamyrSide } from '@/lib/tamyr/analysis'
import { STORIES } from '@/lib/tamyr/stories'
import { Button } from '@/components/ui/Button'
import { cn } from '@/components/ui/cn'

type T = Dictionary['tamyr']
const SIDES: TamyrSide[] = ['stay', 'go']
const QUESTIONS = ['close', 'self', 'new', 'adult'] as const
type Question = (typeof QUESTIONS)[number]

// Choices live only on this phone (localStorage), never on the server.
const KEYS = { picked: 'tandau:tamyr:picked', feelings: 'tandau:tamyr:feelings', fav: 'tandau:tamyr:fav' }
const listeners = new Set<() => void>()
function subscribe(cb: () => void) {
  listeners.add(cb)
  window.addEventListener('storage', cb)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', cb)
  }
}
function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode or full storage: the choice still works until the page is closed.
  }
  listeners.forEach((l) => l())
}
function useStored<V>(key: string, fallback: V): [V, (v: V) => void] {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => '')
  let value = fallback
  try {
    if (raw) value = JSON.parse(raw) as V
  } catch {
    value = fallback
  }
  return [value, (v: V) => write(key, v)]
}

export function Tamyr({ t, titles, values, calcHref }: { t: T; titles: Record<TamyrSide, string>; values: Record<TamyrSide, SideValues>; calcHref: string }) {
  const [rawPicked, setPicked] = useStored<string[]>(KEYS.picked, [])
  const picked = normalizePicked(Array.isArray(rawPicked) ? rawPicked : [])
  const [feelings, setFeelings] = useStored<Partial<Record<Question, number>>>(KEYS.feelings, {})
  const [showSummary, setShowSummary] = useState(false)
  const [view, setView] = useState<'money' | 'feelings'>('money')
  const summary = preparedSummary(picked, values)

  const toggle = (c: Category) => {
    setPicked(picked.includes(c) ? picked.filter((p) => p !== c) : [...picked, c])
    setShowSummary(false)
  }
  const open = (next: 'money' | 'feelings') => {
    setView(next)
    requestAnimationFrame(() => document.getElementById(`tamyr-${next}`)?.scrollIntoView({ block: 'start' }))
  }

  return (
    <div className="space-y-8">
      {view === 'money' ? (
        <section id="tamyr-money" aria-labelledby="tamyr-tree" className="space-y-6">
          <h2 id="tamyr-tree" className="sr-only">
            {t.title}
          </h2>
          <Tree t={t} titles={titles} values={values} picked={picked} />

          <fieldset className="space-y-3">
            <legend className="text-title">{t.pickTitle}</legend>
            <p className="text-sm text-muted">{t.pickHint}</p>
            <div className="flex flex-wrap gap-2" data-testid="tamyr-categories">
              {CATEGORIES.map((c, i) => {
                const on = picked.includes(c)
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(c)}
                    style={{ '--i': i } as React.CSSProperties}
                    className={cn(
                      'rise-in pressable inline-flex min-h-11 items-center rounded-full border-2 px-4 text-sm font-semibold',
                      on ? 'border-ink bg-ink text-bg' : 'border-line bg-surface',
                    )}
                  >
                    {t.categories[c]}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <Button size="lg" onClick={() => setShowSummary(true)} data-testid="tamyr-summary-button">
              {t.analysisButton}
            </Button>
            <Button size="lg" variant="secondary" onClick={() => open('feelings')} data-testid="tamyr-feelings-button">
              {t.feelingsButton}
            </Button>
          </div>

          {showSummary ? <Summary t={t} titles={titles} summary={summary} /> : null}

          <a href={calcHref} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
            {t.toCalc}
          </a>
        </section>
      ) : (
        <Feelings t={t} titles={titles} answers={feelings} onAnswer={(q, a) => setFeelings({ ...feelings, [q]: a })} onBack={() => open('money')} />
      )}

      <Stories t={t} />
    </div>
  )
}

function RootLabels({ titles }: { titles: Record<TamyrSide, string> }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {SIDES.map((s) => (
        <p key={s} className={cn('rounded-2xl px-3 py-3 text-center font-display text-base font-bold leading-tight', s === 'stay' ? 'bg-stay text-on-stay' : 'bg-go text-on-go')} data-root={s}>
          {titles[s]}
        </p>
      ))}
    </div>
  )
}

/** Two roots split down the middle; each picked category grows one branch into both sides. */
function Tree({ t, titles, values, picked }: { t: T; titles: Record<TamyrSide, string>; values: Record<TamyrSide, SideValues>; picked: Category[] }) {
  return (
    <div className="tamyr" data-testid="tamyr-tree">
      <RootLabels titles={titles} />
      {picked.length === 0 ? (
        <p className="tamyr-trunk py-6 text-center text-sm text-muted">{t.emptyTree}</p>
      ) : (
        <ol className="tamyr-trunk">
          {picked.map((c, i) => (
            <li key={c} className="rise-in pt-5" style={{ '--i': i } as React.CSSProperties} data-branch={c}>
              <p className="tamyr-node mx-auto w-fit max-w-full rounded-full border border-line bg-bg px-3 py-1 text-center text-xs font-bold uppercase tracking-wide">{t.categories[c]}</p>
              <div className="tamyr-roots">
                {SIDES.map((s) => (
                  <div key={s} className={cn('rounded-2xl p-3 text-sm', s === 'stay' ? 'bg-stay-soft' : 'bg-go-soft')} data-side={s}>
                    {isDataCategory(c) ? (
                      <p className={cn('tabular-nums', values[s][c] ? 'font-bold' : 'text-muted')}>{values[s][c] ?? t.noData}</p>
                    ) : (
                      <p>{t.check[c][s]}</p>
                    )}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function Summary({ t, titles, summary }: { t: T; titles: Record<TamyrSide, string>; summary: ReturnType<typeof preparedSummary> }) {
  return (
    <section aria-labelledby="tamyr-summary" className="space-y-4" data-testid="tamyr-summary" aria-live="polite">
      <h2 id="tamyr-summary" className="text-title">
        {t.analysisTitle}
      </h2>
      {summary ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            {SIDES.map((s) => {
              const x = summary[s]
              return (
                <div key={s} className={cn('space-y-2 rounded-2xl p-3 text-sm', s === 'stay' ? 'bg-stay-soft' : 'bg-go-soft')} data-side={s}>
                  <p className={cn('font-bold', s === 'stay' ? 'text-stay' : 'text-go')}>{titles[s]}</p>
                  {x.total > 0 ? <p>{fill(t.analysisKnown, { known: x.known, total: x.total })}</p> : null}
                  {x.leftover.picked ? <p>{x.leftover.value ? fill(t.analysisLeftover, { amount: x.leftover.value }) : t.analysisNoLeftover}</p> : null}
                  {x.checks.length > 0 ? (
                    <>
                      <p className="font-semibold">{t.analysisChecks}</p>
                      <ul className="list-disc space-y-1 pl-4">
                        {x.checks.map((c) => (
                          <li key={c}>{t.check[c][s]}</li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </div>
              )
            })}
          </div>
          <p className="text-sm text-muted">{t.analysisNote}</p>
        </>
      ) : (
        <p>{t.analysisNone}</p>
      )}
    </section>
  )
}

function Feelings({
  t,
  titles,
  answers,
  onAnswer,
  onBack,
}: {
  t: T
  titles: Record<TamyrSide, string>
  answers: Partial<Record<Question, number>>
  onAnswer: (q: Question, a: number) => void
  onBack: () => void
}) {
  return (
    <section id="tamyr-feelings" aria-labelledby="tamyr-feelings-title" className="space-y-6" data-testid="tamyr-feelings">
      <header className="space-y-2">
        <h2 id="tamyr-feelings-title" className="text-title">
          {t.feelingsTitle}
        </h2>
        <p className="text-muted">{t.feelingsLead}</p>
      </header>
      <RootLabels titles={titles} />
      {/* The answers keep growing from the same trunk: each answered question splits into two roots. */}
      <ol className="tamyr-trunk space-y-2">
        {QUESTIONS.map((q, qi) => {
          const a = answers[q]
          return (
            <li key={q} className="pt-5">
              <fieldset className="space-y-3">
                <legend className="mx-auto block w-full rounded-2xl border border-line bg-bg px-3 py-2 text-center font-semibold" style={{ '--i': qi } as React.CSSProperties}>
                  {t.questions[q].q}
                </legend>
                <div className="flex flex-wrap justify-center gap-2">
                  {t.questions[q].a.map((label, i) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={a === i}
                      onClick={() => onAnswer(q, i)}
                      className={cn('pressable inline-flex min-h-11 items-center rounded-full border-2 px-4 text-sm font-semibold', a === i ? 'border-ink bg-ink text-bg' : 'border-line bg-surface')}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {a !== undefined && t.reflect[q][a] ? (
                  <div className="rise-in" aria-live="polite" data-answer={q}>
                    <p className="rounded-2xl bg-bg px-3 py-2 text-center">{t.reflect[q][a]}</p>
                    <div className="tamyr-roots">
                      {SIDES.map((s) => (
                        <p key={s} className={cn('rounded-2xl p-3 text-sm', s === 'stay' ? 'bg-stay-soft' : 'bg-go-soft')} data-side={s}>
                          <span className="sr-only">{titles[s]}: </span>
                          {t.sides[q][s]}
                        </p>
                      ))}
                    </div>
                  </div>
                ) : null}
              </fieldset>
            </li>
          )
        })}
      </ol>
      <Button variant="secondary" size="lg" onClick={onBack}>
        {t.backToMoney}
      </Button>
    </section>
  )
}

/** Room for the team's interview stories. Empty until real ones with consent are added to lib/tamyr/stories.ts. */
function Stories({ t }: { t: T }) {
  const [fav, setFav] = useStored<string[]>(KEYS.fav, [])
  const favs = Array.isArray(fav) ? fav : []
  return (
    <section aria-labelledby="tamyr-stories" className="space-y-3" data-testid="tamyr-stories">
      <h2 id="tamyr-stories" className="text-title">
        {t.storiesTitle}
      </h2>
      {STORIES.length === 0 ? (
        <p className="text-muted">{t.storiesEmpty}</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {STORIES.map((s) => {
            const on = favs.includes(s.id)
            return (
              <li key={s.id} className="space-y-2 py-4">
                <p className="text-eyebrow text-muted">
                  {s.place} · {t.tones[s.tone]}
                </p>
                <p>{s.text}</p>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFav(on ? favs.filter((id) => id !== s.id) : [...favs, s.id])}
                  className="pressable inline-flex min-h-11 items-center rounded-full border-2 border-line px-4 text-sm font-semibold"
                >
                  {on ? t.saved : t.save}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
