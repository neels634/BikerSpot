// Payment is kept completely separate from booking logic. A real gateway (Razorpay, Stripe, ...) would
// implement `PaymentProvider` on the server, and the booking would only be created after verified payment.
export interface ChargeRequest { amount: number; currency: 'INR'; idempotencyKey: string; description: string }
export type ChargeResult = { ok: true; transactionId: string } | { ok: false; error: string }
export interface PaymentProvider {
  id: string
  label: string
  isMock: boolean
  charge(req: ChargeRequest): Promise<ChargeResult>
}

/** Development-only provider. Moves no money. `outcome` lets the UI exercise the failure path. */
export function mockProvider(outcome: 'success' | 'decline'): PaymentProvider {
  return {
    id: 'mock',
    label: 'Mock checkout (no real payment)',
    isMock: true,
    async charge(req) {
      await new Promise((r) => setTimeout(r, 700))
      if (outcome === 'decline') return { ok: false, error: 'The mock payment was declined. No booking was created and nothing was charged.' }
      return { ok: true, transactionId: `MOCK-${req.idempotencyKey.slice(0, 8).toUpperCase()}` }
    },
  }
}
