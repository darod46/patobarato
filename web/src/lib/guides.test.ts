import { describe, expect, it } from 'vitest'
import type { GuideCoupon, GuideStoreOffer } from './types'
import { bestOffer, discountPct, finalPrice, freshnessLabel, guidePath, guidesPageCount, guidesPagePath, hasFreshPrices, isGuideIndexable, isLowest, isRecent, pageWindow, splitSections } from './guides'

const now = new Date('2026-11-07T12:00:00Z')
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString()

const coupon = (over: Partial<GuideCoupon> = {}): GuideCoupon => ({
  code: 'X',
  title: 't',
  expiresAt: null,
  discountAmount: null,
  discountPct: null,
  minPurchase: null,
  ...over,
})

const offer = (over: Partial<GuideStoreOffer> = {}): GuideStoreOffer => ({
  store: 'amazon',
  externalId: 'e',
  url: 'https://x',
  affiliateUrl: 'https://aff.example/x',
  note: null,
  productId: 1,
  price: 100,
  previousPrice: null,
  currency: 'EUR',
  checkedAt: hoursAgo(1),
  priceError: false,
  previousMinPrice: null,
  coupon: null,
  ...over,
})

describe('finalPrice', () => {
  it('returns null without price or coupon value', () => {
    expect(finalPrice(null, coupon({ discountAmount: 5 }), now)).toBeNull()
    expect(finalPrice(100, null, now)).toBeNull()
    expect(finalPrice(100, coupon(), now)).toBeNull()
  })
  it('applies an amount coupon', () => {
    expect(finalPrice(100, coupon({ discountAmount: 6 }), now)).toBe(94)
  })
  it('applies a pct coupon rounded to cents', () => {
    expect(finalPrice(19.99, coupon({ discountPct: 15 }), now)).toBe(16.99)
  })
  it('is null when minPurchase is not met', () => {
    expect(finalPrice(30, coupon({ discountAmount: 6, minPurchase: 40 }), now)).toBeNull()
    expect(finalPrice(40, coupon({ discountAmount: 6, minPurchase: 40 }), now)).toBe(34)
  })
  it('is null when expired', () => {
    expect(finalPrice(100, coupon({ discountAmount: 6, expiresAt: hoursAgo(1) }), now)).toBeNull()
    expect(finalPrice(100, coupon({ discountAmount: 6, expiresAt: now.toISOString() }), now)).toBeNull()
    expect(finalPrice(100, coupon({ discountAmount: 6, expiresAt: hoursAgo(-1) }), now)).toBe(94)
  })
  it('is null when the result would not be positive', () => {
    expect(finalPrice(15, coupon({ discountAmount: 20 }), now)).toBeNull()
    expect(finalPrice(15, coupon({ discountAmount: 15 }), now)).toBeNull()
  })
})

describe('isRecent', () => {
  it('requires fresh, error-free, priced rows', () => {
    expect(isRecent(offer(), now)).toBe(true)
    expect(isRecent(offer({ checkedAt: hoursAgo(47) }), now)).toBe(true)
    expect(isRecent(offer({ checkedAt: hoursAgo(49) }), now)).toBe(false)
    expect(isRecent(offer({ priceError: true }), now)).toBe(false)
    expect(isRecent(offer({ price: null }), now)).toBe(false)
    expect(isRecent(offer({ checkedAt: null }), now)).toBe(false)
  })
})

