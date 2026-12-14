'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { CONDITION_IDS, DEFAULT_SALARY, SALARY_STEPS, type ChosenCondition, type ConditionId, type Importance } from '@/lib/match/types'
import { apiErrorText } from '@/lib/client/api-error'
import { haptic } from '@/lib/client/haptic'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { cn } from '@/components/ui/cn'

type Strings = Pick<Dictionary, 'conditions' | 'errors'>
const LEVELS: Importance[] = [1, 2, 3]

/** Each condition: tap how important it is; tap the same level again to take it off. */
export function ConditionsForm({
  locale,
  t,
  fields,
  initial,
}: {
  locale: 'kk' | 'ru'
  t: Strings
  fields: string
  initial: ChosenCondition[]
}) {
  const router = useRouter()
  const [chosen, setChosen] = useState<Map<ConditionId, ChosenCondition>>(() => new Map(initial.map((c) => [c.id, c])))
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Space as thousands separator in both languages (browsers format kk-KZ inconsistently).
  const money = new Intl.NumberFormat('ru-RU')

  function setLevel(id: ConditionId, importance: Importance) {
    setError(null)
    setChosen((prev) => {
      const next = new Map(prev)
      const current = next.get(id)
      if (current?.importance === importance) next.delete(id)
      else next.set(id, { id, importance, ...(id === 'salary_from' ? { param: current?.param ?? DEFAULT_SALARY } : {}) })
      return next
    })
  }

  function setSalary(param: number) {
    setChosen((prev) => {
      const next = new Map(prev)
      next.set('salary_from', { id: 'salary_from', importance: prev.get('salary_from')?.importance ?? 2, param })
      return next
    })
  }

  async function submit() {
    if (chosen.size === 0) return setError(t.conditions.pickOne)
    setSending(true)
    setError(null)
    try {
      const conditions = CONDITION_IDS.filter((id) => chosen.has(id)).map((id) => chosen.get(id)!)
      const res = await fetch('/api/conditions', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ conditions }),
      })
      if (res.ok) {
        haptic()
        return router.push(`/${locale}/result`)
      }
      setError(apiErrorText(await res.json().catch(() => null), t.errors))
    } catch {
      setError(navigator.onLine ? t.errors.internal : t.errors.offline)
    }
    setSending(false)
  }

  return (
    <div className="space-y-6">
      <ul className="divide-y divide-line border-y border-line">
        {CONDITION_IDS.map((id, i) => {
          const item = t.conditions.items[id]
          const current = chosen.get(id)
          return (
            <li key={id} className="rise-in space-y-3 py-4" style={{ ['--i' as string]: i }} data-testid={`condition-${id}`}>
              <div>
                <p className="font-display text-lg font-semibold leading-snug">{item.title}</p>
                <p className="text-sm text-muted">{fill(item.hint, { fields })}</p>
              </div>
              <div role="group" aria-label={fill(t.conditions.importanceLabel, { title: item.title })} className="grid grid-cols-3 gap-2">
                {LEVELS.map((level) => {
                  const on = current?.importance === level
                  return (
                    <button
                      key={level}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setLevel(id, level)}
                      className={cn(
                        'pressable min-h-11 rounded-full border-2 px-2 text-sm font-semibold',
                        on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface',
                      )}
                    >
                      {t.conditions.importance[String(level) as '1' | '2' | '3']}
                    </button>
                  )
                })}
              </div>
              {id === 'salary_from' && current ? (
                <div role="radiogroup" aria-label={t.conditions.salaryLabel} className="flex flex-wrap gap-2">
                  {SALARY_STEPS.map((amount) => {
                    const on = (current.param ?? DEFAULT_SALARY) === amount
                    return (
                      <button
                        key={amount}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setSalary(amount)}
                        className={cn(
                          'pressable min-h-11 rounded-full border-2 px-3 text-sm font-semibold tabular-nums',
                          on ? 'border-stay bg-stay-soft' : 'border-line bg-surface',
                        )}
                      >
                        {money.format(amount)} ₸
                      </button>
                    )
                  })}
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
      <div className="sticky bottom-3 space-y-3 rounded-card border border-line bg-bg py-2 px-1">
        <p className="text-sm font-semibold text-muted" aria-live="polite">
          {fill(t.conditions.selected, { n: chosen.size, total: CONDITION_IDS.length })}
        </p>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button size="lg" className="w-full sm:w-auto" onClick={submit} loading={sending}>
          {t.conditions.submit}
        </Button>
      </div>
    </div>
  )
}
