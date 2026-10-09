import type { ReactNode } from 'react'
import { bikePhoto, slotPhoto } from '../data/photos'

/**
 * Illustrated stand-ins for the hero photography in the design.
 * Drop real photos into /public/images/<slot>.jpg and they replace the illustration automatically.
 */
const PHOTO_CLASS: Partial<Record<string, string>> = {
  'hero-home': 'object-[center_12%]',
  'hero-sunset': '-scale-x-100 object-[center_82%]',
  'hero-explore': 'object-[center_62%]',
  'hero-bikes': 'object-[center_72%]',
  login: 'object-[18%_center]',
}
export type Slot = 'hero-home' | 'hero-sunset' | 'hero-explore' | 'hero-bikes' | 'sidebar-art' | 'sidebar-art-dark' | 'sidebar-promo' | 'sidebar-promo-dark' | 'login'

type Tone = 'sunset' | 'dusk' | 'forest'
const PALETTE: Record<Tone, { sky: [string, string, string]; sun: string; far: string; mid: string; lake: string; near: string; ground: string }> = {
  sunset: { sky: ['#51628a', '#e79a68', '#ffdcae'], sun: '#fff1c9', far: '#6a5a74', mid: '#3f3a4d', lake: '#e7a67d', near: '#1d2418', ground: '#0e110c' },
  dusk: { sky: ['#1d2540', '#7b5e86', '#f0a67a'], sun: '#ffe2b8', far: '#4b4668', mid: '#2c2a44', lake: '#a1799a', near: '#171b25', ground: '#0c0e14' },
  forest: { sky: ['#324a58', '#7fa592', '#e6e0b8'], sun: '#fffbe0', far: '#4f6f69', mid: '#2e4a46', lake: '#9cc1b5', near: '#16251c', ground: '#0c140f' },
}

/** Side-view motorcycle (+ optional rider) in a 200×160 box. */
export function Moto({ rider = true, color = '#0b0d10' }: { rider?: boolean; color?: string }) {
  return (
    <g fill={color} stroke={color} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="40" cy="120" r="30" fill="none" strokeWidth="8" />
      <circle cx="152" cy="120" r="30" fill="none" strokeWidth="8" />
      <circle cx="40" cy="120" r="6" />
      <circle cx="152" cy="120" r="6" />
      <path d="M40 120 L74 88 L118 86 L152 120" fill="none" strokeWidth="9" />
      <path d="M120 84 L146 112" fill="none" strokeWidth="8" />
      <path d="M78 84 Q100 62 128 72 L124 90 L82 94Z" strokeWidth="2" />
      <path d="M44 88 Q62 78 82 84 L80 94 L42 96Z" strokeWidth="2" />
      <path d="M124 70 L136 62" fill="none" strokeWidth="6" />
      <path d="M96 100 L118 112 L112 124 L90 112Z" strokeWidth="2" />
      {rider && (
        <>
          <path d="M60 86 Q72 42 108 54 L120 66 L102 74 Q90 66 80 90Z" strokeWidth="3" />
          <circle cx="112" cy="40" r="15" />
          <path d="M104 58 L130 66" fill="none" strokeWidth="8" />
          <path d="M66 88 L96 102 L88 122" fill="none" strokeWidth="10" />
        </>
      )}
    </g>
  )
}

interface SceneProps {
  slot?: Slot
  tone?: Tone
  rider?: boolean
  riderSide?: 'left' | 'right'
  riderX?: number
  riderScale?: number
  milestone?: boolean
  shade?: 'left' | 'bottom' | 'none'
  className?: string
  children?: ReactNode
}

