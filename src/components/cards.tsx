import { Link, useNavigate } from 'react-router-dom'
import { Bike, Bookmark, Check, Clock, Gauge, GitCompareArrows, Heart, Mountain, Route as RouteIcon, Zap } from 'lucide-react'
import { Hero, fmtHours } from './ui'
import { BikeArt } from './Scene'
import { destPhoto } from '../data/photos'
import { destById } from '../data/destinations'
import type { Bike as BikeT, Route } from '../data/types'
import { useStore } from '../store'

export function RouteCard({ route, compactCard }: { route: Route; compactCard?: boolean }) {
  const saved = useStore((s) => s.savedRoutes.includes(route.id))
  const toggle = useStore((s) => s.toggleSavedRoute)
  const nav = useNavigate()
  const to = destById(route.to)!
  const from = destById(route.from)!
  return (
    <div className="card group relative overflow-hidden transition-colors hover:border-accent/50">
      <button onClick={() => nav(`/explore/${route.id}`)} className="block w-full text-left">
        <Hero hue={to.hue} photo={destPhoto(to.id)} className={compactCard ? 'h-32' : 'h-40'}>
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            <span className="tag bg-black/40 text-white backdrop-blur">{route.categories[0]}</span>
            <span className="tag bg-black/40 text-white backdrop-blur">{to.category}</span>
          </div>
          <div className="absolute bottom-3 left-3 right-3 text-white">
            <div className="font-display text-2xl font-bold leading-tight">{route.name}</div>
          </div>
        </Hero>
        <div className="p-3.5">
          <div className="text-xs text-mute">{from.name} → {to.name}</div>
          <div className="mt-2 flex items-center gap-3 whitespace-nowrap text-sm">
            <span className="flex items-center gap-1.5"><RouteIcon size={14} className="text-accent" /> {route.km} km</span>
            <span className="flex items-center gap-1.5 text-mute"><Clock size={14} /> ~{fmtHours(route.hours)}</span>
            <span className="flex items-center gap-1.5 text-mute"><Mountain size={14} /> {route.difficulty}</span>
          </div>
          {!compactCard && <p className="mt-2 line-clamp-2 text-xs text-mute">{route.description}</p>}
        </div>
      </button>
      <button
        onClick={() => toggle(route.id)}
        aria-pressed={saved}
        aria-label={saved ? 'Unsave route' : 'Save route'}
        className={`absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full backdrop-blur transition-colors ${saved ? 'bg-accent text-white' : 'bg-black/50 text-white hover:bg-black/70'}`}
      >
        <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}

export function BikeCard({ bike, selected, onSelect }: { bike: BikeT; selected?: boolean; onSelect?: (id: string) => void }) {
  const s = useStore()
  const fav = s.favBikes.includes(bike.id)
  const cmp = s.compare.includes(bike.id)
  const inner = (
    <>
      <BikeArt hue={bike.hue} bikeId={bike.id} className="h-32" />
      <div className="p-3">
        <div className="truncate text-[15px] font-bold leading-tight">{bike.brand} {bike.model}</div>
        <div className="mt-1 text-[17px] font-extrabold leading-none">{bike.priceLakh ? `₹ ${bike.priceLakh.toFixed(2)} Lakh` : 'Price n/a'}</div>
        <div className="text-[10px] text-mute">(Ex-showroom, approx.)</div>
        <div className="mt-2 flex items-center gap-2.5 whitespace-nowrap text-[10.5px] text-mute">
          <span className="flex items-center gap-1"><Gauge size={12} /> {bike.cc ? `${bike.cc} cc` : 'Electric'}</span>
          <span className="flex items-center gap-1"><Zap size={12} /> {bike.bhp ? `${bike.bhp} hp` : '—'}</span>
          <span className="flex items-center gap-1"><Bike size={12} /> {bike.category}</span>
        </div>
      </div>
    </>
  )
  return (
    <div className={`card relative overflow-hidden transition-shadow hover:shadow-md ${selected ? 'ring-2 ring-accent' : ''}`}>
      {onSelect ? <button className="block w-full text-left" onClick={() => onSelect(bike.id)} aria-label={`Preview ${bike.brand} ${bike.model}`}>{inner}</button> : <Link to={`/bikes/${bike.id}`} className="block">{inner}</Link>}
      <button
        className={`absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-surface/90 shadow ${fav ? 'text-bad' : 'text-ink/70'}`}
        onClick={() => s.toggleFavBike(bike.id)} aria-pressed={fav} aria-label={fav ? 'Remove from wishlist' : 'Add to wishlist'}
      >
        <Heart size={14} fill={fav ? 'currentColor' : 'none'} />
      </button>
      <button
        className={`absolute left-2 top-2 flex h-7 items-center gap-1 rounded-full px-2 text-[10px] font-semibold shadow ${cmp ? 'bg-accent text-white' : 'bg-surface/90 text-ink/70'}`}
        onClick={() => s.toggleCompare(bike.id)} aria-pressed={cmp}
      >
        {cmp ? <Check size={12} /> : <GitCompareArrows size={12} />} Compare
      </button>
    </div>
  )
}
