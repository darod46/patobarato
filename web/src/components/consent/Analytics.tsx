'use client'

import { useEffect } from 'react'
import { useConsent } from '../../lib/consent'
import { clearAnalyticsCookies, isLiveSite } from '../../lib/analytics'
import { FIREBASE_CONFIG } from '../../lib/firebase-config'

type Loaded = {
  analytics: import('firebase/analytics').Analytics
  setEnabled: typeof import('firebase/analytics').setAnalyticsCollectionEnabled
}

let loading: Promise<Loaded | null> | null = null

/** Loads the Firebase SDK on demand (never before consent) and starts Analytics once per page load. */
function loadAnalytics(): Promise<Loaded | null> {
  loading ??= (async () => {
    const [{ initializeApp, getApps }, analyticsSdk] = await Promise.all([import('firebase/app'), import('firebase/analytics')])
    if (!(await analyticsSdk.isSupported())) return null
    const app = getApps()[0] ?? initializeApp(FIREBASE_CONFIG)
    return { analytics: analyticsSdk.getAnalytics(app), setEnabled: analyticsSdk.setAnalyticsCollectionEnabled }
  })().catch(() => null)
  return loading
}

/**
 * Google Analytics (through Firebase) only after the reader accepts analytics cookies. Withdrawing consent stops
 * collection and deletes the cookies; nothing is loaded while the choice is pending or rejected. Page views,
 * including client-side navigations, are recorded by GA4's enhanced measurement (browser history events).
 */
export function Analytics() {
  const consent = useConsent('analytics')
  useEffect(() => {
    if (!isLiveSite(window.location.hostname)) return
    if (consent === 'yes') {
      void loadAnalytics().then((loaded) => loaded?.setEnabled(loaded.analytics, true))
    } else if (consent === 'no' && loading) {
      void loading.then((loaded) => loaded?.setEnabled(loaded.analytics, false))
      clearAnalyticsCookies()
    }
  }, [consent])
  return null
}
