import { storeInfo } from './stores'
import type { Coupon } from './types'

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** `/cupones/{slug}`: one store's coupons. */
export function storeCouponsPath(store: string): string {
  return `/cupones/${storeInfo(store).slug}`
}

/** "diciembre 2026" in Europe/Madrid: the month people search coupons by. */
export function monthLabel(now: Date): string {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit' })
    .format(now)
    .split('-')
  return `${MONTHS[Number(month) - 1]} ${year}`
}

/** Heading and title base: "Cupones AliExpress diciembre 2026". The list is live, so the month is always true. */
export function storeCouponsHeading(store: string, now: Date): string {
  return `Cupones ${storeInfo(store).short} ${monthLabel(now)}`
}

/**
 * Coupons ordered for reading: smallest minimum purchase first (the easiest to use), then the larger
 * discount; coupons without a minimum go first and those with unknown values keep their order at the end.
 */
export function sortStoreCoupons(coupons: Coupon[]): Coupon[] {
  const min = (c: Coupon) => c.minPurchase ?? (c.discountAmount !== null || c.discountPct !== null ? 0 : Number.POSITIVE_INFINITY)
  return coupons
    .map((c, i) => ({ c, i }))
    .sort((a, b) => min(a.c) - min(b.c) || (b.c.discountAmount ?? 0) - (a.c.discountAmount ?? 0) || a.i - b.i)
    .map(({ c }) => c)
}

/** Meta description, stating only what the page shows. */
export function storeCouponsDescription(store: string, count: number): string {
  const { short } = storeInfo(store)
  if (count === 0) return `Códigos de descuento de ${short} publicados por PatoBarato. Ahora mismo no hay ninguno vigente.`
  const codes = count === 1 ? '1 código de descuento vigente' : `${count} códigos de descuento vigentes`
  return `${codes} de ${short}, con su compra mínima y caducidad. Copia el código y pégalo al pagar.`
}

/** Steps to use a code, the same on every store page. */
export function storeCouponsSteps(store: string): string[] {
  const { short } = storeInfo(store)
  return [
    `Elige el código según lo que vayas a gastar: en cada uno indicamos el descuento y la compra mínima.`,
    `Pulsa «Copiar código e ir a ${short}»: copiamos el código y abrimos ${short} en otra pestaña.`,
    `Añade al carrito lo que quieras comprar hasta llegar a la compra mínima del código.`,
    `Al pagar, pega el código en el campo de código promocional o de descuento y comprueba que el total baja antes de confirmar.`,
  ]
}

/** FAQ of the store coupon page. Only facts about how the page works; nothing PatoBarato cannot back. */
export function storeCouponsFaq(store: string): { q: string; aMd: string }[] {
  const { short } = storeInfo(store)
  return [
    {
      q: `¿Cómo se usa un cupón de ${short}?`,
      aMd: `Copia el código, llena el carrito hasta la compra mínima del cupón y pégalo al pagar, en el campo de código promocional. El descuento se aplica antes de confirmar el pedido.`,
    },
    {
      q: '¿Por qué no se aplica mi código?',
      aMd: `Lo más habitual es que el carrito no llegue a la compra mínima del código. Algunos códigos tienen un número limitado de usos y pueden agotarse antes de su fecha de caducidad. Las condiciones finales las fija ${short}.`,
    },
    {
      q: '¿Cada cuánto se actualiza esta lista?',
      aMd: 'Añadimos los códigos en cuanto los tenemos y los caducados desaparecen de la lista solos, en su fecha de caducidad.',
    },
    {
      q: '¿Cuánto cuesta usar estos cupones?',
      aMd: `Nada. Si compras en ${short} desde nuestros enlaces podemos recibir una comisión, sin que pagues más por ello.`,
    },
  ]
}
