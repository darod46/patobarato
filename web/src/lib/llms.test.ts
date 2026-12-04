import { describe, expect, it } from 'vitest'
import { buildLlmsTxt } from './llms'

const guide = (slug: string, title: string, subtitle: string | null, category: string) => ({ slug, title, subtitle, category })

describe('buildLlmsTxt', () => {
  const txt = buildLlmsTxt('https://www.patobarato.com', [
    guide('que-kindle-comprar', 'Qué Kindle comprar', 'Los Kindle frente a dos Kobo.', 'Tecnología'),
    guide('turrones-para-regalar', 'Turrones para regalar', null, 'Alimentación'),
  ])

  it('starts with the llmstxt.org header: an H1 and a summary blockquote', () => {
    const lines = txt.split('\n')
    expect(lines[0]).toBe('# PatoBarato')
    expect(lines[2]).toMatch(/^> PatoBarato \(patobarato\.com\) publica chollos de Amazon y AliExpress/)
  })

  it('links the main sections with absolute URLs', () => {
    expect(txt).toContain('## Secciones')
    for (const path of ['/chollos', '/categorias', '/cupones', '/tiendas', '/guias', '/eventos']) {
      expect(txt).toContain(`(https://www.patobarato.com${path})`)
    }
  })

  it('lists every guide with its category and subtitle', () => {
    expect(txt).toContain('## Guías de compra')
    expect(txt).toContain('- [Qué Kindle comprar](https://www.patobarato.com/guias/que-kindle-comprar): Tecnología. Los Kindle frente a dos Kobo.')
    expect(txt).toContain('- [Turrones para regalar](https://www.patobarato.com/guias/turrones-para-regalar): Alimentación.')
  })

  it('explains the affiliate model and links the policy', () => {
    expect(txt).toContain('(https://www.patobarato.com/afiliados)')
    expect(txt).toMatch(/enlaces de afiliado/)
  })

  it('without guides drops the guides list', () => {
    expect(buildLlmsTxt('https://www.patobarato.com', [])).not.toContain('## Guías de compra')
  })
})
