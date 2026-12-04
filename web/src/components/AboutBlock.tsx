import { ArrowRight, Check, TrendingDown } from 'lucide-react'
import { FLAGS } from '../lib/flags'
import type { HeroHighlights } from '../lib/highlights'
import { ChannelButton } from './ChannelButton'

const LINK =
  'inline-flex items-center gap-1.5 self-start font-semibold text-primary hover:text-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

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
      className={`absolute z-10 flex max-w-[240px] items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-[13px] leading-snug font-medium shadow-[0_8px_24px_rgba(20,22,26,.08)] ${className}`}
    >
      {children}
    </div>
  )
}

type Props = {
  /** Facts for the mascot's badges, computed on the server from the first page of deals. */
  highlights: HeroHighlights
  /** Formatted channel subscriber count (see `formatMembers`); no line when null. */
  members?: string | null
}

/**
 * «Hola, soy el Pato» near the end of the home: who is behind the site, how it is funded, the guarantees and the
 * channel, with the big mascot and its live badges on md+. It took over what the old hero said at the top.
 */
export function AboutBlock({ highlights, members = null }: Props) {
  const { topDiscountPct, topDiscountTitle, latestCouponTitle, hasLowest } = highlights
  return (
    <section id="sobre" aria-labelledby="sobre-titulo" className="scroll-mt-32 py-12 md:py-16">
      <div className="mx-auto max-w-[1200px] px-4 md:px-8">
        <div className="grid items-center gap-8 overflow-hidden rounded-3xl border border-warm-line bg-gradient-to-b from-warm to-card p-6 md:grid-cols-[6fr_5fr] md:gap-12 md:p-10 dark:from-card">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4">
              {/* Small mascot on mobile; the big one with its badges is md+. */}
              <img src="/pato-heroe.svg" alt="Mascota de PatoBarato, un pato superhéroe" width={64} height={64} className="h-16 w-16 shrink-0 object-contain md:hidden" />
              <h2 id="sobre-titulo" className="font-display text-2xl font-bold tracking-[-0.02em] text-ink md:text-[34px]">
                Hola, soy el Pato
              </h2>
            </div>
            <p className="text-[15px] leading-relaxed text-muted md:text-base">
              {FLAGS.telegram
                ? 'PatoBarato nació como un canal de Telegram para no perderse ningún chollo de Amazon. Vigilo los canales de ofertas y publico cada chollo con su precio, el precio anterior y el cupón si lo hay, sin trucos ni cifras inventadas. También publico guías de compra con los productos comparados.'
                : 'PatoBarato es una web para no perderse ningún chollo. Vigilo las ofertas de Amazon y de otras tiendas y publico cada una con su cupón si lo hay y un enlace directo a la tienda, sin trucos ni cifras inventadas. También publico guías de compra con los productos comparados.'}
            </p>
            <p className="text-[15px] leading-relaxed text-muted md:text-base">
              Nos financiamos con enlaces de afiliado: si compras, la tienda nos da una pequeña comisión y a ti no
              te cuesta nada más.
            </p>
            <ul className="flex flex-col gap-2 text-sm text-muted sm:flex-row sm:flex-wrap sm:gap-x-6">
              {guarantees().map((text) => (
                <li key={text} className="flex items-center gap-2">
                  <Check size={18} className="text-success" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
            <div className="mt-1 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
              {FLAGS.telegram && (
                <div className="flex flex-col gap-1.5">
                  <ChannelButton placement="hero" variant="light" size="lg" className="justify-center sm:justify-start">
                    Recibirlos en Telegram
                  </ChannelButton>
                  {members && <p className="text-center text-[13px] text-muted sm:text-left">{members} suscriptores · gratis</p>}
                </div>
              )}
              <a href="/afiliados" className={LINK}>
                Cómo funciona la afiliación
                <ArrowRight size={16} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="relative hidden min-h-[420px] items-center justify-center md:flex">
            <div className="absolute h-[360px] w-[360px] rounded-full bg-accent opacity-35 dark:opacity-15" aria-hidden="true" />
            <div className="absolute h-[270px] w-[270px] rounded-full bg-accent opacity-55 dark:opacity-25" aria-hidden="true" />
            <img
              src="/pato-heroe.svg"
              alt="Mascota de PatoBarato, un pato superhéroe"
              width={320}
              height={320}
              loading="lazy"
              className="relative h-[320px] w-[320px] object-contain"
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
      </div>
    </section>
  )
}
