import { ART_KEYS, CATEGORY_NAMES, categoryArt, type ArtKey } from './category-art'
import { storeFromSlug } from './stores'
import type { HashtagCount, PageCopy } from './types'

/**
 * Categories with an indexable page: a hashtag with at least one deal and an editorial copy (promo hashtags have
 * none), never a store hashtag (those redirect to the store page). Same rule as the category page and the sitemap.
 */
export function listedCategories(tags: HashtagCount[], copies: PageCopy[]): HashtagCount[] {
  return tags.filter(
    (t) => t.count >= 1 && storeFromSlug(t.tag) === null && copies.some((c) => c.kind === 'category' && c.slug === t.tag),
  )
}

/** Display name of a category tag: «tecnologia» → «Tecnología», «gaming» → «Gaming». */
export function categoryLabel(tag: string): string {
  return (CATEGORY_NAMES as Record<string, string>)[tag] ?? tag.charAt(0).toUpperCase() + tag.slice(1)
}

/** The category's illustration, or null for categories without one (they get an icon). */
export function categoryCover(tag: string): string | null {
  return tag !== 'general' && (ART_KEYS as readonly string[]).includes(tag) ? categoryArt(tag as ArtKey) : null
}
