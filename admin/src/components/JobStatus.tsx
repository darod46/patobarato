'use client'

import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { useJob } from '../lib/jobs'

export function JobStatus({ jobId, onRetry }: { jobId: number | null; onRetry: () => void }) {
  const { status, error, stuck } = useJob(jobId)
  if (jobId === null || status === null) return null

  if (status === 'done') {
    return (
      <p role="status" className="flex items-center gap-2 text-sm font-medium text-success">
        <CheckCircle2 aria-hidden size={16} />
        Hecho
      </p>
    )
  }

  if (status === 'error') {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-danger-line bg-danger-soft p-3 text-sm text-danger">
        <AlertCircle aria-hidden size={16} />
        <p className="flex-1">Error: {error}</p>
        <button type="button" onClick={onRetry} className="btn btn-secondary btn-sm">
          Reintentar
        </button>
      </div>
    )
  }

  return (
    <div role="status" className="flex items-center gap-2 text-sm text-muted">
      <Loader2 aria-hidden size={16} className="animate-spin" />
      <p>Enviando…</p>
      {stuck && <p className="font-medium text-danger">El bot no responde</p>}
    </div>
  )
}
