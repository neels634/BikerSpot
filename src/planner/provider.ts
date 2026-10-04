// Seam between the planner UI and whatever produces route plans.
//
// TODAY: `prototypeProvider` runs the offline rule engine in engine.ts. It is not an AI model and does not use live
// routing, traffic or road-condition data. The UI reads `plannerProvider.kind` / `.liveRouting` to label itself honestly.
//
// LATER: a server-backed provider can replace it without UI changes. Suggested shape:
//   - the browser POSTs the RidePrefs to your own backend (e.g. POST /api/ride-plans); the AI provider's secret key lives
//     only on that server and never ships in frontend code;
//   - the model is asked for a structured answer (ordered place ids + reasons), never free-form geography;
//   - the server validates that output (validatePlan) and replaces distances/durations with numbers from a real routing
//     API before responding; model prose is shown as suggestion text, never as verified route or safety information;
//   - failures map to GenerateResult codes (`rate-limited`, `unavailable`) which the UI already handles with a retry.
import { generatePlans } from './engine.ts'
import type { GenerateResult, RidePrefs } from './types.ts'

export interface PlannerProvider {
  id: string
  label: string
  kind: 'prototype' | 'ai'
  liveRouting: boolean
  generate(prefs: RidePrefs, opts?: { delayMs?: number }): Promise<GenerateResult>
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export const prototypeProvider: PlannerProvider = {
  id: 'prototype-rules',
  label: 'Prototype planner (rule-based)',
  kind: 'prototype',
  liveRouting: false,
  async generate(prefs, opts) {
    // The short delay only paces the progress animation; nothing is being fetched.
    await wait(opts?.delayMs ?? 1100)
    try {
      return generatePlans(prefs)
    } catch {
      return { ok: false, code: 'unavailable', message: 'The planner hit an unexpected problem. Your preferences are unchanged — try again.' }
    }
  },
}

export const plannerProvider: PlannerProvider = prototypeProvider
