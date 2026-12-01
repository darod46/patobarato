'use client'

import { useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

type Props = { label: string; value: string; onChange: (next: string) => void; rows?: number }

/** Markdown textarea with an Editar / Vista previa toggle. Raw HTML is never rendered (no rehype-raw). */
export function MarkdownField({ label, value, onChange, rows = 8 }: Props) {
  const [preview, setPreview] = useState(false)
  const tab = (active: boolean) =>
    `min-h-9 rounded-md px-3 text-sm font-medium transition-colors ${active ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <div className="seg" role="group" aria-label={`Modo de ${label}`}>
          <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)} className={tab(!preview)}>
            Editar
          </button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview(true)} className={tab(preview)}>
            Vista previa
          </button>
        </div>
      </div>
      {preview ? (
        <div data-testid="markdown-preview" className="prose min-h-24 max-w-none rounded-lg border border-line bg-white p-3 text-sm">
          <Markdown remarkPlugins={[remarkGfm]}>{value}</Markdown>
        </div>
      ) : (
        <textarea
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          className="field py-2 font-mono"
        />
      )}
    </div>
  )
}
