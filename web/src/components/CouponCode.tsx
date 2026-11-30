import { Ticket } from 'lucide-react'

/**
 * The code inside a deal's coupon text: an upper-case token of letters and digits (ESBF02, IFPGXPMU,
 * "Código PATO5" gives PATO5). Free text such as «y pagando con PayPal» has none.
 */
export function couponCode(coupon: string): string | null {
  const tokens = coupon.split(/[\s,.:;()«»"']+/).filter((t) => /^[A-Z0-9]{4,20}$/.test(t) && /[A-Z]/.test(t))
  return tokens.at(-1) ?? null
}

const BOX =
  'flex w-full max-w-sm items-center gap-3 rounded-xl border-2 border-dashed border-accent bg-accent/15 px-4 py-2.5 text-left'

/**
 * A deal's coupon. With a code, a box that shows it (not selectable: the buy button copies it and opens the
 * store with our link); without one, the coupon text, still easy to see.
 */
export function CouponCode({ coupon }: { coupon: string }) {
  const code = couponCode(coupon)
  if (!code) {
    return (
      <p data-testid="coupon" className={BOX}>
        <Ticket size={20} aria-hidden="true" className="shrink-0 text-accent-ink" />
        <span className="text-sm text-ink">
          <span className="font-semibold">Cupón: </span>
          {coupon}
        </span>
      </p>
    )
  }
  return (
    <div data-testid="coupon" className={BOX}>
      <Ticket size={20} aria-hidden="true" className="shrink-0 text-accent-ink" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs font-semibold text-muted">Cupón · se copia al pulsar el botón</span>
        <code translate="no" className="truncate font-display text-lg font-bold tracking-[0.06em] text-ink select-none [-webkit-touch-callout:none]">
          {code}
        </code>
      </span>
    </div>
  )
}
