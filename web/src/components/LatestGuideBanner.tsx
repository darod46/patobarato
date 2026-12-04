import { ArrowRight, BookOpen, Sparkles } from 'lucide-react'
import { timeAgo } from '../lib/format'
import { GUIDE_COVER_BG, guideCover } from '../lib/guide-covers'
import { guidePath } from '../lib/guides'
import type { GuideSummary } from '../lib/types'

type Props = {
  guide: GuideSummary
  now: Date
  /** At the top of the page the cover is the largest image: load it eagerly with high priority. */
  priority?: boolean
  /** Bottom padding of the section. */
  className?: string
}

/** A guide counts as new for a week after publication. */
export const NEW_GUIDE_DAYS = 7

/** Home banner pointing to the newest published guide, with its illustrated cover when it has one. */
export function LatestGuideBanner({ guide, now, priority = false, className = 'pb-12 md:pb-16' }: Props) {
  const cover = guideCover(guide.slug, guide.title)
  const href = guidePath(guide.slug)
  const isNew = now.getTime() - new Date(guide.publishedAt).getTime() < NEW_GUIDE_DAYS * 86_400_000
  return (
    <section aria-labelledby="ultima-guia" className={`mx-auto max-w-[1200px] px-4 md:px-8 ${className}`}>
      <div
        className="theme-light relative grid overflow-hidden rounded-3xl border border-warm-line md:grid-cols-[minmax(0,1fr)_minmax(380px,55%)]"
        style={{ backgroundColor: GUIDE_COVER_BG }}
      >
        <div className="order-2 flex flex-col justify-center gap-3 p-6 md:order-1 md:p-10">
          <p className="flex flex-wrap items-center gap-2 text-xs font-bold tracking-wide text-primary uppercase">
            <span className="inline-flex items-center gap-1.5">
              <BookOpen size={14} aria-hidden="true" />
              {`${guide.kind === 'lanzamiento' ? 'Último lanzamiento' : 'Última guía'} · ${guide.category}`}
            </span>
            {isNew && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] text-on-primary">
                <Sparkles size={12} aria-hidden="true" />
                Nueva
              </span>
            )}
          </p>
          <h2 id="ultima-guia" className="font-display text-2xl leading-tight font-bold tracking-[-0.02em] md:text-[34px]">
            {guide.title}
          </h2>
          {guide.subtitle && <p className="max-w-[52ch] text-muted md:text-lg">{guide.subtitle}</p>}
          <p className="text-sm text-muted">{`Publicada ${timeAgo(guide.publishedAt, now)} · ${guide.readingMinutes} min de lectura`}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
            <a
              href={href}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-on-primary hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary after:absolute after:inset-0 after:content-['']"
            >
              Leer la guía
              <ArrowRight size={18} aria-hidden="true" />
            </a>
            <a
              href="/guias"
              className="relative z-10 inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Todas las guías
            </a>
          </div>
        </div>
        {cover && (
          <img
            src={cover.url}
            alt={cover.alt}
            width={cover.width}
            height={cover.height}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : undefined}
            className="order-1 aspect-video w-full object-cover md:order-2 md:h-full"
          />
        )}
      </div>
    </section>
  )
}
