'use client'

import { useRef, useState, type FormEvent } from 'react'
import type { Dictionary } from '@/i18n/dictionaries'
import { INTERESTS } from '@/lib/catalog/interests'
import { DEMAND_TIMES } from '@/lib/opportunity-demand'
import { OPP_KINDS } from '@/lib/catalog/opportunities'
import { send, uuid } from '@/lib/client/send'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'

type Strings = Pick<Dictionary, 'demand' | 'interests' | 'kinds' | 'errors'>
const selectClass = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3 py-2'

export function DemandForm({ t }: { t: Strings }) {
  const requestId = useRef<string | null>(null)
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState<'test' | 'real' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    requestId.current ??= uuid()
    setPending(true)
    setError(null)
    const { data, error } = await send('/api/opportunity-demand', 'POST', {
      requestId: requestId.current,
      interest: values.get('interest'),
      kind: values.get('kind'),
      timePreference: values.get('timePreference'),
    }, t.errors)
    if (data?.ok) setSaved(data.test ? 'test' : 'real')
    setError(error)
    setPending(false)
  }

  return (
    <section aria-labelledby="demand-title" className="space-y-3" data-testid="opportunity-demand">
      <h2 id="demand-title" className="text-title">{t.demand.title}</h2>
      {saved ? <Notice tone="success">{saved === 'test' ? t.demand.testSaved : t.demand.saved}</Notice> : (
        <>
          <p className="text-muted">{t.demand.lead}</p>
          <form onSubmit={submit} className="space-y-3">
            <label className="block space-y-1">
              <span className="block font-semibold">{t.demand.interest}</span>
              <select className={selectClass} name="interest" required defaultValue="">
                <option value="" disabled>{t.demand.choose}</option>
                {INTERESTS.map((interest) => <option key={interest} value={interest}>{t.interests[interest]}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="block font-semibold">{t.demand.kind}</span>
              <select className={selectClass} name="kind" required defaultValue="">
                <option value="" disabled>{t.demand.choose}</option>
                {OPP_KINDS.map((kind) => <option key={kind} value={kind}>{t.kinds[kind]}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="block font-semibold">{t.demand.time}</span>
              <select className={selectClass} name="timePreference" defaultValue="any">
                {DEMAND_TIMES.map((time) => <option key={time} value={time}>{t.demand.times[time]}</option>)}
              </select>
            </label>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Button type="submit" loading={pending}>{t.demand.submit}</Button>
          </form>
        </>
      )}
    </section>
  )
}
