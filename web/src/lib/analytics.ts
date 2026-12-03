/** Only the live site counts visits: previews and local development never load Analytics. */
export function isLiveSite(hostname: string): boolean {
  return hostname === 'patobarato.com' || hostname === 'www.patobarato.com'
}

/** Removes the Google Analytics cookies (`_ga`, `_ga_<id>`) set on this site, for every parent domain. */
export function clearAnalyticsCookies(): void {
  const names = document.cookie
    .split(';')
    .map((c) => c.split('=')[0].trim())
    .filter((n) => n === '_ga' || n.startsWith('_ga_'))
  const parts = window.location.hostname.split('.')
  const domains = [''].concat(parts.map((_, i) => parts.slice(i).join('.')).filter((d) => d.includes('.')).map((d) => `; domain=.${d}`))
  for (const name of names) {
    for (const domain of domains) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`
  }
}

/** Store behind an outbound link, from its host; null for links that are not to a known store. */
export function storeFromUrl(href: string): string | null {
  let host: string
  try {
    host = new URL(href).hostname.toLowerCase()
  } catch {
    return null
  }
  if (/(^|\.)amazon\.[a-z.]+$/.test(host) || host === 'amzn.to' || host === 'amzn.eu') return 'amazon'
  if (host.endsWith('aliexpress.com') || host.endsWith('aliexpress.us')) return 'aliexpress'
  return host.replace(/^www\./, '')
}

/** Kind of page a path belongs to, for the analytics events (the path itself goes along as well). */
export function pageType(path: string): string {
  if (path === '/') return 'portada'
  const [first, second] = path.split('/').filter(Boolean)
  switch (first) {
    case 'oferta':
      return 'oferta'
    case 'guias':
      return !second || second === 'pagina' ? 'listado_guias' : 'guia'
    case 'chollos':
      return second ? 'categoria' : 'chollos'
    case 'cupones':
      return 'cupones'
    case 'tiendas':
      return second ? 'tienda' : 'tiendas'
    case 'eventos':
      return second ? 'evento' : 'eventos'
    case 'buscar':
      return 'buscar'
    default:
      return 'otra'
  }
}

export type StoreClick = {
  tienda: string
  tipo_pagina: string
  ruta: string
  /** The block of the page: the id of the closest section (or what labels it); 'sin_zona' when none. */
  zona: string
  /** Title of the product or guide item the button belongs to, when there is one (at most 100 characters). */
  producto: string
}

/**
 * What to record for a click on an outbound affiliate link (`rel="sponsored"`), or null when the click is not
 * on one. Only page structure and the product title: nothing about the reader.
 */
export function describeStoreClick(target: EventTarget | null, path: string): StoreClick | null {
  if (!(target instanceof Element)) return null
  const link = target.closest('a[rel~="sponsored"]')
  if (!(link instanceof HTMLAnchorElement)) return null
  const tienda = storeFromUrl(link.href)
  if (!tienda) return null
  const section = link.closest('section, aside, header, footer, nav')
  const zona =
    section?.id ||
    section?.getAttribute('aria-labelledby') ||
    section?.getAttribute('aria-label') ||
    section?.tagName.toLowerCase() ||
    'sin_zona'
  // The closest container with a heading names the product: the store row's list item, the card or the
  // guide item's section.
  let heading: Element | null = null
  for (let el = link.parentElement; el && !heading; el = el.parentElement) {
    if (el.matches('li, article, section')) heading = el.querySelector('h1, h2, h3, h4')
    if (el.matches('main, body')) break
  }
  const producto = (heading?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 100)
  return { tienda, tipo_pagina: pageType(path), ruta: path, zona, producto }
}

/** The short deal page opened from Telegram (`/oferta/…?preview`). */
export function isTelegramPreview(pathname: string, search: string): boolean {
  return pathname.startsWith('/oferta/') && new URLSearchParams(search).has('preview')
}

/**
 * Whether Analytics may run here: with the reader's acceptance anywhere; on the Telegram preview pages also
 * while the reader has not answered (the owner's decision: no banner there). An explicit rejection always wins.
 */
export function analyticsAllowed(consent: 'yes' | 'no' | null, pathname: string, search: string): boolean {
  if (consent === 'yes') return true
  if (consent === 'no') return false
  return isTelegramPreview(pathname, search)
}
