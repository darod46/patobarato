import type { SupabaseClient } from '@supabase/supabase-js'

export type OfferFilter = 'active' | 'draft' | 'ended'
export type PublicationStatus = OfferFilter
export type Channel = 'telegram' | 'web'

export type OfferRow = {
  id: number
  title: string
  store: string
  imageUrl: string | null
  price: number
  status: PublicationStatus
  channel: Channel
  hasMessage: boolean
  publishedAt: string
  /** Amazon only: when the store's promotion ends, by its API (the bot's last reading); null without one. */
  dealEndsAt: string | null
}

export type OfferDetail = {
  id: number
  offerId: number
  productId: number
  title: string
  store: string
  imageUrl: string | null
  price: number
  previousPrice: number | null
  coupon: string | null
  priceBeforeCoupon: boolean
  hashtags: string[]
  affiliateUrl: string
  status: PublicationStatus
  channel: Channel
  messageId: number | null
  publishedAt: string
  /** Product id in its store and fixed URL slug, for the post's link to the deal page on the web. */
  asin: string | null
  slug: string | null
  /** Short description shown on the web's deal page (DeepSeek or hand-written) and its category. */
  description: string | null
  category: string | null
  /** Short product name shown on the web instead of the title (DeepSeek or hand-written). */
  shortTitle: string | null
  /** True once someone edited the description here: the bot never rewrites it. */
  descriptionManual: boolean
  /** Draft only: when the bot auto-published the same product after this draft was created. */
  botPublishedAt: string | null
  /** The line under the title of the Telegram post (the bot writes it once per product). */
  tagline: string | null
  /** Amazon only, from the bot's last API reading: when the promotion ends and whether it is Prime only. */
  dealEndsAt: string | null
  primeOnly: boolean
}

export type OfferPatch = {
  title: string
  price: number
  previousPrice: number | null
  coupon: string | null
  priceBeforeCoupon: boolean
  hashtags: string[]
  /** Only when the description or the category changed. An empty description lets the bot write a new one. */
  text?: { description: string | null; category: string | null; shortTitle: string | null }
}

const JOINED = '*, offers(previous_price, coupon, hashtags), products(title, store, image_url, asin, slug)'
const JOINED_INNER = '*, offers(previous_price, coupon, hashtags), products!inner(title, store, image_url, asin, slug)'
const JOINED_DETAIL =
  '*, offers(previous_price, coupon, hashtags), products(title, store, image_url, asin, slug, description, category, short_title, description_manual, tagline)'
const LIMIT = 200

// oxlint-disable-next-line no-explicit-any
type Row = any

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

export type DealEnd = { endsAt: string; primeOnly: boolean }

/**
 * When Amazon's promotion ends for each ASIN, from the bot's API readings (amazon_api_items). Extra
 * information: a failure (or a database without the table yet) just leaves the offers without it.
 */
export async function fetchDealEnds(client: SupabaseClient, asins: string[]): Promise<Map<string, DealEnd>> {
  const out = new Map<string, DealEnd>()
  const unique = [...new Set(asins.filter(Boolean))]
  if (unique.length === 0) return out
  try {
    const { data, error } = await client
      .from('amazon_api_items')
      .select('asin, deal_ends_at, deal_access')
      .in('asin', unique)
      .eq('country', 'ES')
      .not('deal_ends_at', 'is', null)
    if (error) return out
    for (const r of (data ?? []) as Row[]) {
      out.set(r.asin, { endsAt: r.deal_ends_at, primeOnly: r.deal_access === 'PRIME_EXCLUSIVE' })
    }
  } catch {
    // Optional data.
  }
  return out
}

export async function listOffers(
  client: SupabaseClient,
  { filter, q }: { filter: OfferFilter; q?: string },
): Promise<OfferRow[]> {
  const term = q?.trim()
  let query = client.from('publications').select(term ? JOINED_INNER : JOINED).eq('status', filter)
  if (term) query = query.ilike('products.title', `%${term}%`)
  const { data, error } = await query.order('published_at', { ascending: false }).limit(LIMIT)
  fail(error)
  const rows = (data ?? []) as Row[]
  const ends = await fetchDealEnds(
    client,
    rows.filter((r) => r.products?.store === 'amazon').map((r) => r.products?.asin ?? ''),
  )
  return rows.map((r) => ({
    dealEndsAt: (r.products?.store === 'amazon' && ends.get(r.products?.asin)?.endsAt) || null,
    id: r.id,
    title: r.products?.title ?? '',
    store: r.products?.store ?? '',
    imageUrl: r.products?.image_url ?? null,
    price: Number(r.published_price),
    status: r.status,
    channel: r.channel,
    hasMessage: r.message_id !== null && r.message_id !== undefined,
    publishedAt: r.published_at,
  }))
}

