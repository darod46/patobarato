'use client'

import { Link2, Loader2, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { enqueueJob, useJob } from '../../lib/jobs'
import { createBrowserSupabase } from '../../lib/supabase/browser'

type Props = {
  /** `textError`: the draft was created but DeepSeek could not write its texts. */
  onCreated: (publicationId: string, textError?: string) => void
  onClose: () => void
}

export function NewOfferDialog({ onCreated, onClose }: Props) {
  const [url, setUrl] = useState('')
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

  async function submit(e: FormEvent) {
    e.preventDefault()
    setEnqueueError(null)
    setJobId(null)
    try {
      setJobId(await enqueueJob(createBrowserSupabase(), 'create_offer_from_url', { url: url.trim() }))
    } catch (err) {
      setEnqueueError(err instanceof Error ? err.message : 'No se pudo encolar el trabajo')
    }
  }

  const message = enqueueError ?? (status === 'error' ? (error ?? 'Error desconocido') : null)

  return (
    <div role="dialog" aria-modal="true" aria-label="Nueva oferta desde enlace" className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 backdrop-blur-sm sm:items-center">
      <form onSubmit={submit} className="card w-full max-w-lg space-y-5 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold">Nueva oferta desde enlace</h2>
            <p className="mt-1 text-sm text-muted">
              El bot lee el precio y crea un borrador. DeepSeek escribe el título, la descripción y la categoría.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="btn btn-ghost btn-sm">
            <X aria-hidden size={18} />
          </button>
        </div>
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
          <button type="submit" disabled={pending} className="btn btn-primary">
            <Sparkles aria-hidden size={16} />
            Crear borrador
          </button>
        </div>
      </form>
    </div>
  )
}
