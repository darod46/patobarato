import { Check, TrendingDown, Zap } from 'lucide-react'
import { eventPath } from '../lib/events'
import { joinNames } from '../lib/text'
import type { SiteEvent } from '../lib/types'
import { ChannelButton } from './ChannelButton'
import { FLAGS } from '../lib/flags'
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

/** Facts taken from the current listing; a null/false value hides its badge. */
export type HeroHighlights = {
  topDiscountPct: number | null
  topDiscountTitle: string | null
  latestCouponTitle: string | null
  hasLowest: boolean
}

// «Precio comprobado» only while the web shows prices of every store (see lib/flags.ts).
const guarantees = () => [
  FLAGS.amazonPrices ? 'Precio comprobado' : 'Enlace directo a la tienda',
  'Cupón incluido cuando existe',
  'Gratis, sin cuenta',
]

function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <div
      data-testid="hero-badge"
      className={`absolute z-10 max-w-[240px] items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-[13px] leading-snug font-medium shadow-[0_8px_24px_rgba(20,22,26,.08)] flex ${className}`}
    >
      {children}
    </div>
  )
}

type Props = {
  highlights: HeroHighlights
  storeNames: string[]
  /** Event in progress: the primary button then leads to its page. */
  activeEvent?: SiteEvent | null
  /** Formatted channel subscriber count (see `formatMembers`); no line when null. */
  members?: string | null
}

export function Hero({ highlights, storeNames, activeEvent = null, members = null }: Props) {
  const { topDiscountPct, topDiscountTitle, latestCouponTitle, hasLowest } = highlights
  return (
    <section className="bg-gradient-to-b from-warm to-card dark:from-card">
      <div className="mx-auto grid max-w-[1200px] items-center gap-8 px-4 py-8 md:grid-cols-[6fr_5fr] md:gap-12 md:px-8 md:py-16">
        {/* Mobile: only the text and the button, so the deals start right below; the duck and its badges are md+. */}
        <div className="flex flex-col items-center gap-5 text-center md:items-start md:gap-6 md:text-left">
          <span className="inline-flex items-center gap-2 rounded-full border border-warm-line bg-card px-3 py-1.5 text-[13px] font-semibold text-accent-ink">
            <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
            Vigilante de precios · Ofertas que vuelan
          </span>
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.03em] text-ink md:text-6xl">
            El pato que caza chollos, ofertas y cupones antes de que vuelen
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted md:text-lg">
            {joinNames(storeNames.length > 0 ? storeNames : ['Amazon'])}.{' '}
            {FLAGS.amazonPrices
              ? 'Cada oferta con su precio, el precio anterior y el cupón si lo hay. Sin registros ni spam.'
              : 'Cada oferta con su cupón si lo hay y un enlace directo a la tienda. Sin registros ni spam.'}
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <a
              href={activeEvent ? eventPath(activeEvent.slug) : '/#chollos'}
              className={`inline-flex h-14 items-center justify-center gap-2 rounded-full bg-primary px-7 text-base font-semibold text-on-primary shadow-sm shadow-primary/30 hover:bg-primary-hover ${FOCUS}`}
            >
              {activeEvent && <Zap size={18} aria-hidden="true" />}
              {activeEvent ? `Chollos del ${activeEvent.name}` : 'Ver chollos de hoy'}
            </a>
            {FLAGS.telegram && (
              <div className="flex flex-col gap-1.5">
                <ChannelButton placement="hero" variant="light" size="lg" className="justify-center sm:justify-start">
                  Recibirlos en Telegram
                </ChannelButton>
                {members && <p className="text-center text-[13px] text-muted">{members} suscriptores · gratis</p>}
              </div>
            )}
          </div>
          <ul className="flex flex-col gap-2 text-sm text-muted sm:flex-row sm:flex-wrap sm:gap-x-6">
            {guarantees().map((text) => (
              <li key={text} className="flex items-center gap-2">
                <Check size={18} className="text-success" aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative hidden min-h-[460px] items-center justify-center md:flex">
          <div className="absolute h-[400px] w-[400px] rounded-full bg-accent opacity-35 dark:opacity-15" aria-hidden="true" />
          <div className="absolute h-[300px] w-[300px] rounded-full bg-accent opacity-55 dark:opacity-25" aria-hidden="true" />
          <img
            src="/pato-heroe.svg"
            alt="Mascota de PatoBarato, un pato superhéroe"
            width={360}
            height={360}
            fetchPriority="high"
            className="relative h-[360px] w-[360px] object-contain"
          />
          {topDiscountPct !== null && topDiscountTitle && (
            <Badge className="top-0 -left-2">
              <span className="shrink-0 rounded-lg bg-danger px-2 py-0.5 text-[13px] font-bold text-on-danger">-{topDiscountPct}%</span>
              <span className="line-clamp-2">{topDiscountTitle}</span>
            </Badge>
          )}
          {latestCouponTitle && (
            <Badge className="right-0 bottom-10">
              <span className="shrink-0 rounded-lg bg-accent px-2 py-0.5 text-xs font-bold text-on-accent">Cupón</span>
              <span className="line-clamp-2">{latestCouponTitle}</span>
            </Badge>
          )}
          {hasLowest && (
            <Badge className="bottom-2 left-2">
              <TrendingDown size={16} className="text-success" aria-hidden="true" />
              Mínimo histórico
            </Badge>
          )}
        </div>
      </div>
    </section>
  )
}