describe('bestOffer', () => {
  it('never picks a non-Amazon offer without an affiliate link', () => {
    const cheap = offer({ store: 'pccomponentes', price: 50, affiliateUrl: null })
    const dear = offer({ store: 'mediamarkt', price: 80, affiliateUrl: 'https://aff/mm' })
    expect(bestOffer([cheap, dear], now)?.store).toBe('mediamarkt')
    expect(bestOffer([cheap], now)).toBeNull()
    expect(bestOffer([offer({ store: 'amazon', price: 90, affiliateUrl: null }), cheap], now)?.store).toBe('amazon')
  })

  it('returns null when nothing is usable', () => {
    expect(bestOffer([], now)).toBeNull()
    expect(bestOffer([offer({ priceError: true })], now)).toBeNull()
  })
  it('ignores stale and errored rows', () => {
    const r = bestOffer(
      [
        offer({ store: 'stale', price: 10, checkedAt: hoursAgo(72) }),
        offer({ store: 'err', price: 11, priceError: true }),
        offer({ store: 'ok', price: 50 }),
      ],
      now,
    )
    expect(r).toMatchObject({ store: 'ok', price: 50, withCoupon: false })
    expect(r?.offer.store).toBe('ok')
  })
  it('prefers the coupon-adjusted price', () => {
    const r = bestOffer(
      [offer({ store: 'a', price: 90 }), offer({ store: 'b', price: 100, coupon: coupon({ discountAmount: 20 }) })],
      now,
    )
    expect(r).toMatchObject({ store: 'b', price: 80, withCoupon: true })
  })
  it('keeps the first on ties', () => {
    const r = bestOffer([offer({ store: 'a', price: 50 }), offer({ store: 'b', price: 50 })], now)
    expect(r?.store).toBe('a')
  })
  it('returns the winning offer even when a store appears twice', () => {
    const cheap = offer({ store: 'a', externalId: 'two', price: 40 })
    const r = bestOffer([offer({ store: 'a', externalId: 'one', price: 50 }), cheap], now)
    expect(r?.offer).toBe(cheap)
  })
})

describe('freshnessLabel', () => {
  it('handles recent, old and missing', () => {
    expect(freshnessLabel(hoursAgo(2), now)).toBe('Precios revisados hace 2 h')
    expect(freshnessLabel(hoursAgo(72), now)).toBe('Precios de hace 3 días')
    expect(freshnessLabel(hoursAgo(48), now)).toBe('Precios de hace 2 días')
    expect(freshnessLabel(null, now)).toBe('Precios no disponibles')
  })
})

describe('fix round 1', () => {
  it('48 h boundary is exclusive and consistent with the label', () => {
    const t = hoursAgo(47.9)
    expect(isRecent(offer({ checkedAt: t }), now)).toBe(true)
    expect(freshnessLabel(t, now)).toMatch(/^Precios revisados hace /)
    expect(isRecent(offer({ checkedAt: hoursAgo(48) }), now)).toBe(false)
    expect(freshnessLabel(hoursAgo(48), now)).toBe('Precios de hace 2 días')
  })
  it('freshnessLabel handles garbage and future dates', () => {
    expect(freshnessLabel('not a date', now)).toBe('Precios no disponibles')
    expect(freshnessLabel(hoursAgo(-3), now)).toBe('Precios revisados ahora')
  })
  it('non-positive coupon values are ignored', () => {
    expect(finalPrice(100, coupon({ discountAmount: 0 }), now)).toBeNull()
    expect(finalPrice(100, coupon({ discountPct: -5 }), now)).toBeNull()
    expect(finalPrice(100, coupon({ discountPct: 100 }), now)).toBeNull()
    expect(finalPrice(100, coupon({ discountPct: 120 }), now)).toBeNull()
  })
  it('amount wins over pct when both are set', () => {
    expect(finalPrice(100, coupon({ discountAmount: 10, discountPct: 50 }), now)).toBe(90)
  })
  it('bestOffer is null when every offer is stale', () => {
    expect(bestOffer([offer({ checkedAt: hoursAgo(100) }), offer({ checkedAt: hoursAgo(60) })], now)).toBeNull()
  })
})

describe('discountPct', () => {
  it('is null without a real discount', () => {
    expect(discountPct(100, 100)).toBeNull()
    expect(discountPct(100, 90)).toBeNull()
    expect(discountPct(100, null)).toBeNull()
    expect(discountPct(null, 100)).toBeNull()
  })
  it('computes the percentage', () => {
    expect(discountPct(75, 100)).toBe(25)
  })
})

describe('isLowest', () => {
  it('compares against the previous minimum', () => {
    expect(isLowest(50, null)).toBe(false)
    expect(isLowest(50, 50)).toBe(true)
    expect(isLowest(40, 50)).toBe(true)
    expect(isLowest(60, 50)).toBe(false)
  })
})

describe('guidePath', () => {
  it('builds the path', () => {
    expect(guidePath('mejores-freidoras')).toBe('/guias/mejores-freidoras')
  })
})

