import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { AppNav } from '../components/AppNav'
import { getMembership } from '../lib/membership'
import { createServerSupabase } from '../lib/supabase/server'
import './globals.css'

export const metadata: Metadata = {
  title: 'PatoBarato Admin',
  robots: { index: false, follow: false },
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const membership = await getMembership(await createServerSupabase())
  return (
    <html lang="es">
      <body className="min-h-screen bg-surface font-sans text-ink antialiased">
        {membership ? (
          <>
            <AppNav isOwner={membership.isOwner} />
            <main className="px-4 py-6 sm:px-6 lg:ml-60 lg:px-8 lg:py-8">
              <div className="mx-auto max-w-[1600px]">{children}</div>
            </main>
          </>
        ) : (
          <main className="flex min-h-screen items-center justify-center px-4 py-10">
            <div className="card w-full max-w-sm p-6 sm:p-8">{children}</div>
          </main>
        )}
      </body>
    </html>
  )
}
