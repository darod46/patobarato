import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AfiliadosPage, { metadata as afiliadosMeta } from './afiliados/page'
import AvisoLegalPage, { metadata as avisoMeta } from './aviso-legal/page'
import ContactoPage, { metadata as contactoMeta } from './contacto/page'
import CookiesPage, { metadata as cookiesMeta } from './cookies/page'
import PrivacidadPage, { metadata as privacidadMeta } from './privacidad/page'

const pages = [
  { Page: AvisoLegalPage, meta: avisoMeta, h1: 'Aviso legal', path: '/aviso-legal' },
  { Page: PrivacidadPage, meta: privacidadMeta, h1: 'Política de privacidad', path: '/privacidad' },
  { Page: CookiesPage, meta: cookiesMeta, h1: 'Política de cookies', path: '/cookies' },
  { Page: AfiliadosPage, meta: afiliadosMeta, h1: 'Política de afiliación', path: '/afiliados' },
  { Page: ContactoPage, meta: contactoMeta, h1: 'Contacto', path: '/contacto' },
]

describe('legal pages', () => {
  it('aviso legal and privacidad are noindex, nofollow; the other legal pages are indexable', () => {
    expect(avisoMeta.robots).toEqual({ index: false, follow: false })
    expect(privacidadMeta.robots).toEqual({ index: false, follow: false })
    for (const meta of [cookiesMeta, afiliadosMeta, contactoMeta]) expect(meta.robots).toBeUndefined()
  })

  it.each(pages)('$path renders its heading, the owner details and metadata', ({ Page, meta, h1, path }) => {
    const { container, unmount } = render(<Page />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(h1)
    expect(container.textContent).not.toMatch(/\[[A-ZÁÉÍÓÚÑ ]{3,}\]/)
    expect(container.textContent).toMatch(/hola@patobarato\.com|David Rodríguez/)
    expect(screen.getByText(/Última actualización/)).toBeInTheDocument()
    expect(meta.title).toBe(`${h1} · PatoBarato`)
    expect(meta.alternates?.canonical).toBe(path)
    unmount()
  })

  it('contact links to the Telegram channel', () => {
    render(<ContactoPage />)
    expect(screen.getAllByRole('link').some((l) => l.getAttribute('href') === 'https://t.me/patobarato')).toBe(true)
  })

  it('cookies states that the Awin finder only loads, and sets affiliate cookies, on click', () => {
    render(<CookiesPage />)
    expect(
      screen.getByText(
        'Las guías de neumáticos incluyen el buscador de Neumaticos.es a través de Awin, que usa cookies de seguimiento de afiliado en su propio dominio. Solo se carga si las aceptas, en el aviso de cookies o en la propia guía. Recordamos tu elección en tu navegador y puedes cambiarla aquí o con «Retirar consentimiento», debajo del buscador.',
      ),
    ).toBeInTheDocument()
  })

  it('privacy states that loading the tyre finder sends connection data to Awin', () => {
    render(<PrivacidadPage />)
    expect(screen.getByText(/Mientras no lo aceptes, no se envía nada a Awin/)).toBeInTheDocument()
  })

  it('privacy and cookies explain the cookieless visit count (Vercel Web Analytics)', () => {
    const { unmount } = render(<PrivacidadPage />)
    expect(screen.getByText(/cuenta las visitas y las páginas vistas \(Vercel Web Analytics\)/)).toBeInTheDocument()
    unmount()
    render(<CookiesPage />)
    expect(
      screen.getByText(/Además contamos las visitas con Vercel Web Analytics, que no usa cookies ni guarda datos que te identifiquen, así que no necesita tu consentimiento\./),
    ).toBeInTheDocument()
  })
})
