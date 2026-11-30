import { ArrowRight, BookOpen } from 'lucide-react'
import { guidePath } from '../lib/guides'
import type { GuideSummary } from '../lib/types'
import { GuideCard } from './GuideCard'

/** "Guías relacionadas" block of category and store pages: internal links to evergreen guides. Nothing without guides. */
export function RelatedGuides({ guides, title = 'Guías de compra relacionadas' }: { guides: GuideSummary[]; title?: string }) {
  if (guides.length === 0) return null
  return (
    <section aria-labelledby="guias-relacionadas" className="mt-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="guias-relacionadas" className="font-display text-2xl font-bold tracking-[-0.02em]">
          {title}
        </h2>
        <a
          href="/guias"
          className="inline-flex items-center gap-1.5 font-semibold text-primary hover:text-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Todas las guías
          <ArrowRight size={16} aria-hidden="true" />
        </a>
      </div>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        {guides.map((g) => (
          <li key={g.slug}>
            <GuideCard guide={g} headingLevel={3} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Compact line of guide links under a category's intro, so they show before the long deal list. Nothing without guides. */
export function GuideLinks({ guides }: { guides: GuideSummary[] }) {
  if (guides.length === 0) return null
  return (
    <nav aria-label="Guías de compra de esta categoría" className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
      <span className="font-semibold text-muted">Guías de compra:</span>
      {guides.map((g) => (
        <a
          key={g.slug}
          href={guidePath(g.slug)}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 font-medium text-ink hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <BookOpen size={14} aria-hidden="true" className="text-primary" />
          {g.title}
        </a>
      ))}
    </nav>
  )
}
