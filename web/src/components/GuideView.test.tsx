import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Guide } from '../lib/types'
import { GuideView } from './GuideView'
import { NOW, item, offer } from './guides/test-fixtures'

const guide = (over: Partial<Guide> = {}): Guide => ({
  slug: 'mejores-freidoras',
  title: 'Mejores freidoras de aire',
  subtitle: 'Las que merecen la pena',
  category: 'Cocina',
  author: 'Ana',
  readingMinutes: 6,
  publishedAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-07T12:00:00Z',
  pricesCheckedAt: '2026-11-07T06:00:00Z',
  kind: 'compra',
  introMd: 'Introducción de la guía.',
  howToChooseMd: 'Elige según la capacidad.',
  faq: [{ q: '¿Cuánto gastan?', aMd: 'Poco.' }],
  items: [item(1), item(2), item(3)],
  widget: null,
  ...over,
})

describe('GuideView', () => {
  it('assembles header, byline, sections and heading hierarchy', () => {
    render(<GuideView guide={guide()} now={NOW} stores={['amazon']} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Mejores freidoras de aire' })).toBeInTheDocument()
    expect(screen.getByText('Guía de compra · Cocina')).toBeInTheDocument()
    expect(screen.getByText('Las que merecen la pena')).toBeInTheDocument()
    expect(screen.getByText(/Por Ana · equipo PatoBarato/)).toBeInTheDocument()
    expect(screen.getByText('Actualizado el 7 de noviembre de 2026')).toBeInTheDocument()
    expect(screen.getByText('6 min de lectura')).toBeInTheDocument()
    expect(screen.getByText(/Precios revisados/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Nuestras recomendaciones' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 3 }).length).toBeGreaterThanOrEqual(3)
    expect(screen.getByText('Introducción de la guía.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Comparativa' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Preguntas frecuentes' })).toBeInTheDocument()
    expect(document.getElementById('como-elegir')).not.toBeNull()
    const crumbs = within(screen.getByRole('navigation', { name: 'Ruta de navegación' }))
    expect(crumbs.getByRole('link', { name: 'Guías' })).toHaveAttribute('href', '/guias')
    expect(crumbs.queryByRole('link', { name: 'Mejores freidoras de aire' })).toBeNull()
    expect(crumbs.getByText('Mejores freidoras de aire')).toHaveAttribute('aria-current', 'page')
    for (const id of ['eleccion-rapida', 'comparativa', 'faq']) expect(document.getElementById(id)).not.toBeNull()
  })

  it('shows the cover under the header when the guide has one, and nothing otherwise', () => {
    const { unmount } = render(<GuideView guide={{ ...guide(), slug: 'freidoras-de-aire-menos-100' }} now={NOW} stores={['amazon']} />)
    const cover = screen.getByRole('img', { name: /El pato de PatoBarato con el producto/ })
    expect(cover).toHaveAttribute('src', '/guias/freidoras-de-aire-menos-100.jpeg')
    unmount()
    render(<GuideView guide={guide()} now={NOW} stores={['amazon']} />)
    expect(screen.queryByRole('img', { name: /El pato de PatoBarato/ })).toBeNull()
  })
  it('shows the stale-price label and still renders the guide', () => {
    const stale = guide({ pricesCheckedAt: null, items: [item(1, { stores: [offer({ checkedAt: null })] })] })
    render(<GuideView guide={stale} now={NOW} stores={[]} />)
    expect(screen.getByText('Precios no disponibles')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('omits empty sections and their TOC entries', () => {
    const bare = guide({ howToChooseMd: '  ', faq: [], items: [item(1, { specs: [] })] })
    render(<GuideView guide={bare} now={NOW} stores={[]} />)
    expect(screen.queryByRole('heading', { name: 'Comparativa' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Preguntas frecuentes' })).toBeNull()
    expect(document.getElementById('como-elegir')).toBeNull()
    expect(document.getElementById('comparativa')).toBeNull()
    expect(document.getElementById('faq')).toBeNull()
    const toc = within(screen.getAllByRole('navigation', { name: 'En esta guía' })[0]!)
    expect(toc.queryByRole('link', { name: 'Comparativa' })).toBeNull()
    expect(toc.queryByRole('link', { name: 'Cómo elegir' })).toBeNull()
    expect(toc.queryByRole('link', { name: 'Preguntas frecuentes' })).toBeNull()
  })

  it('shows no price-freshness label in a guide without items', () => {
    render(<GuideView guide={guide({ items: [], pricesCheckedAt: null })} now={NOW} stores={[]} />)
    expect(screen.queryByText('Precios no disponibles')).toBeNull()
    expect(screen.getByText(/min de lectura/)).toBeInTheDocument()
  })

  it('omits quick picks and recommendations when there are no items', () => {
    render(<GuideView guide={guide({ items: [] })} now={NOW} stores={[]} />)
    expect(document.getElementById('eleccion-rapida')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Nuestras recomendaciones' })).toBeNull()
  })

  const FINDER = 'Calcula el precio en tu medida'
  const follows = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0

  const BANNER = '¿Ya sabes qué neumático buscas?'

  it('shows the finder once after the intro and the Neumaticos.es banner before the FAQ (no items)', () => {
    render(<GuideView guide={guide({ items: [], widget: 'neumaticos' })} now={NOW} stores={[]} />)
    const finders = screen.getAllByRole('region', { name: FINDER })
    expect(finders).toHaveLength(1)
    const banner = screen.getByRole('region', { name: BANNER })
    expect(follows(screen.getByText('Introducción de la guía.'), finders[0]!)).toBe(true)
    expect(follows(document.getElementById('como-elegir')!, banner)).toBe(true)
    expect(follows(banner, document.getElementById('faq')!)).toBe(true)
    expect(screen.getByRole('link', { name: 'Ir a Neumaticos.es' })).toHaveAttribute(
      'href',
      'https://www.awin1.com/cread.php?awinmid=11552&awinaffid=3145511&campaign=winter+sale+2027&ued=https%3A%2F%2Fwww.neumaticos.es%2F&platform=ma',
    )
  })

  it('places the finder right after the quick picks when there are items', () => {
    render(<GuideView guide={guide({ widget: 'neumaticos' })} now={NOW} stores={[]} />)
    const finders = screen.getAllByRole('region', { name: FINDER })
    expect(finders).toHaveLength(1)
    expect(follows(document.getElementById('eleccion-rapida')!, finders[0]!)).toBe(true)
    expect(follows(finders[0]!, screen.getByText('Introducción de la guía.'))).toBe(true)
    expect(follows(screen.getByRole('region', { name: BANNER }), document.getElementById('faq')!)).toBe(true)
  })

  it('puts the banner at the end when there is no FAQ', () => {
    render(<GuideView guide={guide({ items: [], faq: [], widget: 'neumaticos' })} now={NOW} stores={[]} />)
    expect(follows(document.getElementById('como-elegir')!, screen.getByRole('region', { name: BANNER }))).toBe(true)
  })

  it('shows no finder without widget', () => {
    render(<GuideView guide={guide()} now={NOW} stores={[]} />)
    expect(screen.queryByRole('heading', { name: FINDER })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Ir a Neumaticos.es' })).toBeNull()
    expect(document.querySelector('iframe')).toBeNull()
  })
})

describe('GuideView · launch guide', () => {
  const amazon = (over = {}) => offer({ store: 'amazon', externalId: 'B0BKGQ4XF1', url: 'https://www.amazon.es/dp/B0BKGQ4XF1', affiliateUrl: null, price: null, ...over })
  const launch = (newOver = {}, now = NOW) => {
    const g = guide({
      kind: 'lanzamiento',
      title: 'Fujifilm X-T6',
      introMd: 'Lo que trae la X-T6.',
      howToChooseMd: '## Compra la X-T6 si…\nQuieres lo último.\n\n## Ahorra con la X-T5 si…\nTe basta.',
      items: [
        item(1, { name: 'Fujifilm X-T6', stores: [], releaseDate: '2026-12-17', launchPrice: 2099, ...newOver }),
        item(2, { name: 'Fujifilm X-T5', stores: [amazon()] }),
      ],
    })
    render(<GuideView guide={g} now={now} stores={['amazon']} />)
  }
  const section = (name: string) => screen.getByRole('heading', { level: 2, name }).closest('section') as HTMLElement

  it('shows the launch line, the four sections in order and no quick picks', () => {
    launch()
    expect(screen.getByText('Lanzamiento · Cocina')).toBeInTheDocument()
    expect(screen.getByText('Sale a la venta el 17 de diciembre · Precio oficial desde 2.099,00 €')).toBeInTheDocument()
    const h2 = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    const order = ['Análisis', 'Frente a sus predecesoras', '¿Para quién?', 'Preguntas frecuentes']
    const pos = order.map((t) => h2.indexOf(t))
    expect(pos.every((p) => p >= 0)).toBe(true)
    expect([...pos].sort((a, b) => a - b)).toEqual(pos)
    expect(screen.queryByText('Nuestra elección rápida')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Nuestras recomendaciones' })).toBeNull()
    expect(within(section('Análisis')).getByText('Lo que trae la X-T6.')).toBeInTheDocument()
    expect(within(section('Análisis')).getByRole('heading', { level: 3, name: /Fujifilm X-T6/ })).toBeInTheDocument()
    const prev = section('Frente a sus predecesoras')
    expect(within(prev).getByRole('heading', { level: 3, name: /Fujifilm X-T5/ })).toBeInTheDocument()
    expect(within(prev).getByRole('table')).toBeInTheDocument()
    expect(within(section('¿Para quién?')).getByRole('heading', { level: 3, name: 'Compra la X-T6 si…' })).toBeInTheDocument()
    const toc = screen.getByRole('navigation', { name: 'En esta guía' })
    const links = within(toc).getAllByRole('link').map((a) => a.textContent)
    expect(links.slice(0, 4)).toEqual(['Análisis', 'Frente a sus predecesoras', '¿Para quién?', 'Preguntas frecuentes'])
  })

  it('a new model in no store gets a disabled Amazon button, never an empty link', () => {
    launch()
    const card = screen.getByRole('heading', { level: 3, name: /Fujifilm X-T6/ }).closest('section') as HTMLElement
    expect(within(card).getByRole('button', { name: /Reservar en Amazon/ })).toBeDisabled()
    expect(within(card).getByText('Aún no disponible en Amazon')).toBeInTheDocument()
    expect(within(card).getByText('Sale el 17 de diciembre')).toBeInTheDocument()
    expect(within(card).getByText('Precio oficial: 2.099,00 €')).toBeInTheDocument()
    expect(document.querySelector('a[href=""]')).toBeNull()
  })

  it('a listed new model can be reserved until release day, then bought', () => {
    launch({ stores: [amazon({ externalId: 'B0NEWXT6AA', url: 'https://www.amazon.es/dp/B0NEWXT6AA' })] })
    const card = () => screen.getByRole('heading', { level: 3, name: /Fujifilm X-T6/ }).closest('section') as HTMLElement
    expect(within(card()).getByRole('link', { name: /Reservar en Amazon/ })).toBeInTheDocument()
  })

  it('after release day the button and the header change', () => {
    launch({ stores: [amazon({ externalId: 'B0NEWXT6AA', url: 'https://www.amazon.es/dp/B0NEWXT6AA' })] }, new Date('2026-12-17T10:00:00Z'))
    const card = screen.getByRole('heading', { level: 3, name: /Fujifilm X-T6/ }).closest('section') as HTMLElement
    expect(within(card).queryByRole('link', { name: /Reservar/ })).toBeNull()
    expect(within(card).getByRole('link', { name: /Amazon/ })).toBeInTheDocument()
    expect(screen.getByText('A la venta desde el 17 de diciembre · Precio oficial desde 2.099,00 €')).toBeInTheDocument()
  })
})
