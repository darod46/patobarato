import { BookOpen, Rocket } from 'lucide-react'
import { GUIDE_COVER_BG, guideCover } from '../lib/guide-covers'
import { guidePath } from '../lib/guides'
import type { GuideSummary } from '../lib/types'

/** Compact guide card: cover (or a placeholder), category and title. Used on the home and in the /guias listing. */
export function GuideTile({ guide, headingLevel = 3 }: { guide: GuideSummary; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const cover = guideCover(guide.slug, guide.title)
  return (
    <article
      className="theme-light relative flex h-full flex-col overflow-hidden rounded-2xl border border-warm-line focus-within:border-primary hover:border-primary"
      style={{ backgroundColor: GUIDE_COVER_BG }}
    >
      {cover ? (
        <img src={cover.url} alt={cover.alt} width={cover.width} height={cover.height} loading="lazy" className="aspect-video w-full object-cover" />
      ) : (
        <div aria-hidden="true" className="flex aspect-video w-full items-center justify-center text-primary/60">
          <BookOpen size={40} />
        </div>
      )}
      <div className="flex flex-col gap-1.5 p-4">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold tracking-wide text-primary uppercase">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen size={14} aria-hidden="true" />
            {guide.category}
          </span>
          {guide.kind === 'lanzamiento' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] normal-case text-on-primary">
              <Rocket size={12} aria-hidden="true" />
              Lanzamiento
            </span>
          )}
        </p>
        <Heading className="font-display text-lg leading-snug font-bold tracking-[-0.01em]">
          <a
            href={guidePath(guide.slug)}
            className="line-clamp-2 after:absolute after:inset-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {guide.title}
          </a>
        </Heading>
      </div>
    </article>
  )
}
