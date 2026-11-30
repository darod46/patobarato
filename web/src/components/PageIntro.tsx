import { CalendarDays } from 'lucide-react'
import Link from 'next/link'
import { eventPath, eventRangeLabel, eventYear } from '../lib/events'
import { renderCopy, type CopyValues } from '../lib/page-copy'
import { faqJsonLd, jsonLdScript } from '../lib/seo'
import type { PageCopy, SiteEvent } from '../lib/types'
import { GuideFaq } from './guides/GuideFaq'
import { Markdown } from './Markdown'

type IntroProps = {
  h1: string
  copy: PageCopy | null
  values: CopyValues
  nextEvent?: SiteEvent | null
  className?: string
  /** Show the whole intro here (pages whose text is the content, like «Sobre nosotros»). */
  full?: boolean
}

/**
 * The editorial intro split for listings: its first paragraph goes above the listing, the rest below it
 * (with the FAQ), so on mobile the deals or guides are not pushed down by several paragraphs of text.
 */
export function splitIntro(md: string): { lead: string; rest: string } {
  const blocks = md.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
  return { lead: blocks[0] ?? '', rest: blocks.slice(1).join('\n\n') }
}

/**
 * Listing heading, next-event line and editorial intro. Rendered on the server and handed to client
 * listings as a ready `ReactNode` slot, so neither the Markdown renderer nor the raw copy reaches the browser.
 */
export function PageIntro({ h1, copy, values, nextEvent, className, full = false }: IntroProps) {
  const rendered = copy ? renderCopy(copy.introMd, values) : ''
  const shown = full ? rendered : splitIntro(rendered).lead
  return (
    <header className={className}>
      <h1 className="font-display text-2xl font-bold tracking-[-0.02em] md:text-[32px]">{h1}</h1>
      {nextEvent && (
        <div data-testid="next-event" className="mt-2 flex items-start gap-2 text-sm text-muted">
          <CalendarDays size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <p className="min-w-0">
            Próximo evento:{' '}
            {/* 12 px padding on the 20 px line gives a 44 px tap target; the negative margin keeps the line height. */}
            <Link
              href={eventPath(nextEvent.slug)}
              className="-my-3 inline-block py-3 font-semibold text-primary hover:underline"
            >
              {nextEvent.name} {eventYear(nextEvent)}
            </Link>{' '}
            ({eventRangeLabel(nextEvent)})
          </p>
        </div>
      )}
      {shown.trim() !== '' && <Markdown source={shown} className="mt-3" />}
    </header>
  )
}

type FaqProps = {
  faq: PageCopy['faq'] | null | undefined
  className?: string
  /** With the page copy, the rest of its intro (all but the first paragraph) goes here, before the questions. */
  copy?: PageCopy | null
  values?: CopyValues
}

/** The editorial FAQ and its FAQPage JSON-LD, placed below the listing. Nothing without questions. */
export function PageFaq({ faq, className = 'mt-12', copy, values = {} }: FaqProps) {
  const rest = copy ? splitIntro(renderCopy(copy.introMd, values)).rest : ''
  const hasFaq = !!faq && faq.length > 0
  if (!hasFaq && rest.trim() === '') return null
  return (
    <div className={className}>
      {rest.trim() !== '' && <Markdown source={rest} className={`max-w-[75ch] text-muted ${hasFaq ? 'mb-10' : ''}`} />}
      {hasFaq && (
        <>
          <GuideFaq faq={faq} />
          <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(faqJsonLd(faq))} />
        </>
      )}
    </div>
  )
}
