// How the "Ver en Amazon" button opens the deal on each kind of device.
// - Android: an intent:// URL opens the Amazon app on that product (with the
//   affiliate tag) and falls back to the https URL when the app is missing.
// - iOS: the plain https link in the same tab, so iOS Universal Links hand it
//   to the Amazon app when installed (a new tab often skips the app).
// - Desktop: the plain https link in a new tab.

export type Platform = 'android' | 'ios' | 'desktop'

/** Our Amazon Associates tag (public: it travels in every Amazon link we publish). */
export const AMAZON_TAG = 'patobarato-21'

/** The tagged product page for an ASIN, used when a row has no affiliate link stored yet. */
export function amazonProductUrl(asin: string): string {
  return `https://www.amazon.es/dp/${asin.toUpperCase()}?tag=${AMAZON_TAG}`
}

/** Longest subtag we send; Amazon's reports show it in full up to this length. */
export const SUBTAG_MAX = 50

/**
 * Tracking subtag for Amazon's reports: `pb-` plus the product's slug («pb-auriculares-soundcore-q30»),
 * cut at a hyphen so it stays within SUBTAG_MAX. Null when the slug has no usable characters.
 */
export function amazonSubtag(slug: string | null | undefined): string | null {
  const clean = (slug ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  if (!clean) return null
  let tag = `pb-${clean}`
  if (tag.length > SUBTAG_MAX) {
    tag = tag.slice(0, SUBTAG_MAX)
    const cut = tag.lastIndexOf('-')
    tag = cut > 3 ? tag.slice(0, cut) : tag
  }
  return tag
}

/** Adds (or replaces) `ascsubtag` on an amazon.* link; any other URL, and a null subtag, is returned as is. */
export function withAmazonSubtag(url: string, subtag: string | null | undefined): string {
  if (!subtag) return url
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return url
  }
  if (!/(^|\.)amazon\.[a-z.]+$/i.test(parsed.hostname)) return url
  parsed.searchParams.set('ascsubtag', subtag)
  return parsed.toString()
}

const AMAZON_ANDROID_PACKAGE = 'com.amazon.mShop.android.shopping'

export function detectPlatform(userAgent: string, maxTouchPoints: number): Platform {
  if (/Android/i.test(userAgent)) return 'android'
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios'
  // iPadOS asks for desktop sites with a Mac user agent; only touch gives it away.
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios'
  return 'desktop'
}

export function currentPlatform(): Platform {
  if (typeof navigator === 'undefined') return 'desktop'
  return detectPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0)
}

export function androidIntentUrl(url: string): string | null {
  if (!url.startsWith('https://')) return null
  const rest = url.slice('https://'.length)
  return (
    `intent://${rest}#Intent;scheme=https;package=${AMAZON_ANDROID_PACKAGE};` +
    `S.browser_fallback_url=${encodeURIComponent(url)};end`
  )
}

export function linkTarget(platform: Platform): '_blank' | undefined {
  return platform === 'desktop' ? '_blank' : undefined
}

export function openAmazon(
  event: { preventDefault: () => void },
  url: string,
  platform: Platform,
  assign: (url: string) => void = (target) => window.location.assign(target),
): void {
  if (platform !== 'android') return
  const intent = androidIntentUrl(url)
  if (intent === null) return
  event.preventDefault()
  assign(intent)
}
