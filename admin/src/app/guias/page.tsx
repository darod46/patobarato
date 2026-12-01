'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ListPanelLayout, usePanelId } from '../../components/ListPanelLayout'
import { guideStatusLabel } from '../../lib/guide-dates'
import { listGuides, type GuideFilter, type GuideRow } from '../../lib/guides'
import { createBrowserSupabase } from '../../lib/supabase/browser'
import { GuidePanel } from './GuidePanel'

const FILTERS: { id: GuideFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'published', label: 'Publicados' },
  { id: 'draft', label: 'Borradores' },
]

function Guias() {
  const [filter, setFilter] = useState<GuideFilter>('all')
  const [rows, setRows] = useState<GuideRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [openId, setOpenId] = usePanelId()
  const client = useRef<ReturnType<typeof createBrowserSupabase> | null>(null)

  useEffect(() => {
    let cancelled = false
    client.current ??= createBrowserSupabase()
    listGuides(client.current, { filter })
      .then((r) => {
        if (cancelled) return
        setRows(r)
        setError(null)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudieron cargar las guías')
      })
    return () => {
      cancelled = true
    }
  }, [filter, version])

  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  const list = (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">Guías</h1>
        <button type="button" onClick={() => setOpenId('new')} className="btn btn-primary">
          + Nueva guía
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
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {rows === null && !error && <p role="status">Cargando…</p>}
      {rows?.length === 0 && <p>No hay guías.</p>}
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
                  {r.category}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted">{guideStatusLabel(r.status, r.publishedAt, new Date())}</span>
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
          <GuidePanel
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

export default function GuiasPage() {
  return (
    <Suspense>
      <Guias />
    </Suspense>
  )
}
