/**
 * "Discovery map": the city is under fog, and a place opens only after a real meeting there
 * (a booking the organization marked as held). Reading a card opens nothing. No points, no
 * ranks: just which places of the city you have actually been to.
 */

export type DiscoveryOrg = { id: string; name: string; lat: number | null; lng: number | null; openSlots: number; isDemo: boolean }

export type DiscoveryPoint = { id: string; name: string; x: number; y: number; opened: boolean; openSlots: number; isDemo: boolean }

export const MAP_W = 360
export const MAP_H = 440
const PAD = 40

/**
 * Puts organizations with coordinates on a MAP_W×MAP_H board (north up, longitude scaled by
 * cos(latitude) so distances look right). Organizations without coordinates are left out.
 */
export function buildDiscovery(orgs: DiscoveryOrg[], openedIds: Iterable<string>): { points: DiscoveryPoint[]; opened: number; total: number } {
  const opened = new Set(openedIds)
  const placed = orgs.filter((o): o is DiscoveryOrg & { lat: number; lng: number } => o.lat !== null && o.lng !== null)
  if (placed.length === 0) return { points: [], opened: 0, total: 0 }
  const lats = placed.map((o) => o.lat)
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2
  const k = Math.cos((midLat * Math.PI) / 180)
  const xs = placed.map((o) => o.lng * k)
  const ys = placed.map((o) => -o.lat)
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // One scale for both axes; a single place (or all in one spot) sits in the middle.
  const span = Math.max(maxX - minX, maxY - minY) || 1
  const scale = Math.min(MAP_W - 2 * PAD, MAP_H - 2 * PAD) / span
  const offX = (MAP_W - (maxX - minX) * scale) / 2
  const offY = (MAP_H - (maxY - minY) * scale) / 2
  const points = placed.map((o, i) => ({
    id: o.id,
    name: o.name,
    x: Math.round((offX + (xs[i]! - minX) * scale) * 10) / 10,
    y: Math.round((offY + (ys[i]! - minY) * scale) * 10) / 10,
    opened: opened.has(o.id),
    openSlots: o.openSlots,
    isDemo: o.isDemo,
  }))
  return { points, opened: points.filter((p) => p.opened).length, total: points.length }
}
