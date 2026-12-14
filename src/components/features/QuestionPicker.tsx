'use client'

import { useState } from 'react'
import type { Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { send } from '@/lib/client/send'
import { MAX_QUESTIONS } from '@/lib/booking/questions'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'

type Option = { id: string; text: string }

/**
 * Up to 3 ready questions for the meeting. The organizer sees them in the cabinet before the
 * meeting; the student keeps them here as a cheat sheet. No free text.
 */
export function QuestionPicker({
  bookingId,
  options,
  picked,
  editable,
  t,
}: {
  bookingId: string
  options: Option[]
  picked: string[]
  editable: boolean
  t: Pick<Dictionary, 'questions' | 'errors'>
}) {
  const [chosen, setChosen] = useState<string[]>(picked)
  const [saved, setSaved] = useState<string[]>(picked)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (options.length === 0) return null
  const dirty = chosen.join() !== saved.join()

  function toggle(id: string) {
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < MAX_QUESTIONS ? [...c, id] : c))
  }

  async function save() {
    setBusy(true)
    setError(null)
    const { data, error } = await send(`/api/bookings/${bookingId}/questions`, 'PUT', { questionIds: chosen }, t.errors)
    setBusy(false)
    if (error) return setError(error)
    setSaved(data.questionIds)
  }

  const cheat = options.filter((o) => saved.includes(o.id))
  return (
    <section aria-labelledby="questions" className="space-y-3" data-testid="questions">
      <h2 id="questions" className="text-title">
        {t.questions.title}
      </h2>
      {editable ? (
        <>
          <p className="text-muted">{fill(t.questions.lead, { n: MAX_QUESTIONS })}</p>
          <fieldset className="space-y-2">
            <legend className="sr-only">{t.questions.title}</legend>
            {options.map((o) => (
              <label key={o.id} className="flex min-h-11 items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 size-5"
                  checked={chosen.includes(o.id)}
                  disabled={!chosen.includes(o.id) && chosen.length >= MAX_QUESTIONS}
                  onChange={() => toggle(o.id)}
                  data-testid="question-option"
                />
                <span>{o.text}</span>
              </label>
            ))}
          </fieldset>
          <Button type="button" onClick={save} loading={busy} disabled={!dirty} data-testid="questions-save">
            {t.questions.save}
          </Button>
          {error ? <Notice tone="error">{error}</Notice> : null}
        </>
      ) : null}
      {cheat.length ? (
        <div className="rounded-xl bg-surface-2 p-3" data-testid="questions-cheat">
          <p className="font-semibold">{t.questions.cheatTitle}</p>
          <ol className="list-decimal space-y-1 pl-5">
            {cheat.map((o) => (
              <li key={o.id}>{o.text}</li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  )
}
