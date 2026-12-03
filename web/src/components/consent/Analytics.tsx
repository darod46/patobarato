'use client'

import { useEffect } from 'react'
import { useConsent } from '../../lib/consent'
import { clearAnalyticsCookies, describeStoreClick, isLiveSite } from '../../lib/analytics'
import { FIREBASE_CONFIG } from '../../lib/firebase-config'

type Loaded = {
  analytics: import('firebase/analytics').Analytics
  setEnabled: typeof import('firebase/analytics').setAnalyticsCollectionEnabled
  logEvent: typeof import('firebase/analytics').logEvent
}

let loading: Promise<Loaded | null> | null = null

/** Loads the Firebase SDK on demand (never before consent) and starts Analytics once per page load. */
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
 * Google Analytics (through Firebase) only after the reader accepts analytics cookies. Withdrawing consent stops
 * collection and deletes the cookies; nothing is loaded while the choice is pending or rejected. Page views,
 * including client-side navigations, are recorded by GA4's enhanced measurement (browser history events).
 * Clicks on affiliate links send a `clic_tienda` event: store, page type, path, page block and product title.
 */
export function Analytics() {
  const consent = useConsent('analytics')
  useEffect(() => {
    if (!isLiveSite(window.location.hostname)) return
    if (consent === 'yes') {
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
    if (consent === 'no' && loading) {
      void loading.then((l) => l?.setEnabled(l.analytics, false))
      clearAnalyticsCookies()
    }
  }, [consent])
  return null
}
