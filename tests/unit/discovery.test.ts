import { describe, expect, it } from 'vitest'
import { buildDiscovery, MAP_H, MAP_W } from '@/lib/discovery'

const org = (id: string, lat: number | null, lng: number | null) => ({ id, name: id, lat, lng, openSlots: 1, isDemo: false })

describe('buildDiscovery', () => {
  it('opens only places from held meetings and counts them', () => {
    const r = buildDiscovery([org('a', 50.05, 72.95), org('b', 50.07, 72.99), org('c', 50.06, 73.02)], ['b'])
    expect(r.total).toBe(3)
    expect(r.opened).toBe(1)
    expect(r.points.find((p) => p.id === 'b')!.opened).toBe(true)
    expect(r.points.find((p) => p.id === 'a')!.opened).toBe(false)
  })

  it('keeps every point on the board, north up', () => {
    const r = buildDiscovery([org('south', 50.0, 73.0), org('north', 50.1, 73.0), org('east', 50.05, 73.1)], [])
    for (const p of r.points) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(MAP_W)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeLessThanOrEqual(MAP_H)
    }
    const y = (id: string) => r.points.find((p) => p.id === id)!.y
    expect(y('north')).toBeLessThan(y('south'))
  })

  it('leaves out places without coordinates and works on an empty catalog', () => {
    expect(buildDiscovery([org('x', null, null)], ['x'])).toEqual({ points: [], opened: 0, total: 0 })
    expect(buildDiscovery([], [])).toEqual({ points: [], opened: 0, total: 0 })
  })

  it('a single place sits inside the board', () => {
    const [p] = buildDiscovery([org('one', 50.06, 72.96)], []).points
    expect(p!.x).toBeGreaterThan(0)
    expect(p!.y).toBeGreaterThan(0)
  })
})
