import { ChevronRight, Clock, Hourglass, Store, TrendingDown } from 'lucide-react'
import { toCardDeal } from '../lib/card-deal'
import { dealCategory, isCategoryArt } from '../lib/category-art'
import { discountPercent, formatDayMonth, formatDealEnd, formatPrice, formatPriceTime, timeAgo } from '../lib/format'
import { guidePath } from '../lib/guides'
import { storeInfo } from '../lib/stores'
import type { PricePoint } from '../lib/price-history'
import type { Deal, GuideSummary } from '../lib/types'
import { dealParentCrumb, slugify, tagPath } from '../lib/urls'
import { BuyButton } from './BuyButton'
import { BuyNotes } from './BuyNotes'
import { CouponCode, couponCode } from './CouponCode'
import { DealCard } from './DealCard'
import { GuideTile } from './GuideTile'
import { NextDealCta } from './NextDealCta'
import { PriceHistory } from './PriceHistory'
import { ProductReference } from './ProductReference'
import { FLAGS } from '../lib/flags'

const PLACEHOLDER = '/pato-placeholder.svg'
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

export const AFFILIATE_DISCLAIMER =
  'En calidad de Afiliado de Amazon, PatoBarato obtiene ingresos por las compras adscritas que cumplen los requisitos aplicables.'

export const GENERIC_DISCLAIMER = 'PatoBarato puede obtener una comisión por las compras realizadas a través de este enlace.'

type Props = {
  deal: Deal
  related: Deal[]
  /** Server render time (ISO), so relative times are identical on server and client. */
  now: string
  /** Guides that feature this offer. */
  guides?: { slug: string; title: string }[]
  /** The product's publications on PatoBarato, oldest first. */
  history?: PricePoint[]
  /** Newest guides of the product's category, shown when no guide features the product. */
  categoryGuides?: GuideSummary[]
}

