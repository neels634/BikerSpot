import { useNavigate } from 'react-router-dom'
import { Bookmark, Clock, Mountain, Route as RouteIcon } from 'lucide-react'
import { Hero, fmtHours } from './ui'
import { destPhoto } from '../data/photos'
import { destById } from '../data/destinations'
import type { Route } from '../data/types'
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
