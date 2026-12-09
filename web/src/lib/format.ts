/** Formats a price as es-ES: "1.299,90 €" (non-breaking space before the euro sign). */
export function formatPrice(value: number): string {
  const [int, dec] = Math.abs(value).toFixed(2).split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${value < 0 ? '-' : ''}${grouped},${dec} €`
}

/** Round-half-up discount percentage (same rule as the bot); null when there is no discount. */
export function discountPercent(price: number, previous: number): number | null {
  if (previous <= price) return null
  const prevCents = Math.round(previous * 100)
  const priceCents = Math.round(price * 100)
  if (prevCents <= priceCents) return null
  return Math.floor(((prevCents - priceCents) * 100) / prevCents + 0.5)
}

export function timeAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'ahora'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  return `hace ${days} ${days === 1 ? 'día' : 'días'}`
}

/**
 * Escapes LIKE/ILIKE wildcards so user text is matched literally. PostgREST also treats `*`
 * as a wildcard and cannot escape it, so it becomes a single-char wildcard.
 */
export function escapeIlike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&').replace(/\*/g, '_')
}

/** Spanish long date (e.g. "7 de noviembre de 2026") in Madrid time. */
export function formatLongDate(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' })
}

function madridDay(date: Date): number {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(date)
    .split('-')
    .map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

/** When a promotion ends, in Madrid time: "hoy a las 23:59", "mañana a las 00:30" or "el 12 dic a las 09:00". */
export function formatDealEnd(iso: string, now: Date): string {
  const end = new Date(iso)
  const days = madridDay(end) - madridDay(now)
  const time = end.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Madrid' })
  const day = days === 0 ? 'hoy' : days === 1 ? 'mañana' : `el ${formatDayMonth(iso)}`
  return `${day} a las ${time}`
}

/** Day, short month and time (e.g. "7 dic, 13:05") in Madrid time: when a price was read. */
export function formatPriceTime(iso: string): string {
  const date = new Date(iso)
  const time = date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Madrid' })
  return `${formatDayMonth(iso)}, ${time}`
}

/** Spanish day and short month (e.g. "23 nov") in Madrid time. */
export function formatDayMonth(iso: string): string {
  return new Date(iso)
    .toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'Europe/Madrid' })
    .replace(/\.$/, '')
}
