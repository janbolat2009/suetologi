/**
 * «Тамыр»: two roots (stay / go) and the branches a student picks.
 *
 * The summary here is prepared, not generated: it only counts and repeats what the branches already show,
 * and never says which way to go. This function is the one place to swap for a model later; whatever
 * replaces it must keep the same contract: same input, a summary per side, no verdict, no number without a source.
 */
export const DATA_CATEGORIES = ['salary', 'start', 'rent', 'food', 'transport', 'costs', 'leftover'] as const
export const CHECK_CATEGORIES = ['career', 'study', 'people', 'mentor', 'tryWork'] as const
export const CATEGORIES = [...DATA_CATEGORIES, ...CHECK_CATEGORIES] as const

export type DataCategory = (typeof DATA_CATEGORIES)[number]
export type CheckCategory = (typeof CHECK_CATEGORIES)[number]
export type Category = (typeof CATEGORIES)[number]
export type TamyrSide = 'stay' | 'go'

/** Formatted values for one side; null means the team has no checked figure. */
export type SideValues = Record<DataCategory, string | null>

export type SideSummary = {
  /** Data categories picked, and how many of them have a figure on this side. */
  known: number
  total: number
  /** The «leftover» branch, if picked: its formatted value or null when unknown. */
  leftover: { picked: boolean; value: string | null }
  /** Check-it-yourself categories picked, in the fixed order. */
  checks: CheckCategory[]
}

export const isDataCategory = (c: Category): c is DataCategory => (DATA_CATEGORIES as readonly string[]).includes(c)

/** Keeps only known categories, in the fixed order, without duplicates. */
export function normalizePicked(picked: readonly string[]): Category[] {
  return CATEGORIES.filter((c) => picked.includes(c))
}

export function preparedSummary(picked: readonly string[], values: Record<TamyrSide, SideValues>): Record<TamyrSide, SideSummary> | null {
  const cats = normalizePicked(picked)
  if (cats.length === 0) return null
  const data = cats.filter(isDataCategory)
  const checks = cats.filter((c): c is CheckCategory => !isDataCategory(c))
  const side = (s: TamyrSide): SideSummary => ({
    known: data.filter((c) => values[s][c] !== null).length,
    total: data.length,
    leftover: { picked: data.includes('leftover'), value: values[s].leftover },
    checks,
  })
  return { stay: side('stay'), go: side('go') }
}
