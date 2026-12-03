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
