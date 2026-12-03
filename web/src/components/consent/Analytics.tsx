'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { useConsent } from '../../lib/consent'
import { analyticsAllowed, clearAnalyticsCookies, describeStoreClick, isLiveSite } from '../../lib/analytics'
import { FIREBASE_CONFIG } from '../../lib/firebase-config'

type Loaded = {
  analytics: import('firebase/analytics').Analytics
  setEnabled: typeof import('firebase/analytics').setAnalyticsCollectionEnabled
  logEvent: typeof import('firebase/analytics').logEvent
}

let loading: Promise<Loaded | null> | null = null

/** Loads the Firebase SDK on demand (only where `analyticsAllowed`) and starts Analytics once per page load. */
function loadAnalytics(): Promise<Loaded | null> {
  loading ??= (async () => {
    const [{ initializeApp, getApps }, analyticsSdk] = await Promise.all([import('firebase/app'), import('firebase/analytics')])
    if (!(await analyticsSdk.isSupported())) return null
    const app = getApps()[0] ?? initializeApp(FIREBASE_CONFIG)
    return {
      analytics: analyticsSdk.getAnalytics(app),
      setEnabled: analyticsSdk.setAnalyticsCollectionEnabled,
      logEvent: analyticsSdk.logEvent,
    }
  })().catch(() => null)
  return loading
}

/**
 * Google Analytics (through Firebase) after the reader accepts analytics cookies, and on the Telegram preview
 * pages (`/oferta/…?preview`, which show no cookie banner) while the reader has not answered. Rejecting stops
 * collection and deletes the cookies; leaving a preview page without having accepted stops collection too. Page views,
 * including client-side navigations, are recorded by GA4's enhanced measurement (browser history events).
 * Clicks on affiliate links send a `clic_tienda` event: store, page type, path, page block and product title.
 */
export function Analytics() {
  const consent = useConsent('analytics')
  const pathname = usePathname() ?? ''
  useEffect(() => {
    if (!isLiveSite(window.location.hostname) || consent === undefined) return
    if (analyticsAllowed(consent, pathname, window.location.search)) {
      let loaded: Loaded | null = null
      void loadAnalytics().then((l) => {
        loaded = l
        l?.setEnabled(l.analytics, true)
      })
      // Capture phase: runs before the link's own handler (the Amazon link may navigate itself).
      const onClick = (event: MouseEvent) => {
        if (!loaded) return
        const click = describeStoreClick(event.target, window.location.pathname)
        if (click) loaded.logEvent(loaded.analytics, 'clic_tienda', click)
      }
      document.addEventListener('click', onClick, true)
      return () => document.removeEventListener('click', onClick, true)
    }
    if (loading) void loading.then((l) => l?.setEnabled(l.analytics, false))
    if (consent === 'no') clearAnalyticsCookies()
  }, [consent, pathname])
  return null
}