export function Scene({ slot, tone = 'sunset', rider = true, riderSide = 'right', riderX, riderScale = 1.25, milestone = false, shade = 'left', className = '', children }: SceneProps) {
  const photo = slot ? slotPhoto(slot) : undefined
  const p = PALETTE[tone]
  const id = `sc-${tone}`
  const rx = riderX ?? (riderSide === 'right' ? 800 : 140)
  return (
    <div className={`relative isolate overflow-hidden ${className}`}>
      <svg className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <defs>
          <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={p.sky[0]} />
            <stop offset=".6" stopColor={p.sky[1]} />
            <stop offset="1" stopColor={p.sky[2]} />
          </linearGradient>
          <radialGradient id={`${id}-sun`}>
            <stop offset="0" stopColor={p.sun} stopOpacity="1" />
            <stop offset=".25" stopColor={p.sun} stopOpacity=".7" />
            <stop offset="1" stopColor={p.sun} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1200" height="420" fill={`url(#${id}-sky)`} />
        <ellipse cx="420" cy="236" rx="220" ry="150" fill={`url(#${id}-sun)`} />
        <path d="M0 250 L90 218 L190 240 L310 196 L420 238 L540 204 L660 246 L790 206 L920 240 L1050 212 L1200 238 L1200 420 L0 420Z" fill={p.far} opacity=".85" />
        <path d="M250 300 Q480 286 700 304 L780 330 Q500 346 220 332Z" fill={p.lake} opacity=".9" />
        <path d="M0 290 L110 262 L240 292 L360 262 L470 296 L560 280 L700 300 L840 270 L980 300 L1100 276 L1200 296 L1200 420 L0 420Z" fill={p.mid} opacity=".9" />
        <path d="M0 420 L0 312 Q130 280 250 330 L380 420Z" fill={p.near} />
        <path d="M640 420 L760 350 Q930 296 1200 330 L1200 420Z" fill={p.near} />
        <path d="M0 392 H1200 V420 H0Z" fill={p.ground} />
        {milestone && (
          <g transform="translate(1085 288) scale(.9)">
            <path d="M0 70 V28 Q0 4 28 4 Q56 4 56 28 V70Z" fill="#d9d2c6" />
            <text x="28" y="26" textAnchor="middle" fontSize="7" fontWeight="800" fill="#4a4a4a">GOOD</text>
            <text x="28" y="35" textAnchor="middle" fontSize="7" fontWeight="800" fill="#4a4a4a">RIDES</text>
            <text x="28" y="44" textAnchor="middle" fontSize="7" fontWeight="800" fill="#4a4a4a">BETTER</text>
            <text x="28" y="53" textAnchor="middle" fontSize="7" fontWeight="800" fill="#4a4a4a">PEOPLE</text>
          </g>
        )}
        <g transform={`translate(${rx} ${388 - 160 * riderScale}) scale(${riderScale})`}>
          <Moto rider={rider} />
        </g>
      </svg>
      {photo && slot && <img src={photo} alt="" className={`absolute inset-0 -z-10 h-full w-full object-cover ${PHOTO_CLASS[slot] ?? ''}`} />}
      {shade === 'left' && <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-black/50 via-black/10 to-transparent" />}
      {shade === 'bottom' && <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />}
      {children}
    </div>
  )
}

/**
 * Left-panel picture shown under "Create post".
 * Light chrome: the supplied promo photo (its own "Good Rides, Better People" lettering is part of the image).
 * Dark chrome: the night-sky rider photo with the same tagline drawn as live text in the app's script font and accent
 * colours, so it stays sharp at any size and follows the theme tokens. Falls back to SidebarArt if a file is missing.
 */
export function SidebarPromo({ dark }: { dark?: boolean }) {
  const photo = slotPhoto(dark ? 'sidebar-promo-dark' : 'sidebar-promo')
  if (!photo) return <SidebarArt dark={dark} />
  if (!dark) {
    return (
      <img
        src={photo}
        alt="Good Rides, Better People — a rider with a motorcycle looking at snowy mountains"
        width={600}
        height={600}
        loading="lazy"
        decoding="async"
        className="block aspect-square w-full rounded-xl object-cover shadow-sm"
      />
    )
  }
  return (
    <figure className="relative isolate aspect-square w-full overflow-hidden rounded-xl shadow-sm">
      <img src={photo} alt="" width={600} height={600} loading="lazy" decoding="async" className="absolute inset-0 -z-10 h-full w-full object-cover" />
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-1/2 bg-gradient-to-b from-black/45 to-transparent" />
      <figcaption className="font-script px-3 pt-4 text-center leading-[1.02] [text-shadow:0_2px_10px_rgb(0_0_0/0.65)]">
        <span className="block -rotate-3 text-[25px] text-white">Good Rides,</span>
        <span className="block -rotate-3 text-[27px] text-accent-2">Better People</span>
        <span className="mx-auto mt-1 block h-[3px] w-24 -rotate-3 rounded-full bg-accent" aria-hidden />
      </figcaption>
    </figure>
  )
}

/** Tall sidebar illustration: winding road into the hills, with a script tagline. */
export function SidebarArt({ dark }: { dark?: boolean }) {
  const slot: Slot = dark ? 'sidebar-art-dark' : 'sidebar-art'
  const photo = slotPhoto(slot)
  return (
    <div className="relative isolate h-56 overflow-hidden">
      <svg className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 220 230" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <defs>
          <linearGradient id="sa-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={dark ? '#1a2b45' : '#dfe6ec'} />
            <stop offset="1" stopColor={dark ? '#c89367' : '#f4e8d8'} />
          </linearGradient>
        </defs>
        <rect width="220" height="230" fill="url(#sa-sky)" />
        <path d="M0 120 L40 86 L74 112 L118 70 L170 116 L220 90 V230 H0Z" fill={dark ? '#34425d' : '#9aa7a6'} opacity=".8" />
        <path d="M0 150 L50 120 L96 146 L150 112 L220 150 V230 H0Z" fill={dark ? '#1f2d27' : '#6f8574'} />
        <path d="M0 230 L0 176 Q60 160 96 190 L130 230Z" fill={dark ? '#0f1713' : '#4d6354'} />
        <path d="M82 230 C100 208 120 196 106 174 C98 160 126 152 122 136" fill="none" stroke={dark ? '#58534e' : '#a59d90'} strokeWidth="26" strokeLinecap="round" />
        <path d="M82 230 C100 208 120 196 106 174 C98 160 126 152 122 136" fill="none" stroke={dark ? '#cbb89f' : '#fff'} strokeWidth="1.5" strokeDasharray="6 6" strokeLinecap="round" opacity=".7" />
        {dark && (
          <g transform="translate(112 168) scale(.27)">
            <Moto rider />
          </g>
        )}
      </svg>
      {photo && <img src={photo} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />}
      {dark ? (
        <div className="absolute inset-x-0 bottom-3 text-center text-[8px] font-semibold tracking-[.2em] text-white/70">LIFE IS BETTER<br />ON TWO WHEELS</div>
      ) : (
        <div className="font-script absolute left-4 top-6 -rotate-12 text-[22px] leading-[1.05] text-[#3a2a1c]">
          Good<br />Rides<br />Better<br />People
          <div className="mt-0.5 h-0.5 w-14 rounded bg-accent" />
        </div>
      )}
    </div>
  )
}

const BRAND: Record<string, [string, string]> = {
  'Royal Enfield': ['#1b1b1b', '#e5b94a'], Yamaha: ['#1d3fa0', '#fff'], Honda: ['#d11a2a', '#fff'], KTM: ['#f26a1b', '#fff'],
  'Bajaj Pulsar': ['#16213a', '#fff'], TVS: ['#e3262e', '#fff'], Triumph: ['#111', '#fff'], 'BMW Motorrad': ['#1c69d4', '#fff'],
  Kawasaki: ['#4cae2c', '#111'], Ducati: ['#c8101e', '#fff'], Aprilia: ['#c8102e', '#fff'], Suzuki: ['#1a4a9c', '#fff'],
  BMW: ['#1c69d4', '#fff'], Bajaj: ['#16213a', '#fff'], Hero: ['#d8232a', '#fff'], Ultraviolette: ['#5a2d91', '#fff'],
}
const INITIALS = (n: string) => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()

/** Monogram badge standing in for brand logos (no trademarked artwork bundled). */
export function BrandBadge({ name, size = 36, square }: { name: string; size?: number; square?: boolean }) {
  const [bg, fg] = BRAND[name] ?? ['#3a3835', '#fff']
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center font-extrabold ${square ? 'rounded-lg' : 'rounded-full'}`} style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.34, letterSpacing: '-.02em' }}>
      {INITIALS(name)}
    </span>
  )
}

/** Bike art: the model photo when we have one, otherwise a landscape with a silhouette. */
export function BikeArt({ hue, bikeId, className = '' }: { hue: number; bikeId?: string; className?: string }) {
  const photo = bikePhoto(bikeId)
  if (photo) {
    return (
      <div className={`relative isolate overflow-hidden bg-surface-2 ${className}`}>
        <img src={photo} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      </div>
    )
  }
  return (
    <div className={`relative isolate overflow-hidden ${className}`} style={{ background: `linear-gradient(180deg, hsl(${hue} 45% 28%), hsl(${(hue + 25) % 360} 70% 62%) 70%, hsl(${(hue + 30) % 360} 80% 78%))` }}>
      <svg className="absolute inset-0 -z-0 h-full w-full" viewBox="0 0 300 150" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <path d="M0 96 L50 70 L100 92 L160 58 L230 90 L300 66 V150 H0Z" fill="#000" opacity=".28" />
        <path d="M0 120 L70 100 L140 118 L210 98 L300 120 V150 H0Z" fill="#000" opacity=".4" />
        <g transform="translate(66 38) scale(.8)"><Moto rider={false} /></g>
      </svg>
    </div>
  )
}
