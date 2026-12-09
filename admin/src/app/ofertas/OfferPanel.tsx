'use client'

import { Send, Sparkles, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { JobStatus } from '../../components/JobStatus'
import { WhatsAppActions } from '../../components/WhatsAppActions'
import { enqueueJob, useJob, type JobType } from '../../lib/jobs'
import { PRODUCT_CATEGORIES } from '../../lib/categories'
import { parseMoney } from '../../lib/money'
import {
  deleteDrafts,
  getOffer,
  recentTelegramPublication,
  saveOffer,
  setOfferStatus,
  type OfferDetail,
  type OfferPatch,
} from '../../lib/offers'
import { storeName } from '../../lib/stores'
import { createBrowserSupabase } from '../../lib/supabase/browser'
import { cleanHashtags, dealEndText, telegramCaption, type PostInput } from '../../lib/telegram-format'
import { whatsappOffer } from '../../lib/whatsapp'
import { webDealUrl } from '../../lib/web-links'

const BTN = 'btn btn-secondary'
const PRIMARY = 'btn btn-primary'
const INPUT = 'field mt-1'

const madridDate = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

function parseHashtags(text: string): string[] {
  const tags = cleanHashtags(text.split(/[\s,]+/).map((t) => t.replace(/^#+/, '')))
  return [...new Set(tags)]
}

function stateLine(d: OfferDetail): string {
  if (d.status === 'draft') return 'Borrador'
  const base = d.channel === 'web' ? 'Solo web' : 'Telegram ✔'
  return d.status === 'ended' ? `${base} · Terminada` : base
}

function daysAgoText(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (days <= 0) return 'hoy'
  return days === 1 ? 'hace 1 día' : `hace ${days} días`
}

type Props = { id: string; onChanged: () => void; onDiscarded?: () => void }

export function OfferPanel({ id, onChanged, onDiscarded }: Props) {
  const [loaded, setLoaded] = useState<{ id: string; detail: OfferDetail; version: number } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const clientRef = useRef<ReturnType<typeof createBrowserSupabase> | null>(null)

  const load = useCallback(async () => {
    clientRef.current ??= createBrowserSupabase()
    try {
      const detail = await getOffer(clientRef.current, id)
      // A new version remounts the form, so texts written by the bot (DeepSeek) show up.
      setLoaded((prev) => ({ id, detail, version: prev && prev.id === id ? prev.version + 1 : 0 }))
      setLoadError(null)
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'No se pudo cargar la oferta')
    }
  }, [id])

  useEffect(() => {
    // oxlint-disable-next-line react-hooks/set-state-in-effect -- loads the panel data when the id changes
    void load()
  }, [load])

  if (loadError) return <p role="alert" className="text-sm text-danger">{loadError}</p>
  if (!loaded || loaded.id !== id) return <p role="status" className="text-sm text-muted">Cargando…</p>
  return (
    <OfferForm
      key={`${id}-${loaded.version}`}
      detail={loaded.detail}
      onDiscarded={() => {
        onChanged()
        onDiscarded?.()
      }}
      onRefresh={async () => {
        await load()
        onChanged()
      }}
    />
  )
}

function OfferForm({
  detail,
  onRefresh,
  onDiscarded,
}: {
  detail: OfferDetail
  onRefresh: () => Promise<void>
  onDiscarded: () => void
}) {
  const [title, setTitle] = useState(detail.title)
  const [price, setPrice] = useState(String(detail.price).replace('.', ','))
  const [previous, setPrevious] = useState(detail.previousPrice === null ? '' : String(detail.previousPrice).replace('.', ','))
  const [coupon, setCoupon] = useState(detail.coupon ?? '')
  const [beforeCoupon, setBeforeCoupon] = useState(detail.priceBeforeCoupon)
  const [hashtags, setHashtags] = useState(detail.hashtags.join(' '))
  const [description, setDescription] = useState(detail.description ?? '')
  const [category, setCategory] = useState(detail.category ?? '')
  const [shortTitle, setShortTitle] = useState(detail.shortTitle ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [jobId, setJobId] = useState<number | null>(null)
  const lastJob = useRef<{ type: JobType; payload: Record<string, unknown> } | null>(null)
  const handled = useRef<number | null>(null)
  const job = useJob(jobId)
  const client = useRef<ReturnType<typeof createBrowserSupabase> | null>(null)
  const db = () => (client.current ??= createBrowserSupabase())

  useEffect(() => {
    if (jobId === null || job.status !== 'done' || handled.current === jobId) return
    handled.current = jobId
    void onRefresh()
  }, [jobId, job.status, onRefresh])

  const priceNum = parseMoney(price)
  const previousNum = parseMoney(previous)
  const draft = detail.status === 'draft'
  const syncsTelegram = detail.channel === 'telegram' && detail.messageId !== null
  const payload = { publication_id: detail.id }

  // Like the bot: Amazon posts link to the deal page on the web while AMAZON_LINKS_TO_WEB is on.
  const webUrl = webDealUrl(detail.store, detail.asin, detail.slug)
  const input: PostInput = {
    title,
    price: priceNum ?? 0,
    previousPrice: previousNum !== null && priceNum !== null && previousNum > priceNum ? previousNum : null,
    coupon: coupon.trim() || null,
    hashtags: parseHashtags(hashtags),
    link: webUrl ?? detail.affiliateUrl,
    web: webUrl !== null,
    storeName: storeName(detail.store),
    priceBeforeCoupon: beforeCoupon,
    ended: detail.status === 'ended',
    // Like the bot: an ended post keeps its publish time; publishing or editing shows the current time.
    pricedAt: detail.status === 'ended' ? detail.publishedAt : new Date().toISOString(),
    tagline: detail.tagline,
    dealEndsAt: detail.dealEndsAt,
    primeOnly: detail.primeOnly,
  }

  function validate(): OfferPatch | null {
    if (!title.trim()) return fail('El título no puede estar vacío')
    if (priceNum === null || priceNum <= 0) return fail('El precio debe ser mayor que 0')
    if (previous.trim() && previousNum === null) return fail('El precio anterior no es un número válido')
    if (previousNum !== null && previousNum <= priceNum) return fail('El precio anterior debe ser mayor que el precio')
    return {
      title: title.trim(),
      price: priceNum,
      previousPrice: previousNum,
      coupon: coupon.trim() || null,
      priceBeforeCoupon: beforeCoupon,
      hashtags: parseHashtags(hashtags),
      ...((description.trim() !== (detail.description ?? '') ||
        category !== (detail.category ?? '') ||
        shortTitle.trim() !== (detail.shortTitle ?? '')) && {
        text: { description: description.trim() || null, category: category || null, shortTitle: shortTitle.trim() || null },
      }),
    }
  }
  function fail(message: string): null {
    setError(message)
    return null
  }

  async function enqueue(type: JobType, p: Record<string, unknown>) {
    lastJob.current = { type, payload: p }
    setJobId(await enqueueJob(db(), type, p))
  }

  async function run(action: () => Promise<void>) {
    setError(null)
    setBusy(true)
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }

  const syncJob = () => (syncsTelegram ? enqueue('sync_post', payload) : enqueue('revalidate', {}))

  const onSave = () =>
    run(async () => {
      const patch = validate()
      if (!patch) return
      await saveOffer(db(), detail.id, patch)
      await syncJob()
    })

  const onToggleEnded = (next: 'ended' | 'active') =>
    run(async () => {
      if (next === 'ended' && !window.confirm('¿Terminar esta oferta? El post de Telegram quedará marcado como terminado.')) return
      await setOfferStatus(db(), detail.id, next)
      await syncJob()
    })

  const onPublish = () =>
    run(async () => {
      const patch = validate()
      if (!patch) return
      await saveOffer(db(), detail.id, patch)
      const recent = await recentTelegramPublication(db(), detail.productId)
      if (recent && !window.confirm(`Ya se publicó ${daysAgoText(recent)}. ¿Publicar de todas formas?`)) return
      await enqueue('publish_draft', payload)
    })

  const onDiscard = () =>
    run(async () => {
      if (!window.confirm('¿Descartar este borrador? Se elimina y no se puede deshacer.')) return
      await deleteDrafts(db(), [detail.id])
      onDiscarded()
    })

  const onRewrite = () =>
    run(async () => {
      if (detail.descriptionManual && !window.confirm('DeepSeek reescribirá el título, la descripción y la categoría. ¿Seguir?'))
        return
      // DeepSeek writes from the saved title: keep what was typed (e.g. a title the store did not give).
      const patch = validate()
      if (!patch) return
      await saveOffer(db(), detail.id, patch)
      await enqueue('write_offer_text', payload)
    })

  const imageUrl = detail.imageUrl ? `/api/imagen?url=${encodeURIComponent(detail.imageUrl)}` : null

  return (
    <div className="space-y-6">
      <header className="flex gap-4">
        {imageUrl ? (
          <img src={imageUrl} alt="" className="size-20 shrink-0 rounded-lg border border-line bg-white object-contain p-1" />
        ) : (
          <div aria-hidden className="size-20 shrink-0 rounded-lg border border-line bg-surface" />
        )}
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`badge ${draft ? 'badge-warn' : detail.status === 'active' ? 'badge-success' : ''}`}>{stateLine(detail)}</span>
            <span className="badge">{storeName(detail.store)}</span>
            <span className="text-xs text-muted">{madridDate.format(new Date(detail.publishedAt))}</span>
          </div>
          <p className="line-clamp-2 text-sm font-semibold text-ink">{title || detail.title}</p>
          {detail.dealEndsAt && (
            <p data-testid="deal-ends" className="text-xs font-medium text-ink">
              {new Date(detail.dealEndsAt).getTime() > Date.now()
                ? `La oferta de Amazon termina ${dealEndText(detail.dealEndsAt, new Date().toISOString())}`
                : `La oferta de Amazon terminó ${dealEndText(detail.dealEndsAt, new Date().toISOString())}`}
              {detail.primeOnly && ' · Solo Prime'}
            </p>
          )}
          <a href={detail.affiliateUrl} target="_blank" rel="noreferrer" className="text-xs font-medium text-primary hover:underline">
            Abrir en la tienda
          </a>
        </div>
      </header>

      {draft && detail.botPublishedAt && (
        <p role="note" className="rounded-lg border border-warm-line bg-warm p-3 text-sm text-accent-ink">
          El bot ya la publicó {madridDate.format(new Date(detail.botPublishedAt))}
        </p>
      )}

      <section className="space-y-3">
        <h3 className="section-title">Publicación</h3>
        <label className="block text-sm font-medium">
          Título
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={INPUT} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Precio (€)
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={INPUT} />
          </label>
          <label className="block text-sm font-medium">
            Precio anterior (€)
            <input inputMode="decimal" value={previous} onChange={(e) => setPrevious(e.target.value)} className={INPUT} />
          </label>
          <label className="block text-sm font-medium">
            Cupón
            <input value={coupon} onChange={(e) => setCoupon(e.target.value)} className={INPUT} />
          </label>
          <label className="block text-sm font-medium">
            Hashtags
            <input value={hashtags} onChange={(e) => setHashtags(e.target.value)} className={INPUT} />
          </label>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={beforeCoupon} onChange={(e) => setBeforeCoupon(e.target.checked)} className="size-4 accent-primary" />
          El precio es sin aplicar el cupón
        </label>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="section-title">Ficha en la web</h3>
          {draft && (
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onRewrite}>
              <Sparkles aria-hidden size={16} />
              Reescribir con DeepSeek
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <label className="block text-sm font-medium">
            Título corto en la web
            <input
              value={shortTitle}
              onChange={(e) => setShortTitle(e.target.value)}
              placeholder="Vacío: se muestra el título completo"
              className={INPUT}
            />
          </label>
          <label className="block text-sm font-medium">
            Categoría
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT}>
              <option value="">Sin categoría</option>
              {PRODUCT_CATEGORIES.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-sm font-medium">
          Descripción en la web
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={INPUT} />
          <span className="field-hint">
            {detail.descriptionManual
              ? 'Editada a mano: el bot no la cambia.'
              : detail.description
                ? 'Escrita por DeepSeek. Si la editas, el bot ya no la cambia.'
                : draft
                  ? 'Sin texto todavía: pulsa «Reescribir con DeepSeek» o escríbela tú.'
                  : 'El bot la escribirá en unos minutos.'}{' '}
            Déjala vacía para que se genere de nuevo. Sin precios ni porcentajes.
          </span>
        </label>
      </section>

      <section className="space-y-2">
        <h3 className="section-title">Vista previa de Telegram</h3>
        {priceNum === null || priceNum <= 0 ? (
          <p className="text-sm text-muted">Escribe un precio válido para ver la vista previa.</p>
        ) : (
          <div
            data-testid="preview"
            className="whitespace-pre-wrap break-words rounded-lg border border-line bg-surface p-4 text-sm leading-relaxed"
            // The caption escapes all user text; only <b>, <s> and <code> are markup.
            dangerouslySetInnerHTML={{ __html: telegramCaption(input) }}
          />
        )}
      </section>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-2 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        {draft ? (
          <>
            <button type="button" className={PRIMARY} disabled={busy} onClick={onPublish}>
              <Send aria-hidden size={16} />
              Publicar en Telegram
            </button>
            <button type="button" className={BTN} disabled={busy} onClick={onSave}>
              Guardar
            </button>
            <button type="button" className="btn btn-danger ml-auto" disabled={busy} onClick={onDiscard}>
              <Trash2 aria-hidden size={16} />
              Descartar borrador
            </button>
          </>
        ) : (
          <>
            <button type="button" className={PRIMARY} disabled={busy} onClick={onSave}>
              {syncsTelegram ? 'Guardar y actualizar Telegram' : 'Guardar'}
            </button>
            {detail.status === 'ended' ? (
              <button type="button" className={BTN} disabled={busy} onClick={() => onToggleEnded('active')}>
                Reactivar
              </button>
            ) : (
              <button type="button" className={BTN} disabled={busy} onClick={() => onToggleEnded('ended')}>
                Terminar oferta
              </button>
            )}
          </>
        )}
      </div>

      <JobStatus
        jobId={jobId}
        onRetry={() => {
          const last = lastJob.current
          if (last) void run(() => enqueue(last.type, last.payload))
        }}
      />

      <WhatsAppActions text={whatsappOffer(input)} imageUrl={imageUrl} />
    </div>
  )
}
