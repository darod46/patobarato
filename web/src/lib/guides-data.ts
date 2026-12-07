import type { SupabaseClient } from '@supabase/supabase-js'
import { amazonApiData, type AmazonApiColumns } from './amazon-api'
import { isAmazonImage } from './category-art'
import { numOrNull } from './coupons'
import { pricesVisible } from './flags'
import type { Guide, GuideItem, GuideStoreOffer, GuideSummary } from './types'

type Num = number | string | null | undefined

type GuideRow = {
  slug: string
  title: string
  subtitle: string | null
  category: string
  author: string
  reading_minutes: Num
  published_at: string
  updated_at: string
  intro_md: string
  how_to_choose_md: string
  faq: unknown
  items: Num
  prices_checked_at: string | null
  widget?: string | null
  kind?: string | null
}

type GuideItemRow = {
  item_id: Num
  position: Num
  name: string
  award: string | null
  summary_md: string
  pros: string[] | null
  cons: string[] | null
  specs: unknown
  image_url: string | null
  /** Null for a launch guide's new model that is in no store yet (left join). */
  store: string | null
  external_id: string
  url: string
  affiliate_url?: string | null
  note: string | null
  product_id: Num
  price: Num
  previous_price: Num
  currency: string
  checked_at: string | null
  price_error: boolean | null
  previous_min_price: Num
  coupon_code: string | null
  coupon_title: string | null
  coupon_expires_at: string | null
  discount_amount: Num
  discount_pct: Num
  min_purchase: Num
  release_date?: string | null
  launch_price?: Num
} & AmazonApiColumns

/** jsonb normally arrives parsed, but accept a JSON string too; anything unusable becomes an empty list. */
export function jsonList<T>(value: unknown): T[] {
  let v = value
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      return []
    }
  }
  return Array.isArray(v) ? (v as T[]) : []
}

function toSummary(row: GuideRow): GuideSummary {
  return {
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    category: row.category,
    author: row.author,
    readingMinutes: Number(row.reading_minutes),
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    items: Number(row.items),
    pricesCheckedAt: row.prices_checked_at,
    kind: row.kind === 'lanzamiento' ? 'lanzamiento' : 'compra',
  }
}

function toOffer(row: GuideItemRow & { store: string }): GuideStoreOffer {
  // Amazon: only what its API reported in the last 24 hours (lib/amazon-api.ts); without it the row shows
  // «Ver precio en Amazon». Hidden prices never leave the server.
  const amazon = row.store === 'amazon'
  const api = amazon ? amazonApiData(row) : null
  const hide = amazon || !pricesVisible(row.store)
  return {
    store: row.store,
    externalId: row.external_id,
    url: row.url,
    affiliateUrl: row.affiliate_url ?? null,
    note: row.note,
    productId: numOrNull(row.product_id),
    price: amazon ? (api?.price ?? null) : hide ? null : numOrNull(row.price),
    previousPrice: amazon ? (api?.previousPrice ?? null) : hide ? null : numOrNull(row.previous_price),
    currency: row.currency,
    checkedAt: amazon ? (api?.checkedAt ?? row.checked_at) : row.checked_at,
    priceError: row.price_error === true,
    previousMinPrice: hide ? null : numOrNull(row.previous_min_price),
    coupon:
      row.coupon_code === null
        ? null
        : {
            code: row.coupon_code,
            title: row.coupon_title ?? '',
            expiresAt: row.coupon_expires_at,
            discountAmount: numOrNull(row.discount_amount),
            discountPct: numOrNull(row.discount_pct),
            minPurchase: numOrNull(row.min_purchase),
          },
  }
}

