import { describe, expect, it } from 'vitest'
import { analyticsAllowed, describeStoreClick, isTelegramPreview, pageType, storeFromUrl } from './analytics'

describe('storeFromUrl', () => {
  it('names Amazon and AliExpress from their hosts and keeps other hosts', () => {
    expect(storeFromUrl('https://www.amazon.es/dp/B0ABCDEF12?tag=x')).toBe('amazon')
    expect(storeFromUrl('https://amzn.to/abc')).toBe('amazon')
    expect(storeFromUrl('https://s.click.aliexpress.com/e/_abc')).toBe('aliexpress')
    expect(storeFromUrl('https://es.aliexpress.com/item/1.html')).toBe('aliexpress')
    expect(storeFromUrl('https://www.pccomponentes.com/x')).toBe('pccomponentes.com')
    expect(storeFromUrl('no es una url')).toBeNull()
  })
})

describe('pageType', () => {
  it.each([
    ['/', 'portada'],
    ['/oferta/amazon/freidora-b0abcdef12', 'oferta'],
    ['/guias', 'listado_guias'],
    ['/guias/pagina/2', 'listado_guias'],
    ['/guias/turrones-para-regalar', 'guia'],
    ['/chollos', 'chollos'],
    ['/chollos/hogar', 'categoria'],
    ['/cupones/amazon', 'cupones'],
    ['/tiendas/amazon', 'tienda'],
    ['/eventos/black-friday', 'evento'],
    ['/buscar', 'buscar'],
    ['/cookies', 'otra'],
  ])('%s is %s', (path, type) => expect(pageType(path)).toBe(type))
})

describe('describeStoreClick', () => {
  function setup(html: string) {
    document.body.innerHTML = html
    return document.querySelector('[data-target]')
  }

  it('describes a click on a guide item buy button, also from its icon', () => {
    const target = setup(`
      <section id="productos"><ol><li><article>
        <h3>LEGO   Botanicals Bonsái 10281</h3>
        <a href="https://www.amazon.es/dp/B08G4PCG8F?tag=x" rel="sponsored noopener noreferrer"><svg data-target></svg>Ir a Amazon</a>
      </article></li></ol></section>`)
    expect(describeStoreClick(target, '/guias/lego-botanicals-para-regalar')).toEqual({
      tienda: 'amazon',
      tipo_pagina: 'guia',
      ruta: '/guias/lego-botanicals-para-regalar',
      zona: 'productos',
      producto: 'LEGO Botanicals Bonsái 10281',
    })
  })

  it('names the guide item when the button sits in a store row without its own heading', () => {
    const target = setup(`
      <main><section id="lego-bonsai" aria-labelledby="lego-bonsai-titulo">
        <h3 id="lego-bonsai-titulo">LEGO Botanicals Bonsái 10281</h3>
        <ul><li><span>Amazon</span><a data-target href="https://www.amazon.es/dp/B08G4PCG8F" rel="sponsored">Ir a Amazon</a></li></ul>
      </section></main>`)
    expect(describeStoreClick(target, '/guias/x')).toMatchObject({ zona: 'lego-bonsai', producto: 'LEGO Botanicals Bonsái 10281' })
  })

  it('uses what labels the section and leaves the product empty without an item', () => {
    const target = setup(`
      <section aria-labelledby="cupones-titulo">
        <a data-target href="https://s.click.aliexpress.com/e/x" rel="sponsored">Ir a AliExpress</a>
      </section>`)
    expect(describeStoreClick(target, '/')).toMatchObject({ tienda: 'aliexpress', tipo_pagina: 'portada', zona: 'cupones-titulo', producto: '' })
  })

  it('ignores internal and non-affiliate links', () => {
    expect(describeStoreClick(setup('<a data-target href="/guias">Guías</a>'), '/')).toBeNull()
    expect(describeStoreClick(setup('<a data-target href="https://t.me/patobarato" rel="noopener">Canal</a>'), '/')).toBeNull()
    expect(describeStoreClick(null, '/')).toBeNull()
  })
})

describe('analyticsAllowed', () => {
  it('needs acceptance, except on Telegram preview pages while unanswered; a rejection always wins', () => {
    expect(analyticsAllowed('yes', '/', '')).toBe(true)
    expect(analyticsAllowed(null, '/', '')).toBe(false)
    expect(analyticsAllowed(null, '/oferta/amazon/x', '')).toBe(false)
    expect(analyticsAllowed(null, '/oferta/amazon/x', '?preview')).toBe(true)
    expect(analyticsAllowed('no', '/oferta/amazon/x', '?preview')).toBe(false)
    expect(isTelegramPreview('/guias/x', '?preview')).toBe(false)
  })
})
