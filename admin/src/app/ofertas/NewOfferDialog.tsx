'use client'

import { Link2, Loader2, Search, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { listFeeds, searchCatalog, type CatalogFeed, type CatalogProduct } from '../../lib/catalog'
import { enqueueJob, useJob } from '../../lib/jobs'
import { formatPrice } from '../../lib/money'
import { storeName } from '../../lib/stores'
import { createBrowserSupabase } from '../../lib/supabase/browser'

type Props = {
  /** `textError`: the draft was created but DeepSeek could not write its texts. */
  onCreated: (publicationId: string, textError?: string) => void
  onClose: () => void
}

type Mode = 'link' | 'feed'

const MODES: { id: Mode; label: string }[] = [
  { id: 'link', label: 'Desde enlace' },
  { id: 'feed', label: 'Desde el feed' },
]
const SEARCH_DELAY_MS = 300

export function NewOfferDialog({ onCreated, onClose }: Props) {
  const [mode, setMode] = useState<Mode>('link')
  const [url, setUrl] = useState('')
  const [feedUrl, setFeedUrl] = useState<string | null>(null)
  const [jobId, setJobId] = useState<number | null>(null)
  const [enqueueError, setEnqueueError] = useState<string | null>(null)
  const { status, error, result, stuck } = useJob(jobId)
  const handled = useRef<number | null>(null)

  useEffect(() => {
    if (jobId === null || status !== 'done' || handled.current === jobId) return
    const publicationId = result?.publication_id
    if (publicationId === undefined || publicationId === null) return
    handled.current = jobId
    const textError: unknown = result?.text_error
    if (typeof textError === 'string') onCreated(String(publicationId), textError)
    else onCreated(String(publicationId))
  }, [jobId, status, result, onCreated])

  const pending = jobId !== null && status !== 'error' && status !== 'done'
  const chosen = mode === 'link' ? url.trim() : feedUrl

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!chosen) return
    setEnqueueError(null)
    setJobId(null)
    try {
      setJobId(await enqueueJob(createBrowserSupabase(), 'create_offer_from_url', { url: chosen }))
    } catch (err) {
      setEnqueueError(err instanceof Error ? err.message : 'No se pudo encolar el trabajo')
    }
  }

  const message = enqueueError ?? (status === 'error' ? (error ?? 'Error desconocido') : null)

  return (
    <div role="dialog" aria-modal="true" aria-label="Nueva oferta" className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 backdrop-blur-sm sm:items-center">
      <form onSubmit={submit} className="card flex max-h-full w-full max-w-lg flex-col gap-5 overflow-y-auto p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold">Nueva oferta</h2>
            <p className="mt-1 text-sm text-muted">
              El bot lee el precio y crea un borrador. DeepSeek escribe el título, la descripción y la categoría.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="btn btn-ghost btn-sm">
            <X aria-hidden size={18} />
          </button>
        </div>
        <div role="tablist" aria-label="Origen de la oferta" className="seg self-start">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => setMode(m.id)}
              className={`min-h-9 rounded-md px-3 text-sm font-medium transition-colors ${mode === m.id ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
        {mode === 'link' ? (
          <label className="block text-sm font-medium">
            Enlace del producto
            <span className="relative mt-1 block">
              <Link2 aria-hidden size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input
                type="url"
                required
                autoFocus
                value={url}
                placeholder="https://www.amazon.es/dp/…"
                onChange={(e) => setUrl(e.target.value)}
                className="field pl-9"
              />
            </span>
          </label>
        ) : (
          <FeedPicker selected={feedUrl} onSelect={setFeedUrl} />
        )}
        {pending && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted">
            <Loader2 aria-hidden size={16} className="animate-spin" />
            Creando borrador…{stuck && ' El bot no responde todavía.'}
          </p>
        )}
        {message && (
          <p role="alert" className="text-sm text-danger">
            {message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancelar
          </button>
          <button type="submit" disabled={pending || !chosen} className="btn btn-primary">
            <Sparkles aria-hidden size={16} />
            Crear borrador
          </button>
        </div>
      </form>
    </div>
  )
}

/** Store, search box and the matching products of that store's feed; the chosen one's link is the draft's. */
function FeedPicker({ selected, onSelect }: { selected: string | null; onSelect: (url: string | null) => void }) {
  const [feeds, setFeeds] = useState<CatalogFeed[] | null>(null)
  const [store, setStore] = useState('')
  const [query, setQuery] = useState('')
  const [onlySale, setOnlySale] = useState(false)
  const [products, setProducts] = useState<CatalogProduct[] | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    listFeeds(createBrowserSupabase())
      .then((found) => {
        if (cancelled) return
        setFeeds(found)
        setStore((current) => current || (found[0]?.store ?? ''))
      })
      .catch((err: unknown) => {
        if (!cancelled) setFailure(err instanceof Error ? err.message : 'No se pudieron leer los feeds')
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!store) return
    let cancelled = false
    // Typing waits a moment; the first list of a store does not.
    const timer = setTimeout(
      () => {
        searchCatalog(createBrowserSupabase(), { store, query: query.trim(), onlySale })
          .then((found) => {
            if (cancelled) return
            setFailure(null)
            setProducts(found)
          })
          .catch((err: unknown) => {
            if (!cancelled) setFailure(err instanceof Error ? err.message : 'No se pudo leer el feed')
          })
      },
      query ? SEARCH_DELAY_MS : 0,
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [store, query, onlySale])

  if (failure && feeds === null) {
    return (
      <p role="alert" className="text-sm text-danger">
        {failure}
      </p>
    )
  }
  if (feeds === null) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted">
        <Loader2 aria-hidden size={16} className="animate-spin" />
        Leyendo los feeds…
      </p>
    )
  }
  if (feeds.length === 0) {
    return <p className="text-sm text-muted">Ninguna tienda tiene todavía productos de feed. El bot los descarga una vez al día.</p>
  }

  const feed = feeds.find((f) => f.store === store)

  function change<T>(set: (value: T) => void, value: T) {
    set(value)
    setProducts(null)
    onSelect(null)
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <label className="block text-sm font-medium">
          Tienda
          <select value={store} onChange={(e) => change(setStore, e.target.value)} className="field mt-1">
            {feeds.map((f) => (
              <option key={f.store} value={f.store}>
                {storeName(f.store)} ({f.products})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Buscar en el feed
          <span className="relative mt-1 block">
            <Search aria-hidden size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input type="search" value={query} placeholder="Nombre del producto" onChange={(e) => change(setQuery, e.target.value)} className="field pl-9" />
          </span>
        </label>
      </div>
      <label className="flex min-h-9 items-center gap-2 text-sm">
        <input type="checkbox" checked={onlySale} onChange={(e) => change(setOnlySale, e.target.checked)} />
        Solo rebajados
      </label>
      {feed?.lastError && (
        <p className="text-sm text-accent-ink">La última descarga del feed falló: los productos pueden ser de una descarga anterior.</p>
      )}
      {failure && (
        <p role="alert" className="text-sm text-danger">
          {failure}
        </p>
      )}
      {products === null && !failure && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted">
          <Loader2 aria-hidden size={16} className="animate-spin" />
          Buscando…
        </p>
      )}
      {products !== null && products.length === 0 && <p className="text-sm text-muted">Ningún producto coincide.</p>}
      {products !== null && products.length > 0 && (
        <ul className="max-h-72 space-y-1 overflow-y-auto rounded-lg border border-line p-1">
          {products.map((p) => (
            <li key={p.id}>
              <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-md p-2 text-sm ${selected === p.url ? 'bg-primary-soft' : 'hover:bg-surface'}`}>
                <input type="radio" name="feed-product" aria-label={p.title} checked={selected === p.url} onChange={() => onSelect(p.url)} />
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt="" loading="lazy" className="size-10 shrink-0 rounded border border-line bg-white object-contain" />
                ) : (
                  <span aria-hidden className="size-10 shrink-0 rounded border border-line bg-surface" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-medium">{p.title}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-muted">
                    <span className="font-semibold text-ink">{formatPrice(p.price)} €</span>
                    {p.previousPrice !== null && <s>{formatPrice(p.previousPrice)} €</s>}
                    {p.discountPct !== null && p.discountPct > 0 && <span className="badge badge-success">-{p.discountPct} %</span>}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">Precios del feed de la tienda. Al crear el borrador el bot vuelve a leer el precio en la página.</p>
    </div>
  )
}