describe('hasFreshPrices', () => {
  const now = new Date('2026-11-07T12:00:00Z')
  it('is true only when prices were checked within 48 h', () => {
    expect(hasFreshPrices('2026-11-06T12:00:00Z', now)).toBe(true)
    expect(hasFreshPrices('2026-11-05T11:00:00Z', now)).toBe(false)
    expect(hasFreshPrices(null, now)).toBe(false)
    expect(hasFreshPrices('2026-11-08T12:00:00Z', now)).toBe(false)
    expect(hasFreshPrices('nope', now)).toBe(false)
  })
})

describe('splitSections', () => {
  it('splits at ## headings and keeps the text before them as the lead', () => {
    expect(splitSections('Intro\n\n## Uno\n\nTexto uno\n\n## Dos: más\n\nTexto *dos*\n')).toEqual({
      lead: 'Intro',
      sections: [
        { title: 'Uno', body: 'Texto uno' },
        { title: 'Dos: más', body: 'Texto *dos*' },
      ],
    })
  })

  it('leaves a text without headings as lead and never splits on ### or inline ##', () => {
    expect(splitSections('Solo texto con ## en medio\n\n### Sub')).toEqual({ lead: 'Solo texto con ## en medio\n\n### Sub', sections: [] })
  })
})

describe('isGuideIndexable', () => {
  const now = new Date('2026-12-01T12:00:00Z')
  it('indexes guides without products, with fresh prices, or just published and not yet checked', () => {
    expect(isGuideIndexable(0, null, now)).toBe(true)
    expect(isGuideIndexable(4, '2026-12-01T05:00:00Z', now)).toBe(true)
    expect(isGuideIndexable(4, null, now, '2026-12-01T10:00:00Z')).toBe(true)
  })
  it('keeps out guides with stale prices or published long ago without a check', () => {
    expect(isGuideIndexable(4, '2026-11-20T05:00:00Z', now, '2026-12-01T10:00:00Z')).toBe(false)
    expect(isGuideIndexable(4, null, now, '2026-11-20T10:00:00Z')).toBe(false)
    expect(isGuideIndexable(4, null, now)).toBe(false)
  })
})

describe('guides pagination', () => {
  it('builds page paths and counts pages', () => {
    expect(guidesPagePath(1)).toBe('/guias')
    expect(guidesPagePath(3)).toBe('/guias/pagina/3')
    expect(guidesPageCount(0)).toBe(1)
    expect(guidesPageCount(24)).toBe(1)
    expect(guidesPageCount(25)).toBe(2)
  })

  it('shows every page up to 7 and a window with gaps beyond', () => {
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5])
    expect(pageWindow(1, 12)).toEqual([1, 2, null, 12])
    expect(pageWindow(6, 12)).toEqual([1, null, 5, 6, 7, null, 12])
    expect(pageWindow(12, 12)).toEqual([1, null, 11, 12])
    expect(pageWindow(3, 12)).toEqual([1, 2, 3, 4, null, 12])
  })
})

describe('launch helpers', () => {
  it('a release date is upcoming until the day starts in Madrid', async () => {
    const { isUpcoming } = await import('./guides')
    expect(isUpcoming('2026-12-17', new Date('2026-12-16T22:59:00Z'))).toBe(true)
    expect(isUpcoming('2026-12-17', new Date('2026-12-16T23:00:00Z'))).toBe(false)
    expect(isUpcoming('2026-12-17', new Date('2026-12-20T10:00:00Z'))).toBe(false)
    expect(isUpcoming(null, new Date('2026-12-01T10:00:00Z'))).toBe(false)
  })

  it('launchInfo takes the first new model date and the lowest official price', async () => {
    const { launchInfo } = await import('./guides')
    const it = (position: number, releaseDate: string | null, launchPrice: number | null) =>
      ({ id: position, position, name: `n${position}`, award: null, summaryMd: '', pros: [], cons: [], specs: [], imageUrl: null, stores: [], releaseDate, launchPrice })
    expect(launchInfo([it(1, '2026-12-17', 2399), it(2, '2026-12-17', 2099), it(3, null, null)])).toEqual({ releaseDate: '2026-12-17', fromPrice: 2099 })
    expect(launchInfo([it(1, '2026-12-17', null), it(2, null, null)])).toEqual({ releaseDate: '2026-12-17', fromPrice: null })
    expect(launchInfo([it(1, null, null)])).toBeNull()
  })
})
