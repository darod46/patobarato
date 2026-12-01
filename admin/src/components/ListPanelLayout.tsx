'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, X } from 'lucide-react'
import { useCallback, type ReactNode } from 'react'

/** The open item lives in the URL as `?id=`; pages read and write it with this hook. */
// oxlint-disable-next-line react/only-export-components -- hook shared with the pages, specified to live here
export function usePanelId(): [string | null, (id: string | null) => void] {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const id = params.get('id')
  const setId = useCallback(
    (next: string | null) => {
      const q = new URLSearchParams(params.toString())
      if (next) q.set('id', next)
      else q.delete('id')
      const qs = q.toString()
      router.push(qs ? `${pathname}?${qs}` : pathname)
    },
    [router, pathname, params],
  )
  return [id, setId]
}

type Props = { list: ReactNode; panel: ReactNode | null; onClose: () => void }

/**
 * Desktop (lg, 1024 px): list on the left, a wide panel on the right that scrolls on its own.
 * Below that: the panel covers the screen with a back arrow.
 */
export function ListPanelLayout({ list, panel, onClose }: Props) {
  const open = panel !== null
  return (
    <div className={open ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(26rem,36rem)] lg:items-start lg:gap-6 2xl:grid-cols-[minmax(0,1fr)_44rem]' : ''}>
      <div className={open ? 'hidden lg:block' : ''}>{list}</div>
      {open && (
        <aside className="fixed inset-0 z-40 overflow-y-auto bg-white lg:sticky lg:top-8 lg:z-auto lg:max-h-[calc(100vh-4rem)] lg:rounded-xl lg:border lg:border-line lg:shadow-sm">
          <div className="sticky top-0 z-10 flex justify-end border-b border-line bg-white/95 px-2 py-1 backdrop-blur lg:px-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Volver"
              className="btn btn-ghost btn-sm mr-auto lg:mr-0"
            >
              <ArrowLeft aria-hidden size={18} className="lg:hidden" />
              <X aria-hidden size={18} className="hidden lg:block" />
            </button>
          </div>
          <div className="p-4 sm:p-6">{panel}</div>
        </aside>
      )}
    </div>
  )
}
