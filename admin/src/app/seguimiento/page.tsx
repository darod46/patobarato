'use client'

import { useEffect, useMemo, useState } from 'react'
import { listAlertRequests, priceChangePct, summarizeAlertRequests, type AlertRequest } from '../../lib/alert-requests'
import { formatPrice } from '../../lib/money'
import { storeName } from '../../lib/stores'
import { createBrowserSupabase } from '../../lib/supabase/browser'

const DAYS = 30

const madridShort = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** The product's last price, with how much it moved since the link was sent (green: cheaper now). */
function CurrentPrice({ row }: { row: AlertRequest }) {
  if (row.currentPrice === null) return <span className="text-muted">Sin precio</span>
  const change = priceChangePct(row.price, row.currentPrice)
  return (
    <span title={row.currentPriceAt ? `Leído el ${madridShort.format(new Date(row.currentPriceAt))}` : undefined}>
      {`${formatPrice(row.currentPrice)} €`}
      {change !== null && (
        <span className={`ml-1.5 text-xs font-semibold ${change < 0 ? 'text-success' : 'text-danger'}`}>
          {`${change > 0 ? '+' : '−'}${Math.abs(change)} %`}
        </span>
      )}
    </span>
  )
}

/** The links people send to @patobaratobot: which products, at what price, and whether they followed them. */
export default function SeguimientoPage() {
  const [rows, setRows] = useState<AlertRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    listAlertRequests(createBrowserSupabase(), DAYS)
      .then((r) => {
        if (!cancelled) setRows(r)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudieron cargar los enlaces')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const summary = useMemo(() => (rows ? summarizeAlertRequests(rows) : null), [rows])

  return (
    <section className="space-y-3">
      <h1 className="page-title">Seguimiento de precios</h1>
      <p className="text-sm text-muted">Enlaces enviados a @patobaratobot en los últimos {DAYS} días.</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {rows === null && !error && <p role="status">Cargando…</p>}
      {rows && rows.length === 0 && <p>Nadie ha enviado enlaces todavía</p>}
      {rows && summary && rows.length > 0 && (
        <>
          <p data-testid="summary" className="text-sm text-ink">
            {`${summary.total} enlaces de ${summary.people} personas · ${summary.products} productos distintos · ${summary.followed} en seguimiento · ${summary.notices} avisos enviados`}
          </p>
          <div className="card overflow-x-auto p-4">
            <table className="w-full text-sm">
              <caption className="sr-only">Enlaces enviados al bot de seguimiento</caption>
              <thead>
                <tr className="border-b border-line text-left">
                  <th scope="col" className="py-2 pr-3">Fecha</th>
                  <th scope="col" className="px-2 py-2">Producto</th>
                  <th scope="col" className="px-2 py-2">Tienda</th>
                  <th scope="col" className="px-2 py-2 text-right">Precio inicial</th>
                  <th scope="col" className="px-2 py-2 text-right">Precio actual</th>
                  <th scope="col" className="px-2 py-2">Seguimiento</th>
                  <th scope="col" className="px-2 py-2">Avisos enviados</th>
                  <th scope="col" className="px-2 py-2">Usuario</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line align-top">
                    <td className="whitespace-nowrap py-2 pr-3 text-muted">{madridShort.format(new Date(r.createdAt))}</td>
                    <td className="px-2 py-2">
                      <span className="line-clamp-2 font-medium text-ink">{r.title}</span>
                      <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs">
                        {r.pageUrl && (
                          <a href={r.pageUrl} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
                            Ficha en la web
                          </a>
                        )}
                        {r.storeUrl && (
                          <a href={r.storeUrl} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
                            Abrir en la tienda
                          </a>
                        )}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <span className="badge">{storeName(r.store)}</span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                      {r.price === null ? <span className="text-muted">Sin precio</span> : `${formatPrice(r.price)} €`}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                      <CurrentPrice row={r} />
                    </td>
                    <td className="px-2 py-2">
                      <span className={`badge ${r.followed ? 'badge-success' : ''}`}>{r.followed ? 'Sí' : 'No'}</span>
                    </td>
                    <td className="px-2 py-2">
                      {r.notices === 0 ? (
                        <span className="text-muted">Ninguno</span>
                      ) : (
                        <>
                          <span className="font-medium text-ink">{r.notices === 1 ? '1 aviso' : `${r.notices} avisos`}</span>
                          {r.lastNoticeAt && (
                            <span className="block text-xs text-muted">
                              {`${r.notices === 1 ? 'El' : 'Último, el'} ${madridShort.format(new Date(r.lastNoticeAt))}`}
                              {r.lastNoticePrice !== null && ` · a ${formatPrice(r.lastNoticePrice)} €`}
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-2 py-2 font-mono text-xs text-muted">{r.user}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
