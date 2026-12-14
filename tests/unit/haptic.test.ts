import { afterEach, describe, expect, it, vi } from 'vitest'
import { haptic } from '@/lib/client/haptic'

function setup(opts: { vibrate?: boolean; reduced?: boolean; throws?: boolean }) {
  const vibrate = vi.fn(() => {
    if (opts.throws) throw new Error('blocked')
    return true
  })
  vi.stubGlobal('navigator', opts.vibrate === false ? {} : { vibrate })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: Boolean(opts.reduced) && q.includes('reduce') }))
  return vibrate
}

afterEach(() => vi.unstubAllGlobals())

describe('haptic', () => {
  it('vibrates 10 ms when supported and motion is allowed', () => {
    const vibrate = setup({})
    expect(haptic()).toBe(true)
    expect(vibrate).toHaveBeenCalledWith(10)
  })

  it('stays silent under prefers-reduced-motion', () => {
    const vibrate = setup({ reduced: true })
    expect(haptic()).toBe(false)
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('stays silent without the Vibration API and never throws', () => {
    setup({ vibrate: false })
    expect(haptic()).toBe(false)
    setup({ throws: true })
    expect(haptic()).toBe(false)
  })
})
