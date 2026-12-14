/**
 * A short tap of the phone's vibration motor after a key action succeeded (booking sent, conditions saved).
 * Silent where the browser has no Vibration API (iOS Safari, desktop) and when the person asked the system
 * for reduced motion: vibration is motion too. Never throws: feedback must not break the action itself.
 */
export function haptic(ms = 10): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    return navigator.vibrate(ms)
  } catch {
    return false
  }
}
