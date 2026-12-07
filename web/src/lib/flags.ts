// Amazon Associates approved the account (December 2026): the web may show Amazon prices and photos, but
// only the ones its API (Creators API) reported in the last 24 hours (lib/amazon-api.ts). The bot stores
// those readings; an Amazon product without a fresh one shows its category's duck and no price.
export const FLAGS = {
  /** Amazon prices and photos read from Amazon's API. Off: no Amazon price or photo anywhere on the web. */
  amazonPrices: true,
  /** Every link to and mention of the Telegram channel on the web. */
  telegram: true,
}

/**
 * Whether the web may show the prices the bot recorded for a store's products (published prices, history,
 * minimums). Never Amazon's: its prices only come from its API readings (lib/amazon-api.ts).
 */
export function pricesVisible(store: string): boolean {
  return store !== 'amazon'
}
