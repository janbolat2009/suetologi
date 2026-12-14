/**
 * One look for every select and multi-line field, matching TextField: same radius, 2px border,
 * accent border on focus, ≥ 48px tall. New screens use these instead of their own class strings.
 */
export const selectClass =
  'block min-h-12 w-full rounded-[var(--radius-field)] border-2 border-line bg-surface px-3 font-semibold focus:border-accent'
export const textareaClass = 'block w-full rounded-[var(--radius-field)] border-2 border-line bg-surface px-3 py-2 focus:border-accent'
