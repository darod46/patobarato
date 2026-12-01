'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ListPanelLayout, usePanelId } from '../../components/ListPanelLayout'
import { listCoupons, type CouponFilter, type CouponRow } from '../../lib/coupons'
import { isoToMadridLocal } from '../../lib/dates'
import { storeName } from '../../lib/stores'
import { createBrowserSupabase } from '../../lib/supabase/browser'
import { CouponPanel } from './CouponPanel'

const FILTERS: { id: CouponFilter; label: string }[] = [
  { id: 'active', label: 'Activos' },
  { id: 'expired', label: 'Caducados' },
  { id: 'all', label: 'Todos' },
]

function Cupones() {
  const [filter, setFilter] = useState<CouponFilter>('active')
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [rows, setRows] = useState<CouponRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [openId, setOpenId] = usePanelId()
  const client = useRef<ReturnType<typeof createBrowserSupabase> | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    let cancelled = false
    client.current ??= createBrowserSupabase()
    listCoupons(client.current, { filter, q: debouncedQ })
      .then((r) => {
        if (cancelled) return
        setRows(r)
        setError(null)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudieron cargar los cupones')
      })
    return () => {
      cancelled = true
    }
  }, [filter, debouncedQ, version])

  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  const list = (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">Cupones</h1>
        <button type="button" onClick={() => setOpenId('new')} className="btn btn-primary">
          + Nuevo cupón
        </button>
      </div>
      <div className="seg" role="group" aria-label="Filtro">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => {
              setFilter(f.id)
              setRows(null)
            }}
          >
            {f.label}
          </button>
        ))}
      </div>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar por título o código"
        aria-label="Buscar"
        className="field"
      />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {rows === null && !error && <p role="status">Cargando…</p>}
      {rows?.length === 0 && <p>No hay cupones.</p>}
      <ul className="list-card">
        {rows?.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => setOpenId(String(r.id))}
              aria-current={openId === String(r.id)}
              className="list-row"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{r.title}</span>
                <span className="block text-xs text-muted">
                  {storeName(r.store)} · {r.code}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted">
                {!r.active ? 'Inactivo' : r.expiresAt ? `Caduca ${isoToMadridLocal(r.expiresAt).slice(0, 10)}` : 'Sin caducidad'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <ListPanelLayout
      list={list}
      panel={
        openId ? (
          <CouponPanel
            id={openId}
            onChanged={refresh}
            onSaved={(id) => {
              refresh()
              setOpenId(String(id))
            }}
          />
        ) : null
      }
      onClose={() => setOpenId(null)}
    />
  )
}

export default function CuponesPage() {
  return (
    <Suspense>
      <Cupones />
    </Suspense>
  )
}