export function ProductView({ deal, related, now, guides = [], history = [], categoryGuides = [] }: Props) {
  const clock = new Date(now)
  // Amazon's promotion is still on (its API gave an end time that has not passed).
  const dealRunning = Boolean(deal.dealEndsAt) && new Date(deal.dealEndsAt!).getTime() > clock.getTime()
  const store = storeInfo(deal.store)
  const ended = deal.status === 'ended'
  // A coupon with a code: the buy button copies it before opening the store.
  const code = deal.coupon ? couponCode(deal.coupon) : null
  // An ended deal keeps its page but drops every claim about the (no longer valid) saving.
  const discount =
    !ended && deal.previousPrice !== null ? discountPercent(deal.price, deal.previousPrice) : null
  const saving = discount !== null ? deal.previousPrice! - deal.price : null
  const parent = dealParentCrumb(deal)
  const category = dealCategory(deal)
  // fetchRelatedDeals falls back to the latest deals when the category has no others.
  const relatedByCategory = !!category && related.every((d) => dealCategory(d)?.key === category.key)

  return (
    <>
      <nav aria-label="Ruta de navegación" className="text-sm text-muted">
        <ol className="flex min-w-0 items-center gap-1.5">
          <li className="shrink-0">
            <a href="/" className={`hover:underline ${FOCUS}`}>
              Inicio
            </a>
          </li>
          <li className="flex shrink-0 items-center gap-1.5">
            <ChevronRight size={14} aria-hidden="true" />
            <a href={parent.path} className={`hover:underline ${FOCUS}`}>
              {parent.name}
            </a>
          </li>
          <li className="flex min-w-0 items-center gap-1.5">
            <ChevronRight size={14} aria-hidden="true" />
            <span aria-current="page" className="truncate">
              {deal.title}
            </span>
          </li>
        </ol>
      </nav>

      <article className="mt-4 grid gap-6 md:mt-6 md:grid-cols-2 md:gap-10">
        <div className="relative mx-auto aspect-square w-full max-w-44 overflow-hidden rounded-2xl border border-line bg-white sm:max-w-md md:max-w-none">
          {deal.imageUrl ? (
            <img
              src={deal.imageUrl}
              alt={deal.title}
              width={500}
              height={500}
              fetchPriority="high"
              className={
                isCategoryArt(deal.imageUrl)
                  ? 'absolute inset-0 h-full w-full object-cover'
                  : 'absolute inset-0 h-full w-full object-contain p-6 mix-blend-multiply'
              }
            />
          ) : (
            <img
              src={PLACEHOLDER}
              alt={deal.title}
              width={200}
              height={200}
              className="absolute inset-0 m-auto h-1/2 w-1/2 object-contain opacity-90"
            />
          )}
          {discount !== null && (
            <span className="absolute top-3 left-3 rounded-lg bg-danger px-3 py-1 text-sm font-bold text-on-danger">
              -{discount}%
            </span>
          )}
        </div>

        <div className="flex flex-col items-center gap-3 text-center md:items-start md:text-left">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink">
            <Store size={14} aria-hidden="true" className="text-muted" />
            <span>{store.name}</span>
          </span>
          <h1 className="font-display text-2xl leading-tight font-bold tracking-[-0.02em] md:text-3xl">{deal.title}</h1>
          {deal.description && (
            <p data-testid="product-description" className="text-base leading-relaxed text-ink md:text-[17px]">
              {deal.description}
            </p>
          )}
          {ended && (
            <p className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-ink">
              <Clock size={16} aria-hidden="true" className="text-muted" />
              <span>{`Oferta caducada · terminó el ${formatDayMonth(deal.endedAt ?? now)}`}</span>
            </p>
          )}
          {deal.priceHidden ? (
            <p data-testid="price-hidden" className="text-base text-muted">
              {ended
                ? `Consulta el precio actual en ${store.name}.`
                : `Consulta el precio y la disponibilidad en ${store.name}.`}
            </p>
          ) : (
          <div className="flex flex-wrap items-baseline justify-center gap-3 md:justify-start">
            {ended ? (
              <s className="price font-display text-4xl font-bold tracking-[-0.02em] text-muted">
                {formatPrice(deal.price)}
              </s>
            ) : (
              <span className="price font-display text-4xl font-bold tracking-[-0.02em]">{formatPrice(deal.price)}</span>
            )}
            {deal.priceBeforeCoupon && (
              <span data-testid="price-before-coupon" className="text-sm text-muted">
                sin cupón
              </span>
            )}
            {discount !== null && (
              <s className="price text-lg text-muted">{formatPrice(deal.previousPrice!)}</s>
            )}
            {!ended && deal.isLowest && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">
                <TrendingDown size={14} aria-hidden="true" />
                Mínimo histórico
              </span>
            )}
          </div>
          )}
          {!ended && !deal.priceHidden && (dealRunning || deal.primeOnly) && (
            <p data-testid="deal-ends" className="inline-flex flex-wrap items-center gap-x-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-ink">
              <Hourglass size={16} aria-hidden="true" className="text-danger" />
              {dealRunning && <span>{`Termina ${formatDealEnd(deal.dealEndsAt!, clock)}`}</span>}
              {deal.primeOnly && <span>{dealRunning ? '· Solo para clientes Prime' : 'Solo para clientes Prime'}</span>}
            </p>
          )}
          {saving !== null && (
            <p className="price text-sm font-semibold text-success">{`Ahorras ${formatPrice(saving)}`}</p>
          )}
          {deal.priceCheckedAt && (
            <p data-testid="price-checked-at" className="text-sm text-muted">
              {`Precio de Amazon a ${formatPriceTime(deal.priceCheckedAt)}. Puede haber cambiado: el que vale es el que veas en Amazon al comprar.`}
            </p>
          )}
          {deal.coupon && <CouponCode coupon={deal.coupon} />}
          {/* A tracked product (price alerts) was never published: no publication date. */}
          {deal.tracked ? (
            !deal.priceHidden && !deal.priceCheckedAt && <p className="text-sm text-muted">El precio puede cambiar</p>
          ) : (
            <p className="text-sm text-muted">
              {ended
                ? `Publicado ${timeAgo(deal.publishedAt, clock)}`
                : deal.priceHidden || deal.priceCheckedAt
                  ? `Publicado ${timeAgo(deal.publishedAt, clock)}`
                  : `Publicado ${timeAgo(deal.publishedAt, clock)} · El precio puede cambiar`}
            </p>
          )}

          {ended ? (
            <div className="w-full max-w-sm">
              <BuyButton
                url={deal.affiliateUrl}
                store={deal.store}
                subtag={deal.slug || slugify(deal.title)}
                variant="secondary"
                label={deal.store === 'amazon' ? 'Ver precio actual en Amazon' : 'Ver precio actual'}
                className="w-full"
              />
            </div>
          ) : (
            /* Mobile: solid fixed bottom bar (above the home indicator); desktop: inline. */
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(20,22,26,0.06)] md:static md:z-auto md:w-full md:max-w-sm md:border-0 md:bg-transparent md:p-0 md:shadow-none">
              <BuyButton
                url={deal.affiliateUrl}
                store={deal.store}
                subtag={deal.slug || slugify(deal.title)}
                className="w-full"
                {...(deal.priceHidden && { label: `Ver precio en ${store.short}` })}
                {...(code && { label: `Copiar código e ir a ${store.short}`, copyCode: code })}
              />
            </div>
          )}
          {guides.length > 0 && (
            <ul className="flex max-w-sm flex-col text-sm text-muted">
              {guides.map((g) => (
                <li key={g.slug} className="flex min-h-11 flex-wrap items-center justify-center gap-x-1 md:justify-start">
                  <span>Esta oferta aparece en la guía:</span>
                  <a href={guidePath(g.slug)} className={`font-semibold text-primary hover:underline ${FOCUS}`}>
                    {g.title}
                  </a>
                </li>
              ))}
            </ul>
          )}
          <p className="max-w-sm text-xs text-muted">
            {deal.store === 'amazon' ? AFFILIATE_DISCLAIMER : GENERIC_DISCLAIMER}
          </p>

          {deal.hashtags.length > 0 && (
            <ul aria-label="Hashtags" className="flex flex-wrap justify-center gap-2 md:justify-start">
              {deal.hashtags.map((t) => (
                <li key={t}>
                  <a
                    href={tagPath(t)}
                    className={`inline-block rounded-full bg-surface px-3 py-1 text-sm text-muted hover:bg-line ${FOCUS}`}
                  >
                    #{t}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </article>

      {deal.buyNotes && <BuyNotes notes={deal.buyNotes} />}

      <PriceHistory points={history} />

      <ProductReference deal={deal} />

      {FLAGS.telegram && <NextDealCta hashtags={deal.hashtags} />}

      {guides.length === 0 && category && categoryGuides.length > 0 && (
        <section aria-labelledby="guias-categoria" className="mt-12">
          <h2 id="guias-categoria" className="mb-5 font-display text-2xl font-bold tracking-[-0.02em]">
            {`Guías de ${category.name.toLowerCase()}`}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 md:gap-6">
            {categoryGuides.map((g) => (
              <li key={g.slug}>
                <GuideTile guide={g} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-5 font-display text-2xl font-bold tracking-[-0.02em]">
            {relatedByCategory ? `Más chollos de ${category.name.toLowerCase()}` : 'Más chollos de hoy'}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-6">
            {related.map((d) => (
              <DealCard key={d.publicationId} deal={toCardDeal(d)} now={clock} />
            ))}
          </div>
        </section>
      )}
    </>
  )
}
