// AI Ride Planner state. Kept in its own persisted store so the existing BikerSpot store is untouched.
// Like the rest of the prototype this lives in the browser (localStorage) only: saved plans are not synced across devices.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { bikes } from '../data/bikes.ts'
import { DEFAULT_DETOUR, DEFAULT_SPOT_TYPES } from './along.ts'
import { BIKE_CATEGORY_TO_CLASS } from './catalog.ts'
import { resolvePlace } from './geo.ts'
import type { Plan, RidePrefs, SavedPlan } from './types.ts'
import { useStore } from '../store.ts'

export function defaultPrefs(): RidePrefs {
  const s = useStore.getState()
  const home = resolvePlace(s.profile.location)
  const owned = s.garage.find((g) => g.status === 'owned')
  const bike = owned ? bikes.find((b) => b.id === owned.bikeId) : undefined
  return {
    startText: home?.kind === 'place' ? home.dest.name : 'Pune',
    destMode: 'nearby',
    destText: '',
    tripType: 'round',
    distance: '100-200',
    customKm: 150,
    duration: 'full',
    customDays: 2,
    interests: ['scenic', 'curvy'],
    roads: ['mixed'],
    experience: 'intermediate',
    garageId: owned && bike ? owned.id : '',
    bikeClass: bike ? (BIKE_CATEGORY_TO_CLASS[bike.category] ?? 'adventure') : 'adventure',
    group: 'solo',
    breakfast: false,
    must: [],
    via: [],
    detour: DEFAULT_DETOUR,
    spotTypes: [...DEFAULT_SPOT_TYPES],
  }
}

/** Older persisted prefs may lack newer fields; fill them from the defaults. */
export const normalizePrefs = (p: Partial<RidePrefs> | null | undefined): RidePrefs => ({ ...defaultPrefs(), ...(p ?? {}) })

interface PlannerState {
  prefs: RidePrefs | null
  saved: SavedPlan[]
  setPrefs: (p: RidePrefs) => void
  savePlan: (plan: Plan, prefs: RidePrefs, name: string, notes: string) => SavedPlan
  updateSaved: (id: string, patch: Partial<Pick<SavedPlan, 'name' | 'notes' | 'plan' | 'prefs'>>) => void
  deleteSaved: (id: string) => void
}

const uid = () => Math.random().toString(36).slice(2, 10)
const me = () => useStore.getState().session ?? 'neelrides'

export const usePlannerStore = create<PlannerState>()(
  persist(
    (set) => ({
      prefs: null,
      saved: [],
      setPrefs: (prefs) => set({ prefs }),
      savePlan: (plan, prefs, name, notes) => {
        const saved: SavedPlan = { id: uid(), owner: me(), name: name.trim() || plan.name, notes: notes.trim(), savedAt: Date.now(), prefs, plan }
        set((s) => ({ saved: [saved, ...s.saved] }))
        return saved
      },
      updateSaved: (id, patch) => set((s) => ({ saved: s.saved.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      deleteSaved: (id) => set((s) => ({ saved: s.saved.filter((x) => x.id !== id) })),
    }),
    { name: 'bikerspot-planner-v1' },
  ),
)

/** Saved plans belonging to the signed-in rider. */
export const useMySavedPlans = () => {
  const saved = usePlannerStore((s) => s.saved)
  const session = useStore((s) => s.session)
  return saved.filter((x) => x.owner === (session ?? 'neelrides'))
}
