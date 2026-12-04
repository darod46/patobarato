import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CONSENT_KEY, CONSENT_KEYS } from '../../lib/consent'
import { TyreFinder } from '../guides/TyreFinder'
import { CookieBanner } from './CookieBanner'
import { CookiePreferences } from './CookiePreferences'

const nav = vi.hoisted(() => ({ pathname: '/' }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }))

beforeEach(() => {
  window.localStorage.clear()
  nav.pathname = '/'
})

const banner = () => screen.queryByRole('dialog', { name: 'Aviso de cookies' })

describe('CookieBanner', () => {
  it('asks until the reader decides, with reject and accept side by side and a link to the policy', () => {
    render(<CookieBanner />)
    expect(banner()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rechazar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aceptar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Configurar' })).toHaveAttribute('href', '/cookies#preferencias')
    expect(banner()).toHaveTextContent('Usamos cookies propias y de terceros para analizar el uso de la web y para los enlaces de afiliado. Para continuar, acéptalas o recházalas. También puedes elegir cuáles.')
  })

  it('is a modal that blocks the page until the reader answers', () => {
    const page = document.createElement('main')
    page.textContent = 'Contenido'
    document.body.appendChild(page)
    render(<CookieBanner />)
    const dialog = banner()!
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(document.activeElement).toBe(dialog)
    expect(page).toHaveAttribute('inert')
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(banner()).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }))
    expect(page).not.toHaveAttribute('inert')
    expect(document.body.style.overflow).toBe('')
    page.remove()
  })

  it.each(['/cookies', '/privacidad'])('does not block %s, where the reader reads the policy and chooses', (path) => {
    nav.pathname = path
    render(<CookieBanner />)
    expect(banner()).toBeNull()
  })

  it('is not part of the server render', () => {
    expect(renderToStaticMarkup(<CookieBanner />)).toBe('')
  })

  it.each([
    ['Aceptar', 'yes'],
    ['Rechazar', 'no'],
  ])('«%s» stores the same choice for analytics and Awin and closes the banner', (label, stored) => {
    render(<CookieBanner />)
    fireEvent.click(screen.getByRole('button', { name: label }))
    expect(window.localStorage.getItem(CONSENT_KEYS.awin)).toBe(stored)
    expect(window.localStorage.getItem(CONSENT_KEYS.analytics)).toBe(stored)
    expect(banner()).toBeNull()
  })

  it('asks again a reader who had only answered about Awin', () => {
    window.localStorage.setItem(CONSENT_KEY, 'yes')
    render(<CookieBanner />)
    expect(banner()).toBeInTheDocument()
  })

  it('never shows on deal pages', () => {
    nav.pathname = '/oferta/amazon/freidora-b0abcdef12'
    render(<CookieBanner />)
    expect(banner()).toBeNull()
  })

  it('stays closed once every purpose is decided', () => {
    window.localStorage.setItem(CONSENT_KEYS.awin, 'no')
    window.localStorage.setItem(CONSENT_KEYS.analytics, 'yes')
    render(<CookieBanner />)
    expect(banner()).toBeNull()
  })

  it('accepting in the banner loads a tyre finder already on the page', () => {
    const { container } = render(
      <>
        <TyreFinder />
        <CookieBanner />
      </>,
    )
    expect(container.querySelector('iframe')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }))
    expect(container.querySelector('iframe')).not.toBeNull()
  })

  it('the cookie policy shows each choice and changes it on its own', async () => {
    window.localStorage.setItem(CONSENT_KEYS.awin, 'yes')
    window.localStorage.setItem(CONSENT_KEYS.analytics, 'yes')
    render(
      <>
        <CookiePreferences />
        <CookieBanner />
      </>,
    )
    await act(async () => {})
    const prefs = screen.getByRole('list', { name: 'Tus preferencias de cookies' })
    expect(prefs).toHaveTextContent('Analítica (Google Analytics): Aceptadas')
    expect(prefs).toHaveTextContent('Afiliación del buscador de neumáticos (Awin): Aceptadas')
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar Analítica (Google Analytics)' }))
    expect(window.localStorage.getItem(CONSENT_KEYS.analytics)).toBe('no')
    expect(window.localStorage.getItem(CONSENT_KEYS.awin)).toBe('yes')
    expect(prefs).toHaveTextContent('Analítica (Google Analytics): Rechazadas')
    expect(banner()).toBeNull()
  })
})
