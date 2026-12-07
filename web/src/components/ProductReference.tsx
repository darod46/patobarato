import { storeInfo } from '../lib/stores'
import type { Deal } from '../lib/types'

/**
 * The product's full name in the store and its reference there (Amazon's ASIN, AliExpress's id). The page shows
 * a short name, which can drop the model; people do search by model and by reference.
 */
export function ProductReference({ deal }: { deal: Pick<Deal, 'store' | 'asin' | 'storeTitle' | 'brand' | 'model'> }) {
  const store = storeInfo(deal.store).short
  return (
    <section aria-labelledby="referencia-producto" className="mt-8 rounded-2xl border border-line bg-card p-5 md:p-6">
      <h2 id="referencia-producto" className="font-display text-lg font-bold tracking-[-0.02em] md:text-xl">
        Referencia del producto
      </h2>
      <dl className="mt-3 flex flex-col gap-3 text-sm">
        {deal.storeTitle && (
          <div>
            <dt className="text-muted">{`Nombre completo en ${store}`}</dt>
            <dd className="mt-0.5 leading-relaxed">{deal.storeTitle}</dd>
          </div>
        )}
        {deal.brand && (
          <div>
            <dt className="text-muted">Marca</dt>
            <dd className="mt-0.5 font-semibold">{deal.brand}</dd>
          </div>
        )}
        {deal.model && (
          <div>
            <dt className="text-muted">Modelo</dt>
            <dd className="mt-0.5 font-semibold">{deal.model}</dd>
          </div>
        )}
        <div>
          <dt className="text-muted">{deal.store === 'amazon' ? 'Referencia de Amazon (ASIN)' : `Referencia de ${store}`}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{deal.asin}</dd>
        </div>
      </dl>
    </section>
  )
}
