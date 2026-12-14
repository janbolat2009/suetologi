import { MAP_H, MAP_W, type DiscoveryPoint } from '@/lib/discovery'
import './discovery.css'

/*
 * The city under fog. Pure SVG and CSS: no tiles, no script, so it draws on a cheap phone and
 * offline. Opened places burn a soft hole in the fog (one after another); locked places show
 * through as "?" so you can see there is something to find. Motion is off for
 * prefers-reduced-motion. Styles live in discovery.css: the CSP blocks inline styles.
 */
const HOLE = 52

export function DiscoveryMap({ points, label, openedLabel, lockedLabel }: { points: DiscoveryPoint[]; label: string; openedLabel: string; lockedLabel: string }) {
  const opened = points.filter((p) => p.opened)
  return (
    <figure className="overflow-hidden rounded-3xl border border-line" data-testid="discover-map">
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="img" aria-label={label} className="block h-auto w-full bg-surface-2">
        <defs>
          <pattern id="dm-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M24 0H0V24" fill="none" className="stroke-line" strokeWidth="1" />
          </pattern>
          <radialGradient id="dm-soft">
            <stop offset="0" stopColor="#000" />
            <stop offset=".55" stopColor="#000" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
          <mask id="dm-mask">
            <rect x="-20" y="-20" width={MAP_W + 40} height={MAP_H + 40} fill="#fff" />
            {opened.map((p, i) => (
              <circle key={p.id} className={`dm-hole dm-d${Math.min(i + 1, 8)}`} cx={p.x} cy={p.y} r={HOLE} fill="url(#dm-soft)" />
            ))}
          </mask>
        </defs>

        {/* The city: a street grid and a few main roads, drawn, not a real map. */}
        <rect width={MAP_W} height={MAP_H} fill="url(#dm-grid)" />
        <path d={`M0 ${MAP_H * 0.62} C ${MAP_W * 0.3} ${MAP_H * 0.55}, ${MAP_W * 0.6} ${MAP_H * 0.72}, ${MAP_W} ${MAP_H * 0.64}`} fill="none" className="stroke-go-soft" strokeWidth="10" strokeLinecap="round" />
        <path d={`M${MAP_W * 0.18} 0 L${MAP_W * 0.34} ${MAP_H}`} fill="none" className="stroke-line" strokeWidth="6" />
        <path d={`M0 ${MAP_H * 0.3} L${MAP_W} ${MAP_H * 0.22}`} fill="none" className="stroke-line" strokeWidth="6" />

        {opened.map((p) => (
          <g key={p.id}>
            <circle cx={p.x} cy={p.y} r="10" fill="none" className="dm-ring stroke-stay" strokeWidth="3" />
            <circle cx={p.x} cy={p.y} r="8" className="fill-stay" stroke="#fff" strokeWidth="3">
              <title>{`${p.name}: ${openedLabel}`}</title>
            </circle>
          </g>
        ))}

        {/* Fog over everything except the opened places. */}
        <g mask="url(#dm-mask)">
          <rect className="dm-fog" x="-20" y="-20" width={MAP_W + 40} height={MAP_H + 40} fill="#15181b" opacity=".9" />
        </g>

        {points
          .filter((p) => !p.opened)
          .map((p, i) => (
            <g key={p.id} className={`dm-lock dm-d${(i % 8) + 1}`}>
              <circle cx={p.x} cy={p.y} r="11" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2" strokeDasharray="4 3" />
              <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">
                ?
              </text>
              <title>{`${p.name}: ${lockedLabel}`}</title>
            </g>
          ))}
      </svg>
    </figure>
  )
}
