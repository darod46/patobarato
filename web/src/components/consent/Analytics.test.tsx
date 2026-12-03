import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CONSENT_KEYS, writeConsent } from '../../lib/consent'
import { clearAnalyticsCookies, isLiveSite } from '../../lib/analytics'
import { Analytics } from './Analytics'

const sdk = vi.hoisted(() => ({
  initializeApp: vi.fn(() => ({ name: 'app' })),
  getApps: vi.fn(() => []),
  getAnalytics: vi.fn(() => ({ app: 'analytics' })),
  isSupported: vi.fn(async () => true),
  setAnalyticsCollectionEnabled: vi.fn(),
  logEvent: vi.fn(),
}))
const nav = vi.hoisted(() => ({ pathname: '/' }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }))
vi.mock('firebase/app', () => ({ initializeApp: sdk.initializeApp, getApps: sdk.getApps }))
vi.mock('firebase/analytics', () => ({
  getAnalytics: sdk.getAnalytics,
  isSupported: sdk.isSupported,
  setAnalyticsCollectionEnabled: sdk.setAnalyticsCollectionEnabled,
  logEvent: sdk.logEvent,
}))

function onHost(hostname: string, pathname = '/', search = '') {
  nav.pathname = pathname
  vi.stubGlobal('location', { ...window.location, hostname, pathname, search })
}

beforeEach(() => {
  window.localStorage.clear()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('isLiveSite', () => {
  it('only counts the production domain', () => {
    expect(isLiveSite('www.patobarato.com')).toBe(true)
    expect(isLiveSite('patobarato.com')).toBe(true)
    expect(isLiveSite('patobarato-git-main.vercel.app')).toBe(false)
    expect(isLiveSite('localhost')).toBe(false)
  })
})

describe('Analytics', () => {
  it('loads nothing while the choice is pending or rejected', async () => {
    onHost('www.patobarato.com')
    render(<Analytics />)
    await act(async () => {})
    expect(sdk.initializeApp).not.toHaveBeenCalled()
    act(() => writeConsent('no', 'analytics'))
    await act(async () => {})
    expect(sdk.initializeApp).not.toHaveBeenCalled()
  })

  it('starts Analytics on the live site once accepted, and stops it when consent is withdrawn', async () => {
    onHost('www.patobarato.com')
    render(<Analytics />)
    act(() => writeConsent('yes', 'analytics'))
    await act(async () => {})
    expect(sdk.initializeApp).toHaveBeenCalledWith(expect.objectContaining({ measurementId: 'G-1Q64TCCR6F' }))
    expect(sdk.getAnalytics).toHaveBeenCalledTimes(1)
    expect(sdk.setAnalyticsCollectionEnabled).toHaveBeenLastCalledWith({ app: 'analytics' }, true)
    act(() => writeConsent('no', 'analytics'))
    await act(async () => {})
    expect(sdk.setAnalyticsCollectionEnabled).toHaveBeenLastCalledWith({ app: 'analytics' }, false)
  })

  it('records clicks on affiliate links while accepted, and stops when withdrawn', async () => {
    onHost('www.patobarato.com')
    onHost('www.patobarato.com', '/guias/turrones-para-regalar')
    window.localStorage.setItem(CONSENT_KEYS.analytics, 'yes')
    render(
      <>
        <Analytics />
        <article>
          <h3>Turrón de Jijona</h3>
          <a href="https://www.amazon.es/dp/B0C8Z79RSC" rel="sponsored" onClick={(e) => e.preventDefault()}>
            Ir a Amazon
          </a>
        </article>
        <a href="/guias">Guías</a>
      </>,
    )
    await act(async () => {})
    screen.getByRole('link', { name: 'Ir a Amazon' }).click()
    screen.getByRole('link', { name: 'Guías' }).addEventListener('click', (e) => e.preventDefault())
    screen.getByRole('link', { name: 'Guías' }).click()
    expect(sdk.logEvent).toHaveBeenCalledTimes(1)
    expect(sdk.logEvent).toHaveBeenCalledWith(
      { app: 'analytics' },
      'clic_tienda',
      expect.objectContaining({ tienda: 'amazon', tipo_pagina: 'guia', producto: 'Turrón de Jijona' }),
    )
    act(() => writeConsent('no', 'analytics'))
    screen.getByRole('link', { name: 'Ir a Amazon' }).click()
    expect(sdk.logEvent).toHaveBeenCalledTimes(1)
  })

  it('runs on a Telegram preview page without an answer, but not after a rejection', async () => {
    onHost('www.patobarato.com', '/oferta/amazon/freidora-b0abcdef12', '?preview')
    const { unmount } = render(<Analytics />)
    await act(async () => {})
    expect(sdk.setAnalyticsCollectionEnabled).toHaveBeenLastCalledWith({ app: 'analytics' }, true)
    unmount()
    sdk.setAnalyticsCollectionEnabled.mockClear()
    window.localStorage.setItem(CONSENT_KEYS.analytics, 'no')
    render(<Analytics />)
    await act(async () => {})
    expect(sdk.setAnalyticsCollectionEnabled).not.toHaveBeenCalledWith({ app: 'analytics' }, true)
  })

  it('never loads outside the live site, even with consent', async () => {
    onHost('localhost')
    window.localStorage.setItem(CONSENT_KEYS.analytics, 'yes')
    render(<Analytics />)
    await act(async () => {})
    expect(sdk.initializeApp).not.toHaveBeenCalled()
  })

  it('the Awin choice alone does not load Analytics', async () => {
    onHost('www.patobarato.com')
    window.localStorage.setItem(CONSENT_KEYS.awin, 'yes')
    render(<Analytics />)
    await act(async () => {})
    expect(sdk.initializeApp).not.toHaveBeenCalled()
  })
})

describe('clearAnalyticsCookies', () => {
  it('expires the _ga cookies and leaves the others', () => {
    document.cookie = '_ga=GA1.1.123; path=/'
    document.cookie = '_ga_1Q64TCCR6F=GS1.1.456; path=/'
    document.cookie = 'other=1; path=/'
    clearAnalyticsCookies()
    expect(document.cookie).not.toMatch(/_ga/)
    expect(document.cookie).toMatch(/other=1/)
  })
})
