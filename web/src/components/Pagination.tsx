import { ChevronLeft, ChevronRight } from 'lucide-react'
import { pageWindow } from '../lib/guides'

type Props = {
  current: number
  total: number
  /** URL of each page (1-based). */
  pathFor: (page: number) => string
}

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const BOX = `inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-sm font-semibold ${FOCUS}`

/** Server-rendered page links (no JavaScript): previous, the page numbers and next. Nothing with a single page. */
export function Pagination({ current, total, pathFor }: Props) {
  if (total <= 1) return null
  return (
    <nav aria-label="Paginación" className="mt-10 flex flex-wrap items-center justify-center gap-1.5">
      {current > 1 && (
        <a href={pathFor(current - 1)} rel="prev" className={`${BOX} gap-1 text-primary hover:bg-primary-soft`}>
          <ChevronLeft size={18} aria-hidden="true" />
          Anterior
        </a>
      )}
      <ul className="flex flex-wrap items-center gap-1.5">
        {pageWindow(current, total).map((page, i) =>
          page === null ? (
            <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-muted">
              …
            </li>
          ) : (
            <li key={page}>
              <a
                href={pathFor(page)}
                aria-current={page === current ? 'page' : undefined}
                aria-label={`Página ${page}`}
                className={`${BOX} ${page === current ? 'bg-primary text-on-primary' : 'border border-line text-ink hover:border-primary'}`}
              >
                {page}
              </a>
            </li>
          ),
        )}
      </ul>
      {current < total && (
        <a href={pathFor(current + 1)} rel="next" className={`${BOX} gap-1 text-primary hover:bg-primary-soft`}>
          Siguiente
          <ChevronRight size={18} aria-hidden="true" />
        </a>
      )}
    </nav>
  )
}
