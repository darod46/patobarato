import { isCategoryArt } from '../lib/category-art'
import { formatDealEnd, formatPrice, formatPriceTime } from '../lib/format'
import { storeInfo } from '../lib/stores'
import type { Deal } from '../lib/types'
import { slugify } from '../lib/urls'
import { BuyButton } from './BuyButton'
import { AFFILIATE_DISCLAIMER, GENERIC_DISCLAIMER } from './ProductView'

const PLACEHOLDER = '/pato-placeholder.svg'

/**
 * Short deal page for links opened from Telegram (`?preview`): the product's picture, its name, its price
 * when the web may show one, and the store button, nothing else to scroll past. A link leads to the full page.
 */
export function ProductPreview({ deal, fullPath, now = new Date() }: { deal: Deal; fullPath: string; now?: Date }) {
  const store = storeInfo(deal.store)
  const ended = deal.status === 'ended'
  const image = deal.imageUrl ?? PLACEHOLDER
  return (
    <div className="flex min-h-dvh flex-col items-center bg-surface px-4 pt-6 pb-8 font-sans text-ink">
      <a href="/" className="mb-5 shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        <img src="/logo.svg" alt="PatoBarato" className="h-8 w-auto" />
      </a>
      <main className="flex w-full max-w-md flex-col items-center gap-5 rounded-3xl border border-line bg-card p-5 text-center shadow-[0_2px_12px_rgba(20,22,26,0.05)]">
        <div className="relative aspect-square w-full max-w-72 overflow-hidden rounded-2xl border border-line bg-white">
          <img
            src={image}
            alt={deal.title}
            width={500}
            height={500}
            fetchPriority="high"
            className={
              isCategoryArt(image)
                ? 'absolute inset-0 h-full w-full object-cover'
                : 'absolute inset-0 h-full w-full object-contain p-5 mix-blend-multiply'
            }
          />
        </div>
        <h1 className="font-display text-xl leading-tight font-bold tracking-[-0.02em] md:text-2xl">{deal.title}</h1>
        {/* An ended deal's price is no longer the store's: the button says so instead. */}
        {!deal.priceHidden && !ended && (
          <div data-testid="preview-price" className="flex flex-col items-center gap-1">
            <div className="flex flex-wrap items-baseline justify-center gap-2.5">
              <span className="price font-display text-3xl font-bold tracking-[-0.02em]">{formatPrice(deal.price)}</span>
              {deal.priceBeforeCoupon && deal.coupon && <span className="text-sm text-muted">sin cupón</span>}
              {deal.previousPrice !== null && deal.previousPrice > deal.price && (
                <s className="price text-base text-muted">{formatPrice(deal.previousPrice)}</s>
              )}
              {deal.discountPct !== null && (
                <span className="rounded-lg bg-danger px-2 py-0.5 text-xs font-bold text-on-danger">-{deal.discountPct}%</span>
              )}
            </div>
            {deal.dealEndsAt && new Date(deal.dealEndsAt).getTime() > now.getTime() && (
              <p data-testid="deal-ends" className="text-sm font-semibold text-danger">
                {`Termina ${formatDealEnd(deal.dealEndsAt, now)}${deal.primeOnly ? ' · Solo Prime' : ''}`}
              </p>
            )}
            <p className="text-xs text-muted">
              {deal.priceCheckedAt
                ? `Precio de Amazon a ${formatPriceTime(deal.priceCheckedAt)}. Puede haber cambiado.`
                : 'El precio puede cambiar.'}
            </p>
          </div>
        )}
        <BuyButton
          url={deal.affiliateUrl}
          store={deal.store}
          subtag={deal.slug || slugify(deal.title)}
          label={ended ? `Ver precio actual en ${store.short}` : `Ir a ${store.short}`}
          className="w-full"
        />
        <p className="text-xs text-muted">{deal.store === 'amazon' ? AFFILIATE_DISCLAIMER : GENERIC_DISCLAIMER}</p>
      </main>
      <a href={fullPath} className="mt-4 text-sm font-semibold text-primary hover:underline">
        Ver la ficha completa
      </a>
    </div>
  )
}
