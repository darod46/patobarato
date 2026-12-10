'use client'

import {
  BellRing,
  BookOpen,
  CalendarDays,
  ExternalLink,
  LogOut,
  Menu,
  MousePointerClick,
  Tag,
  Ticket,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { createBrowserSupabase } from '../lib/supabase/browser'

const LINKS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/ofertas', label: 'Ofertas', icon: Tag },
  { href: '/cupones', label: 'Cupones', icon: Ticket },
  { href: '/guias', label: 'Guías', icon: BookOpen },
  { href: '/eventos', label: 'Eventos', icon: CalendarDays },
  { href: '/clics', label: 'Clics', icon: MousePointerClick },
  { href: '/seguimiento', label: 'Seguimiento', icon: BellRing },
]

const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL

/** Sidebar on desktop (lg); a top bar with a drawer below that. */
export function AppNav({ isOwner }: { isOwner: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const links = isOwner ? [...LINKS, { href: '/usuarios', label: 'Usuarios', icon: Users }] : LINKS

  async function signOut() {
    await createBrowserSupabase().auth.signOut()
    router.replace('/login')
    router.refresh()
  }

  const brand = (
    <Link href="/ofertas" className="flex items-center gap-2 font-display text-lg font-bold text-white">
      <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-accent text-sm text-accent-ink">
        PB
      </span>
      <span>
        PatoBarato <span className="text-sm font-medium text-white/60">Admin</span>
      </span>
    </Link>
  )

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-ink px-4 lg:hidden">
        {brand}
        <button
          type="button"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-white hover:bg-white/10"
          aria-label="Menú"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X aria-hidden size={22} /> : <Menu aria-hidden size={22} />}
        </button>
      </header>
      {open && <div aria-hidden className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`${open ? 'flex' : 'hidden'} fixed inset-y-0 left-0 z-40 w-64 flex-col bg-ink px-3 py-4 lg:flex lg:w-60`}
      >
        <div className="hidden px-2 pb-6 lg:block">{brand}</div>
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
          {links.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`)
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                  active ? 'bg-white/10 text-white' : 'text-white/70 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon aria-hidden size={18} />
                {label}
              </Link>
            )
          })}
        </nav>
        <div className="flex flex-col gap-1 border-t border-white/10 pt-3">
          {WEB_URL && (
            <a
              href={WEB_URL}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-white/70 hover:bg-white/5 hover:text-white"
            >
              <ExternalLink aria-hidden size={18} />
              Ver la web
            </a>
          )}
          <button
            type="button"
            onClick={signOut}
            className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-white/70 hover:bg-white/5 hover:text-white"
          >
            <LogOut aria-hidden size={18} />
            Salir
          </button>
        </div>
      </aside>
    </>
  )
}
