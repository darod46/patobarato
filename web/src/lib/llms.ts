import { guidePath } from './guides'

type LlmsGuide = { slug: string; title: string; subtitle: string | null; category: string }

/**
 * /llms.txt (llmstxt.org): a Markdown summary of the site for AI assistants. Search engines do not use it;
 * it only describes what the site is, its sections and its guides, with absolute links.
 */
export function buildLlmsTxt(siteUrl: string, guides: LlmsGuide[]): string {
  const url = (path: string) => `${siteUrl}${path}`
  const lines = [
    '# PatoBarato',
    '',
    '> PatoBarato (patobarato.com) publica chollos de Amazon y AliExpress con su precio, su cupón cuando lo hay y un enlace directo a la tienda, además de guías de compra que comparan productos y cupones de AliExpress. Es una web en español para compradores en España, gratuita y sin registro.',
    '',
    'Los chollos se detectan automáticamente en canales de ofertas y se publican con el precio de ese momento; el precio puede cambiar en la tienda. Cada página de oferta muestra el historial de precios con los que la hemos publicado. Las guías de compra comparan varios productos con sus características, ventajas, inconvenientes y para quién es cada uno.',
    '',
    'La web se financia con enlaces de afiliado: si alguien compra a través de ellos, la tienda paga una comisión sin coste para el comprador.',
    '',
    '## Secciones',
    '',
    `- [Chollos](${url('/chollos')}): las últimas ofertas publicadas, de todas las tiendas.`,
    `- [Categorías](${url('/categorias')}): los chollos por categoría (tecnología, hogar, belleza, juguetes, alimentación, deporte, moda, bricolaje, gaming y mascotas).`,
    `- [Cupones](${url('/cupones')}): códigos de descuento de AliExpress con sus condiciones y caducidad.`,
    `- [Tiendas](${url('/tiendas')}): los chollos de cada tienda.`,
    `- [Guías de compra](${url('/guias')}): todas las guías, de la más reciente a la más antigua.`,
    `- [Eventos](${url('/eventos')}): fechas de campañas como Black Friday, 11.11 o rebajas, con sus chollos.`,
  ]
  if (guides.length > 0) {
    lines.push('', '## Guías de compra', '')
    for (const g of guides) {
      lines.push(`- [${g.title}](${url(guidePath(g.slug))}): ${g.category}.${g.subtitle ? ` ${g.subtitle}` : ''}`)
    }
  }
  lines.push(
    '',
    '## Más información',
    '',
    `- [Sobre nosotros](${url('/sobre-nosotros')}): quién está detrás de PatoBarato y cómo funciona.`,
    `- [Política de afiliación](${url('/afiliados')}): cómo funcionan los enlaces de afiliado de la web.`,
    `- [Contacto](${url('/contacto')})`,
    '',
  )
  return lines.join('\n')
}
