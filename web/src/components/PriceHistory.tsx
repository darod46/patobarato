import { History } from 'lucide-react'
import { formatDayMonth, formatLongDate, formatPrice } from '../lib/format'
import { summarizePriceHistory, type PricePoint } from '../lib/price-history'

/** Short date with year (e.g. "20 nov 2026") in Madrid time. */
function shortDate(iso: string): string {
  const year = new Date(iso).toLocaleDateString('es-ES', { year: 'numeric', timeZone: 'Europe/Madrid' })
  return `${formatDayMonth(iso)} ${year}`
}

const MAX_ROWS = 10

/**
 * The product's publications on PatoBarato: how many, since when, the lowest and highest published price and the
 * latest ones. Built only from our own publications (no estimates); without prices (Amazon) it lists the dates.
 */
export function PriceHistory({ points }: { points: PricePoint[] }) {
  const s = summarizePriceHistory(points)
  if (!s) return null
  const latest = [...points].reverse().slice(0, MAX_ROWS)
  const withPrices = s.lowest !== null && s.highest !== null

  let summary: string
  if (s.count === 1) summary = `Es la primera vez que publicamos este producto, el ${formatLongDate(s.first)}.`
  else {
    summary = `Lo hemos publicado ${s.count} veces desde el ${formatLongDate(s.first)}.`
    if (withPrices && s.lowest!.price !== s.highest!.price)
      summary += ` El precio más bajo fue ${formatPrice(s.lowest!.price)} (${formatDayMonth(s.lowest!.at)}) y el más alto, ${formatPrice(s.highest!.price)} (${formatDayMonth(s.highest!.at)}).`
    else if (withPrices) summary += ` Siempre al mismo precio, ${formatPrice(s.lowest!.price)}.`
  }

  return (
    <section aria-labelledby="historial-precio" className="mt-12 rounded-2xl border border-line bg-card p-5 md:p-6">
      <h2 id="historial-precio" className="flex items-center gap-2 font-display text-xl font-bold tracking-[-0.02em] md:text-2xl">
        <History size={22} aria-hidden="true" className="text-primary" />
        Historial de precio en PatoBarato
      </h2>
      <p className="mt-3 leading-relaxed">
        {summary}
        {s.currentIsLowest && ' Es el precio más bajo que hemos publicado.'}
      </p>
      {s.count > 1 &&
        (withPrices ? (
          <table className="mt-4 w-full max-w-md text-sm">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th scope="col" className="py-2 font-semibold">Fecha</th>
                <th scope="col" className="py-2 text-right font-semibold">Precio</th>
              </tr>
            </thead>
            <tbody>
              {latest.map((p, i) => (
                <tr key={`${p.publishedAt}-${i}`} className="border-b border-line last:border-0">
                  <td className="py-2">{shortDate(p.publishedAt)}</td>
                  <td className="py-2 text-right font-semibold tabular-nums">{p.price === null ? '—' : formatPrice(p.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <ul className="mt-4 flex flex-wrap gap-2 text-sm">
            {latest.map((p, i) => (
              <li key={`${p.publishedAt}-${i}`} className="rounded-full bg-surface px-3 py-1 text-muted">
                {shortDate(p.publishedAt)}
              </li>
            ))}
          </ul>
        ))}
      {withPrices && (
        <p className="mt-3 text-xs text-muted">
          Son los precios a los que lo hemos publicado; la tienda puede haber tenido otros entre medias.
        </p>
      )}
    </section>
  )
}
