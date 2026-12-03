import { Check, ThumbsDown, ThumbsUp, Trophy, X } from 'lucide-react'
import { formatPrice } from '../../lib/format'
import { bestOffer, discountPct, formatReleaseDay, guideItemAnchor, hasAffiliate, isLowest, isRecent, isUpcoming } from '../../lib/guides'
import { storeInfo } from '../../lib/stores'
import type { GuideItem } from '../../lib/types'
import { Markdown } from '../Markdown'
import { BuyButton } from '../BuyButton'
import { StoreRow } from './StoreRow'

/** Spec chips on each card: the first ones (the main features); the full list is in the comparison table. */
const MAX_SPEC_CHIPS = 3

export function GuideItemCard({ item, index, now }: { item: GuideItem; index: number; now: Date }) {
  const best = bestOffer(item.stores, now)
  // Launch guides: a new model reserves until its release day; with no store yet, a disabled Amazon button.
  const upcoming = isUpcoming(item.releaseDate, now)
  // Badge and lowest tag use the winning offer's listed price (never the coupon price) against its own history.
  const winner = best?.offer
  // «Precio más bajo» only means something when two or more stores show a current price.
  const comparable = item.stores.filter((o) => hasAffiliate(o) && isRecent(o, now) && o.price !== null).length >= 2
  const discount = winner ? discountPct(winner.price, winner.previousPrice) : null
  const lowest = winner && winner.price !== null ? isLowest(winner.price, winner.previousMinPrice) : false
  const discountBadge = discount !== null && (
    <span
      aria-label={`Descuento del ${discount} %`}
      className="absolute top-2 right-2 rounded-lg bg-danger px-2 py-0.5 text-xs font-bold text-on-danger sm:right-auto sm:left-2"
    >{`-${discount} %`}</span>
  )

  return (
    <section id={guideItemAnchor(item)} aria-labelledby={`${guideItemAnchor(item)}-titulo`} className={`scroll-mt-24 rounded-3xl border bg-card p-5 shadow-[0_2px_12px_rgba(20,22,26,0.05)] md:p-6 ${index === 1 ? 'border-accent ring-2 ring-accent/30' : 'border-line'}`}>
      <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
        {item.imageUrl ? (
          <div className="relative mx-auto aspect-square w-full max-w-40 overflow-hidden rounded-xl border border-line bg-white">
            <img
              src={item.imageUrl}
              alt={item.name}
              width={320}
              height={320}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-contain p-3 mix-blend-multiply"
            />
            {discountBadge}
          </div>
        ) : (
          // No licensed photo (Amazon images need its API): the rank and award stand in for it.
          <div
            data-testid="rank-tile"
            className="relative flex items-center gap-3 rounded-xl border border-warm-line bg-warm px-4 py-3 sm:aspect-square sm:flex-col sm:justify-center sm:gap-2 sm:p-4 sm:text-center"
          >
            <span aria-hidden="true" className="font-display text-4xl leading-none font-bold text-primary sm:text-6xl">
              {index}
            </span>
            {item.award && (
              <span className="flex items-center gap-1.5 text-sm leading-tight font-bold text-ink sm:flex-col sm:gap-1">
                <Trophy size={18} aria-hidden="true" className="shrink-0 text-accent-ink" />
                {item.award}
              </span>
            )}
            {discountBadge}
          </div>
        )}
        <div className="flex flex-col gap-2">
          {item.award && item.imageUrl && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
              <Trophy size={14} aria-hidden="true" />
              {item.award}
            </span>
          )}
          <h3 id={`${guideItemAnchor(item)}-titulo`} className="font-display text-xl font-bold tracking-[-0.02em]">
            {/* The rank tile already shows the number; screen readers still get it. */}
            <span className={item.imageUrl ? undefined : 'sr-only'}>{`${index}.`}</span> {item.name}
          </h3>
          {item.releaseDate && (
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
              <span className="font-semibold text-ink">
                {upcoming ? `Sale el ${formatReleaseDay(item.releaseDate)}` : `A la venta desde el ${formatReleaseDay(item.releaseDate)}`}
              </span>
              {item.launchPrice !== null && <span className="price text-muted">{`Precio oficial: ${formatPrice(item.launchPrice)}`}</span>}
            </p>
          )}
          {best && (
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-xs font-semibold text-muted">Mejor precio hoy</span>
              <span className="price font-display text-2xl font-bold">{formatPrice(best.price)}</span>
              <span className="text-xs text-muted">{`en ${storeInfo(best.store).short}${best.withCoupon ? ' con cupón' : ''}`}</span>
              {lowest && (
                <span className="rounded-lg bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">Mínimo de los últimos 90 días</span>
              )}
            </div>
          )}
          {item.specs.length > 0 && (
            <ul aria-label="Características" className="flex flex-wrap gap-2">
              {item.specs.slice(0, MAX_SPEC_CHIPS).map((s) => (
                <li key={s.label} className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink">{`${s.label}: ${s.value}`}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {item.stores.length > 0 && (
        <ul aria-label="Dónde comprarlo" className="mt-4 flex flex-col gap-2">
          {item.stores.map((o) => (
            <StoreRow
              key={`${o.store}-${o.externalId}`}
              offer={o}
              now={now}
              cheapest={comparable && o === winner}
              subtag={guideItemAnchor(item)}
              upcoming={upcoming}
            />
          ))}
        </ul>
      )}
      {item.releaseDate && item.stores.length === 0 && (
        <ul aria-label="Dónde comprarlo" className="mt-4 flex flex-col gap-2">
          <li className="flex flex-col gap-3 rounded-xl border border-line bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-col">
              <span className="font-semibold text-ink">Amazon</span>
              <span className="text-xs text-muted">Aún no disponible en Amazon</span>
            </div>
            <BuyButton url="" store="amazon" label={upcoming ? 'Reservar en Amazon' : 'Comprar en Amazon'} disabled className="sm:min-h-11 sm:px-5 sm:py-2.5" />
          </li>
        </ul>
      )}

      <Markdown source={item.summaryMd} className="mt-4" />

      {(item.pros.length > 0 || item.cons.length > 0) && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {item.pros.length > 0 && (
            <div className="rounded-2xl bg-success-soft/60 p-4">
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-success">
                <ThumbsUp size={16} aria-hidden="true" />
                Lo mejor
              </h4>
              <ul className="mt-2.5 flex flex-col gap-1.5 text-sm">
                {item.pros.map((p) => (
                  <li key={p} className="flex gap-2">
                    <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-success" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {item.cons.length > 0 && (
            <div className="rounded-2xl bg-danger-soft/70 p-4">
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-danger">
                <ThumbsDown size={16} aria-hidden="true" />
                Lo peor
              </h4>
              <ul className="mt-2.5 flex flex-col gap-1.5 text-sm">
                {item.cons.map((c) => (
                  <li key={c} className="flex gap-2">
                    <X size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-danger" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
