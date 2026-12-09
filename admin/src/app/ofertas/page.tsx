'use client'

import { AlertTriangle, CheckCircle2, ImageOff, Plus, Search, Trash2 } from 'lucide-react'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ListPanelLayout, usePanelId } from '../../components/ListPanelLayout'
import { formatPrice } from '../../lib/money'
import { deleteDrafts, listOffers, type OfferFilter, type OfferRow } from '../../lib/offers'
import { storeName } from '../../lib/stores'
import { dealEndText } from '../../lib/telegram-format'
import { createBrowserSupabase } from '../../lib/supabase/browser'
import { NewOfferDialog } from './NewOfferDialog'
import { OfferPanel } from './OfferPanel'

const FILTERS: { id: OfferFilter; label: string }[] = [
  { id: 'active', label: 'Activas' },
  { id: 'draft', label: 'Borradores' },
  { id: 'ended', label: 'Terminadas' },
]

const madridShort = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

function Thumb({ url }: { url: string | null }) {
  const [failed, setFailed] = useState(false)
  if (!url || failed) {
    return (
      <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted">
        <ImageOff size={18} />
      </span>
    )
  }
  return (
    <img
      src={`/api/imagen?url=${encodeURIComponent(url)}`}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-12 shrink-0 rounded-lg border border-line bg-white object-contain p-0.5"
    />
  )
}

function Ofertas() {
  const [filter, setFilter] = useState<OfferFilter>('active')
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [rows, setRows] = useState<OfferRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; warn: boolean } | null>(null)
  const [version, setVersion] = useState(0)
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [deleting, setDeleting] = useState(false)
  const [openId, setOpenId] = usePanelId()
  const client = useRef<ReturnType<typeof createBrowserSupabase> | null>(null)
  const db = () => (client.current ??= createBrowserSupabase())

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    let cancelled = false
    client.current ??= createBrowserSupabase()
    listOffers(client.current, { filter, q: debouncedQ })
      .then((r) => {
        if (cancelled) return
        setRows(r)
        setError(null)
        // Keep only the selected drafts that are still in the list.
        setSelected((prev) => new Set(r.filter((row) => prev.has(row.id)).map((row) => row.id)))
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudieron cargar las ofertas')
      })
    return () => {
      cancelled = true
    }
  }, [filter, debouncedQ, version])

  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  const drafts = filter === 'draft'
  const allSelected = rows !== null && rows.length > 0 && rows.every((r) => selected.has(r.id))

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function discardSelected() {
    const ids = [...selected]
    if (ids.length === 0) return
    const label = ids.length === 1 ? 'este borrador' : `estos ${ids.length} borradores`
    if (!window.confirm(`¿Descartar ${label}? Se eliminan y no se puede deshacer.`)) return
    setDeleting(true)
    try {
      await deleteDrafts(db(), ids)
      if (openId && ids.includes(Number(openId))) setOpenId(null)
      setSelected(new Set())
      setNotice({ text: ids.length === 1 ? 'Borrador descartado.' : `${ids.length} borradores descartados.`, warn: false })
      refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron descartar los borradores')
    } finally {
      setDeleting(false)
    }
  }

  const list = (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Ofertas</h1>
          <p className="page-subtitle">Publicaciones del canal y de la web. Pega un enlace para crear un borrador.</p>
        </div>
        <button type="button" onClick={() => setCreating(true)} className="btn btn-primary">
          <Plus aria-hidden size={18} />
          Nueva desde enlace
        </button>
      </div>

      {notice && (
        <p
          role="status"
          className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
            notice.warn ? 'border-warm-line bg-warm text-accent-ink' : 'border-success/20 bg-success-soft text-success'
          }`}
        >
          {notice.warn ? (
            <AlertTriangle aria-hidden size={16} className="mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 aria-hidden size={16} className="mt-0.5 shrink-0" />
          )}
          <span className="flex-1">{notice.text}</span>
          <button type="button" className="font-medium underline" onClick={() => setNotice(null)}>
            Cerrar
          </button>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="seg" role="group" aria-label="Filtro">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => {
                setFilter(f.id)
                setRows(null)
                setSelected(new Set())
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="relative min-w-56 flex-1">
          <Search aria-hidden size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por título"
            aria-label="Buscar"
            className="field pl-9"
          />
        </label>
      </div>

      {drafts && rows !== null && rows.length > 0 && (
        <div className="flex min-h-11 flex-wrap items-center gap-3 rounded-lg border border-line bg-white px-4 py-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={allSelected}
              onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))}
            />
            Seleccionar todos
          </label>
          <span className="text-sm text-muted">{selected.size > 0 ? `${selected.size} seleccionados` : `${rows.length} borradores`}</span>
          <button
            type="button"
            className="btn btn-danger btn-sm ml-auto"
            disabled={selected.size === 0 || deleting}
            onClick={() => void discardSelected()}
          >
            <Trash2 aria-hidden size={16} />
            Descartar seleccionados
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {rows === null && !error && (
        <p role="status" className="text-sm text-muted">
          Cargando…
        </p>
      )}
      {rows?.length === 0 && <p className="card p-8 text-center text-sm text-muted">No hay ofertas.</p>}
      {rows !== null && rows.length > 0 && (
        <ul className="list-card">
          {rows.map((r) => (
            <li key={r.id} className={`flex items-stretch ${openId === String(r.id) ? 'bg-primary-soft' : ''}`}>
              {drafts && (
                <label className="flex shrink-0 items-center pl-4">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={selected.has(r.id)}
                    onChange={() => toggle(r.id)}
                    aria-label={`Seleccionar ${r.title}`}
                  />
                </label>
              )}
              <button type="button" onClick={() => setOpenId(String(r.id))} aria-current={openId === String(r.id)} className="list-row">
                <span className="flex min-w-0 items-center gap-3">
                  <Thumb url={r.imageUrl} />
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm font-medium text-ink">{r.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <span className="badge">{storeName(r.store)}</span>
                      {r.channel === 'web' && <span className="badge badge-primary">Solo web</span>}
                      <span>{madridShort.format(new Date(r.publishedAt))}</span>
                      {r.dealEndsAt && new Date(r.dealEndsAt).getTime() > Date.now() && (
                        <span className="badge badge-warn">{`Termina ${dealEndText(r.dealEndsAt, new Date().toISOString())}`}</span>
                      )}
                    </span>
                  </span>
                </span>
                <span className="price shrink-0 text-base font-semibold text-ink">{formatPrice(r.price)} €</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <>
      <ListPanelLayout
        list={list}
        panel={
          openId ? (
            <OfferPanel
              id={openId}
              onChanged={refresh}
              onDiscarded={() => {
                setOpenId(null)
                setNotice({ text: 'Borrador descartado.', warn: false })
              }}
            />
          ) : null
        }
        onClose={() => setOpenId(null)}
      />
      {creating && (
        <NewOfferDialog
          onClose={() => setCreating(false)}
          onCreated={(id, textError) => {
            setCreating(false)
            setFilter('draft')
            setNotice(textError ? { text: `Borrador creado. ${textError}.`, warn: true } : null)
            refresh()
            setOpenId(id)
          }}
        />
      )}
    </>
  )
}

export default function OfertasPage() {
  return (
    <Suspense>
      <Ofertas />
    </Suspense>
  )
}
