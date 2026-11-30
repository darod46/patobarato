import { ArrowRight } from 'lucide-react'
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
