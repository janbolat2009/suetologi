'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Dictionary } from '@/i18n/dictionaries'
import { fill } from '@/i18n/format'
import { BASELINE_ANSWERS, GRADE_BANDS, INTERESTS, MAX_INTERESTS, type Interest } from '@/lib/catalog/interests'
import { Button, LinkButton } from '@/components/ui/Button'
import { ChipGroup } from '@/components/ui/ChipGroup'
import { ChoiceGroup } from '@/components/ui/ChoiceGroup'
import { Notice } from '@/components/ui/Notice'
import { Pass } from '@/components/ui/Pass'
import { apiErrorText } from '@/lib/client/api-error'
import { StepProgress } from '@/components/ui/StepProgress'

type Strings = Pick<Dictionary, 'onboarding' | 'interests' | 'code' | 'common' | 'errors'>

const TOTAL = 3

/** Animates a state change with the View Transitions API where the browser has it. */
function transition(update: () => void) {
  const calm =
    window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-lite')
  if (!document.startViewTransition || calm) return update()
  document.startViewTransition(() => flushSync(update))
}

export function OnboardingStepper({ locale, t, continueHref }: { locale: 'kk' | 'ru'; t: Strings; continueHref: string }) {
  const [step, setStep] = useState(1)
  const [grade, setGrade] = useState<(typeof GRADE_BANDS)[number] | null>(null)
  const [interests, setInterests] = useState<Interest[]>([])
  const [baseline, setBaseline] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const first = useRef(true)

  // Move focus to the new question so screen readers and keyboards follow the step.
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    document.getElementById(code ? 'code-title' : `step-${step}-legend`)?.focus()
  }, [step, code])

  const canGoOn = (step === 1 && grade) || (step === 2 && interests.length > 0) || (step === 3 && baseline !== null)

  async function submit() {
    setSending(true)
    setError(null)
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lang: locale, gradeBand: grade, interests, baselineContacts: Number(baseline) }),
      })
      const body = await res.json().catch(() => null)
      if (res.status === 201 && body?.recoveryCode) {
        transition(() => setCode(body.recoveryCode))
        return
      }
      setError(apiErrorText(body, t.errors))
    } catch {
      setError(navigator.onLine ? t.errors.internal : t.errors.offline)
    } finally {
      setSending(false)
    }
  }

  if (code) {
    return (
      <div className="space-y-6">
        <h1 id="code-title" tabIndex={-1} className="text-display outline-none">
          {t.code.title}
        </h1>
        <Pass
          stub={
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(code)
                    setCopied(true)
                  } catch {
                    setCopied(false)
                  }
                }}
              >
                {copied ? t.code.copied : t.code.copy}
              </Button>
              <span className="text-sm text-muted" aria-live="polite">
                {t.code.tip}
              </span>
            </div>
          }
        >
          <p
            data-testid="recovery-code"
            className="font-display whitespace-nowrap text-[clamp(1.6rem,8.5vw,3rem)] font-bold tracking-[0.1em] text-accent"
          >
            {code}
          </p>
        </Pass>
        <p className="text-muted">{t.code.text}</p>
        <LinkButton href={continueHref} size="lg" className="w-full sm:w-auto">
          {t.code.continue}
        </LinkButton>
      </div>
    )
  }

  const go = (to: number) => transition(() => setStep(to))

  return (
    <form
      className="space-y-7"
      onSubmit={(event) => {
        event.preventDefault()
        if (!canGoOn || sending) return
        if (step < TOTAL) go(step + 1)
        else void submit()
      }}
    >
      <StepProgress step={step} total={TOTAL} label={fill(t.onboarding.progress, { n: step, total: TOTAL })} />

      {step === 1 ? (
        <ChoiceGroup
          name="grade"
          legendId="step-1-legend"
          legend={t.onboarding.grade.title}
          options={GRADE_BANDS.map((g) => ({ value: g, label: t.onboarding.grade.options[g] }))}
          value={grade}
          onChange={setGrade}
        />
      ) : null}

      {step === 2 ? (
        <ChipGroup
          name="interests"
          legendId="step-2-legend"
          legend={t.onboarding.interestsStep.title}
          hint={t.onboarding.interestsStep.hint}
          options={INTERESTS.map((i) => ({ value: i, label: t.interests[i] }))}
          values={interests}
          max={MAX_INTERESTS}
          counterText={fill(t.onboarding.interestsStep.counter, { n: interests.length, max: MAX_INTERESTS })}
          maxText={t.onboarding.interestsStep.max}
          onChange={setInterests}
        />
      ) : null}

      {step === 3 ? (
        <ChoiceGroup
          name="baseline"
          legendId="step-3-legend"
          legend={t.onboarding.baseline.title}
          hint={t.onboarding.baseline.hint}
          options={BASELINE_ANSWERS.map((n) => ({ value: String(n), label: t.onboarding.baseline.options[String(n) as '0'] }))}
          value={baseline}
          onChange={setBaseline}
        />
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={!canGoOn} loading={sending}>
          {step < TOTAL ? t.common.next : t.onboarding.submit}
        </Button>
        {step > 1 ? (
          <Button type="button" variant="ghost" size="lg" onClick={() => go(step - 1)}>
            {t.common.back}
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-muted">{t.onboarding.privacy}</p>
      <p>
        <Link href={`/${locale}/restore`} className="font-semibold text-accent underline underline-offset-4">
          {t.onboarding.haveCode}
        </Link>
      </p>
    </form>
  )
}