export async function getOffer(client: SupabaseClient, publicationId: number | string): Promise<OfferDetail> {
  const { data, error } = await client.from('publications').select(JOINED_DETAIL).eq('id', publicationId).single()
  fail(error)
  const r = data as Row
  const previous = r.offers?.previous_price
  const detail: OfferDetail = {
    id: r.id,
    offerId: r.offer_id,
    productId: r.product_id,
    title: r.products?.title ?? '',
    store: r.products?.store ?? '',
    imageUrl: r.products?.image_url ?? null,
    price: Number(r.published_price),
    previousPrice: previous === null || previous === undefined ? null : Number(previous),
    coupon: r.offers?.coupon ?? null,
    priceBeforeCoupon: Boolean(r.price_before_coupon),
    hashtags: r.offers?.hashtags ?? [],
    affiliateUrl: r.affiliate_url ?? '',
    status: r.status,
    channel: r.channel,
    messageId: r.message_id ?? null,
    publishedAt: r.published_at,
    asin: r.products?.asin ?? null,
    slug: r.products?.slug ?? null,
    description: r.products?.description ?? null,
    category: r.products?.category ?? null,
    shortTitle: r.products?.short_title ?? null,
    descriptionManual: Boolean(r.products?.description_manual),
    botPublishedAt: null,
    tagline: r.products?.tagline ?? null,
    dealEndsAt: null,
    primeOnly: false,
  }
  if (detail.store === 'amazon' && detail.asin) {
    const end = (await fetchDealEnds(client, [detail.asin])).get(detail.asin)
    if (end) {
      detail.dealEndsAt = end.endsAt
      detail.primeOnly = end.primeOnly
    }
  }
  if (detail.status === 'draft') {
    detail.botPublishedAt = await telegramPublicationAfter(client, detail.productId, detail.publishedAt)
  }
  return detail
}

function productText(text: OfferPatch['text']): Record<string, unknown> {
  if (!text) return {}
  const description = text.description?.trim() || null
  const short_title = text.shortTitle?.trim() || null
  // Emptied: back in the bot's queue (it also rewrites the category and the short title). Otherwise the hand
  // edit is kept for good.
  return description === null
    ? { description: null, category: text.category, short_title, description_manual: false, enrich_attempts: 0, enriched_at: null }
    : { description, category: text.category, short_title, description_manual: true }
}

/** Writes the title (products), price (publications) and previous price, coupon and hashtags (offers). */
export async function saveOffer(client: SupabaseClient, id: number, patch: OfferPatch): Promise<void> {
  const { data, error } = await client.from('publications').select('offer_id, product_id').eq('id', id).single()
  fail(error)
  const { offer_id, product_id } = data as Row
  const products = await client.from('products').update({ title: patch.title, ...productText(patch.text) }).eq('id', product_id)
  fail(products.error)
  const publications = await client
    .from('publications')
    .update({ published_price: patch.price, price_before_coupon: patch.priceBeforeCoupon })
    .eq('id', id)
  fail(publications.error)
  const offers = await client
    .from('offers')
    .update({ previous_price: patch.previousPrice, coupon: patch.coupon, hashtags: patch.hashtags })
    .eq('id', offer_id)
  fail(offers.error)
}

export async function setOfferStatus(client: SupabaseClient, id: number, status: 'active' | 'ended'): Promise<void> {
  const { error } = await client
    .from('publications')
    .update({ status, ended_at: status === 'ended' ? new Date().toISOString() : null })
    .eq('id', id)
  fail(error)
}

/** Latest active/ended Telegram publication of the product with `published_at` after `after`. */
async function telegramPublicationAfter(client: SupabaseClient, productId: number, after: string): Promise<string | null> {
  const { data, error } = await client
    .from('publications')
    .select('published_at')
    .eq('product_id', productId)
    .eq('channel', 'telegram')
    .in('status', ['active', 'ended'])
    .gt('published_at', after)
    .order('published_at', { ascending: false })
    .limit(1)
  fail(error)
  return (data as Row[] | null)?.[0]?.published_at ?? null
}

/** `published_at` of an active or ended Telegram publication of the product within the last `days` days. */
export async function recentTelegramPublication(client: SupabaseClient, productId: number, days = 7): Promise<string | null> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString()
  return telegramPublicationAfter(client, productId, since)
}

/**
 * Deletes draft publications for good (never active or ended ones) and their offers when no other
 * publication uses them. The product stays: it may have other offers, prices or alerts.
 */
export async function deleteDrafts(client: SupabaseClient, ids: number[]): Promise<number> {
  if (ids.length === 0) return 0
  const found = await client.from('publications').select('id, offer_id').in('id', ids).eq('status', 'draft')
  fail(found.error)
  const drafts = (found.data ?? []) as { id: number; offer_id: number }[]
  if (drafts.length === 0) return 0
  const removed = await client
    .from('publications')
    .delete()
    .in(
      'id',
      drafts.map((d) => d.id),
    )
    .eq('status', 'draft')
  fail(removed.error)
  const offerIds = [...new Set(drafts.map((d) => d.offer_id))]
  const used = await client.from('publications').select('offer_id').in('offer_id', offerIds)
  fail(used.error)
  const stillUsed = new Set(((used.data ?? []) as { offer_id: number }[]).map((r) => r.offer_id))
  const orphans = offerIds.filter((id) => !stillUsed.has(id))
  if (orphans.length > 0) {
    const offers = await client.from('offers').delete().in('id', orphans)
    fail(offers.error)
  }
  return drafts.length
}