/** Groups the item×store rows (already ordered by position, store_position) into items, keeping that order. */
function groupItems(rows: GuideItemRow[]): GuideItem[] {
  const items = new Map<number, GuideItem>()
  for (const row of rows) {
    const id = Number(row.item_id)
    let item = items.get(id)
    if (!item) {
      item = {
        id,
        position: Number(row.position),
        name: row.name,
        award: row.award,
        summaryMd: row.summary_md,
        pros: row.pros ?? [],
        cons: row.cons ?? [],
        specs: jsonList<{ label: string; value: string }>(row.specs),
        // An Amazon-hosted image only when Amazon's API gave it (below); without a photo the card shows its rank tile.
        imageUrl: row.image_url && !isAmazonImage(row.image_url) ? row.image_url : null,
        stores: [],
        releaseDate: row.release_date ?? null,
        launchPrice: numOrNull(row.launch_price),
      }
      items.set(id, item)
    }
    // A new model with no store yet comes as one row without store data.
    if (row.store === null) continue
    // The first store with a photo the web may show gives the image: Amazon's only from its API's fresh reading.
    if (item.imageUrl === null) {
      if (row.store === 'amazon') item.imageUrl = amazonApiData(row)?.imageUrl ?? null
      else if (row.image_url && !isAmazonImage(row.image_url)) item.imageUrl = row.image_url
    }
    item.stores.push(toOffer(row as GuideItemRow & { store: string }))
  }
  // Before the left join, an item with no store never reached the web: only a launch guide's new model may.
  return [...items.values()].filter((it) => it.stores.length > 0 || it.releaseDate !== null)
}

/** All published guides, newest first. */
export async function fetchGuides(client: SupabaseClient): Promise<GuideSummary[]> {
  const { data, error } = await client.from('web_guides').select('*').order('published_at', { ascending: false })
  if (error) throw new Error(error.message)
  return ((data ?? []) as GuideRow[]).map(toSummary)
}

/** The newest published guides, newest first (at most `limit`). */
export async function fetchLatestGuides(client: SupabaseClient, limit: number): Promise<GuideSummary[]> {
  const { data, error } = await client
    .from('web_guides')
    .select('*')
    .order('published_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  return ((data ?? []) as GuideRow[]).map(toSummary)
}

/** Newest published guides of a category (its display name, e.g. "Hogar"), up to the limit. */
export async function fetchGuidesByCategory(
  client: SupabaseClient,
  category: string,
  limit: number,
): Promise<GuideSummary[]> {
  const { data, error } = await client
    .from('web_guides')
    .select('*')
    .eq('category', category)
    .order('published_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  return ((data ?? []) as GuideRow[]).map(toSummary)
}

/** One guide with its items grouped from `web_guide_items`; null when the slug does not exist. */
export async function fetchGuide(client: SupabaseClient, slug: string): Promise<Guide | null> {
  const [guideRes, itemsRes] = await Promise.all([
    client.from('web_guides').select('*').eq('slug', slug).limit(1),
    client
      .from('web_guide_items')
      .select('*')
      .eq('guide_slug', slug)
      .order('position', { ascending: true })
      .order('store_position', { ascending: true })
      .order('store', { ascending: true }),
  ])
  if (guideRes.error) throw new Error(guideRes.error.message)
  if (itemsRes.error) throw new Error(itemsRes.error.message)
  const row = ((guideRes.data ?? []) as GuideRow[])[0]
  if (!row) return null
  const { items: _count, ...summary } = toSummary(row)
  return {
    ...summary,
    introMd: row.intro_md,
    howToChooseMd: row.how_to_choose_md,
    faq: jsonList<{ q: string; a_md: string }>(row.faq).map((f) => ({ q: f.q, aMd: f.a_md })),
    items: groupItems((itemsRes.data ?? []) as GuideItemRow[]),
    widget: row.widget === 'neumaticos' ? 'neumaticos' : null,
  }
}

/** Slugs of the published guides with at least one product of `store`. */
export async function fetchGuideSlugsByStore(client: SupabaseClient, store: string): Promise<Set<string>> {
  const { data, error } = await client.from('web_guide_items').select('guide_slug').eq('store', store)
  if (error) throw new Error(error.message)
  return new Set(((data ?? []) as { guide_slug: string }[]).map((r) => r.guide_slug))
}

/** Guides that feature a product (for the "Featured in" links on deal pages). */
export async function fetchGuidesByProduct(
  client: SupabaseClient,
  productId: number,
): Promise<{ slug: string; title: string }[]> {
  const { data, error } = await client.from('web_guides_by_product').select('*').eq('product_id', productId)
  if (error) throw new Error(error.message)
  return ((data ?? []) as { guide_slug: string; guide_title: string }[]).map((r) => ({
    slug: r.guide_slug,
    title: r.guide_title,
  }))
}
