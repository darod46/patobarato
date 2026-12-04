import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { GuideSummary } from '../lib/types'
import { GuideTile } from './GuideTile'
import { LatestGuideBanner } from './LatestGuideBanner'

const guide: GuideSummary = {
  slug: 'freidoras-de-aire-menos-100',
  title: 'Freidoras de aire por menos de 100 €',
  subtitle: 'Sub',
  category: 'Hogar',
  author: 'el Pato',
  readingMinutes: 5,
  publishedAt: '2026-11-23T06:00:00Z',
  updatedAt: '2026-11-23T06:00:00Z',
  items: 5,
  pricesCheckedAt: null,
  kind: 'compra',
}
const ALT = 'El pato de PatoBarato con el producto de la guía: Freidoras de aire por menos de 100 €'

// Search engines (Bing Webmaster Tools) report covers without alt text; every cover describes itself.
describe('guide covers in cards carry alt text', () => {
  it('GuideTile', () => {
    render(<GuideTile guide={guide} />)
    expect(document.querySelector('img')).toHaveAttribute('alt', ALT)
  })
  it('LatestGuideBanner', () => {
    render(<LatestGuideBanner guide={guide} now={new Date('2026-11-24T10:00:00Z')} />)
    expect(document.querySelector('img')).toHaveAttribute('alt', ALT)
  })
})
