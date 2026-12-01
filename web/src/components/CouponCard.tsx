'use client'

import { Check, Copy, ExternalLink } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { storeInfo } from '../lib/stores'
import type { Coupon } from '../lib/types'

/** «−2 € en pedidos desde 13 €» gives the amount «−2 €» and condition «en pedidos desde 13 €»; other titles stay whole. */
export function splitCouponTitle(title: string): { amount: string; condition: string } {
  const nb = (text: string) => text.replace(/(\d) (€|%)/g, '$1\u00a0$2')
  const m = title.match(/^(\S+(?:\s?[€%])?)\s+(en .+|al .+|para .+)$/)
  return m ? { amount: nb(m[1]), condition: nb(m[2]) } : { amount: nb(title), condition: '' }
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** "11 nov" in Europe/Madrid. */
function expiryLabel(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(iso))
    .split('-')
  return `${Number(parts[2])} ${MONTHS[Number(parts[1]) - 1]}`
}

/**
 * One coupon, or a group of coupons with the same discount (`others`): the card then lists every code and
 * the button copies the one selected, so if a code runs out the user picks another without leaving the card.
 */
export function CouponCard({ coupon: first, others = [] }: { coupon: Coupon; others?: Coupon[] }) {
  const codes = [first, ...others]
  const [selected, setSelected] = useState(0)
  const coupon = codes[selected] ?? first
  const store = storeInfo(coupon.store)
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy() {
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined
    if (!clipboard?.writeText) return
    try {
      await clipboard.writeText(coupon.code)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard access: the code stays visible on the card.
    }
  }

  const BUTTON =
    'flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-extrabold text-on-accent shadow-sm transition-colors hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
  const label = copied ? 'Código copiado' : coupon.url ? `Copiar código e ir a ${store.short}` : 'Copiar código'
  const icon = copied ? <Check size={16} aria-hidden="true" /> : coupon.url ? <ExternalLink size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />
  const { amount, condition } = splitCouponTitle(coupon.title)
  return (
    <article className="flex h-full flex-col gap-2.5 rounded-2xl border border-line bg-card p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <span className={`font-display leading-tight font-bold tracking-[-0.02em] text-primary ${condition ? 'text-2xl md:text-[28px]' : 'text-lg md:text-xl'}`}>
          {amount}
        </span>
        {/* Not selectable: the code is meant to go through the button (it copies it and opens the store with
            our affiliate link). It can still be read and typed. */}
        {codes.length === 1 && (
        <code
          translate="no"
          className="shrink-0 rounded-lg border border-dashed border-chip-line bg-surface px-2 py-1 font-display text-sm font-semibold tracking-[0.04em] text-ink select-none [-webkit-touch-callout:none]"
        >
          {coupon.code}
        </code>
        )}
      </div>
      {condition && <p className="-mt-1.5 text-sm font-semibold text-ink">{condition}</p>}
      <p className="text-xs text-muted">
        <span className="font-semibold text-ink">{store.short}</span>
        {coupon.expiresAt && ` · Caduca ${expiryLabel(coupon.expiresAt)}`}
      </p>
      {coupon.conditions && <p className="line-clamp-2 text-xs leading-relaxed text-muted">{coupon.conditions}</p>}
      {codes.length > 1 && (
        <div>
          <p className="text-xs text-muted">{`${codes.length} códigos con este descuento; si uno se agota, elige otro:`}</p>
          <div role="group" aria-label="Códigos con este descuento" className="mt-1.5 flex flex-wrap gap-1.5">
            {codes.map((c, i) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={i === selected}
                onClick={() => {
                  setSelected(i)
                  setCopied(false)
                }}
                translate="no"
                className={`min-h-9 rounded-lg border border-dashed px-2 py-1 font-display text-xs font-semibold tracking-[0.04em] select-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${i === selected ? 'border-primary bg-primary-soft text-primary' : 'border-chip-line bg-surface text-ink hover:border-primary'}`}
              >
                {c.code}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mt-auto pt-1">
        {coupon.url ? (
          // One tap: the code goes to the clipboard and the store opens in a new tab with our affiliate link,
          // ready to paste the code at checkout. The copy starts inside the click, before the tab opens.
          <a href={coupon.url} target="_blank" rel="sponsored noopener noreferrer" onClick={() => void copy()} className={BUTTON}>
            {label}
            {icon}
          </a>
        ) : (
          <button type="button" onClick={() => void copy()} className={`${BUTTON} w-full`}>
            {label}
            {icon}
          </button>
        )}
      </div>
    </article>
  )
}
