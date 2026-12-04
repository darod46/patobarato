#!/usr/bin/env node
// Builds a Supabase migration from content/guides/*.json (one guide per file) and
// content/guides/_calendar.json (publication days). Idempotent: guides upsert by slug and
// their items are replaced. Usage: node scripts/build-guides-migration.mjs [contentDir] [header] > supabase/migrations/<version>_guides_calendar.sql
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const DEFAULT_DIR = join(process.cwd(), 'content', 'guides')
const DEFAULT_HEADER = '-- Guías programadas: 24 guías de compra, una cada lunes (generado por scripts/build-guides-migration.mjs).'
const TAG = '$pb$'

/**
 * `hour`:00 Europe/Madrid (07:00 by default) for a calendar day: CET (UTC+1) until the last Sunday of March,
 * CEST (UTC+2) after.
 */
export function publishedAt(day, hour = 7) {
  const [y, m, d] = day.split('-').map(Number)
  const lastSundayMarch = new Date(Date.UTC(y, 2, 31))
  lastSundayMarch.setUTCDate(31 - lastSundayMarch.getUTCDay())
  const lastSundayOctober = new Date(Date.UTC(y, 9, 31))
  lastSundayOctober.setUTCDate(31 - lastSundayOctober.getUTCDay())
  const date = new Date(Date.UTC(y, m - 1, d))
  const summer = date >= lastSundayMarch && date < lastSundayOctober
  return `${day}T${String(hour - (summer ? 2 : 1)).padStart(2, '0')}:00:00Z`
}

function q(text) {
  // Any $ is rejected: a text ending in '$pb' or starting with 'pb$' would also close the quote early.
  if (text.includes('$')) throw new Error(`text contains $ (it could close the ${TAG} quote)`)
  return `${TAG}${text}${TAG}`
}
const arr = (items) => `array[${items.map(q).join(', ')}]::text[]`
const json = (value) => `${q(JSON.stringify(value))}::jsonb`

function storeSql(item, bySlug) {
  const itemId = `(select i.id from guide_items i where i.guide_id = ${bySlug} and i.position = ${item.position})`
  // A new model in a launch guide may not be in any store yet.
  if (!item.asin && !item.stores) return []
  if (!item.stores) {
    return [
      `insert into guide_item_stores (guide_item_id, store, external_id, url, position)`,
      `values (${itemId}, 'amazon', ${q(item.asin)}, ${q(`https://www.amazon.es/dp/${item.asin}`)}, 0);`,
    ]
  }
  return item.stores.flatMap((s, i) => [
    `insert into guide_item_stores (guide_item_id, store, external_id, url, note, position)`,
    `values (${itemId}, ${q(s.store)}, ${q(s.external_id)}, ${q(s.url)}, ${s.note ? q(s.note) : 'null'}, ${i});`,
  ])
}

/**
 * The comparison table has one row per spec label: every item must give the same labels, in the same
 * order, with a value, or the table fills up with «—».
 */
export function checkSpecs(guide) {
  const [first, ...rest] = guide.items
  if (!first) return
  const labels = (it) => (Array.isArray(it.specs) ? it.specs.map((s) => s.label) : [])
  const expected = labels(first)
  if (expected.length < 3) throw new Error(`${guide.slug}: item ${first.position} has fewer than 3 specs`)
  if (new Set(expected).size !== expected.length) throw new Error(`${guide.slug}: repeated spec label`)
  for (const it of [first, ...rest]) {
    const got = labels(it)
    if (got.join('|') !== expected.join('|')) {
      throw new Error(`${guide.slug}: item ${it.position} specs [${got.join(', ')}] differ from [${expected.join(', ')}]`)
    }
    for (const s of it.specs) {
      if (typeof s.value !== 'string' || !s.value.trim()) throw new Error(`${guide.slug}: item ${it.position} has an empty «${s.label}»`)
    }
  }
}

const KINDS = ['compra', 'lanzamiento']

/** A real calendar day written as YYYY-MM-DD. */
function isDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/**
 * Launch guides: the new models (with `release_date`) come first, then 1 or more previous models; a new model
 * may have no store yet. `launch_price` is the official price in euros.
 */
function checkLaunch(guide) {
  const items = [...guide.items].sort((a, b) => a.position - b.position)
  const isNew = (it) => it.release_date !== undefined && it.release_date !== null
  if (!items.some(isNew)) throw new Error(`${guide.slug}: a launch guide needs a new model (release_date)`)
  if (!items.some((it) => !isNew(it))) throw new Error(`${guide.slug}: a launch guide needs a previous model`)
  const firstOld = items.findIndex((it) => !isNew(it))
  if (items.slice(firstOld).some(isNew)) throw new Error(`${guide.slug}: new models must come first`)
  for (const it of items.filter(isNew)) {
    if (!isDay(it.release_date)) throw new Error(`${guide.slug}: item ${it.position} has an invalid release_date`)
    if (it.launch_price !== undefined && it.launch_price !== null && !(typeof it.launch_price === 'number' && it.launch_price > 0)) {
      throw new Error(`${guide.slug}: item ${it.position} has an invalid launch_price`)
    }
  }
}

export function guideSql(entry, guide) {
  checkSpecs(guide)
  const kind = guide.kind ?? 'compra'
  if (!KINDS.includes(kind)) throw new Error(`${guide.slug}: unknown kind ${kind}`)
  const launch = kind === 'lanzamiento'
  if (guide.title.length > 60) throw new Error(`${guide.slug}: title longer than 60 chars`)
  if (guide.widget && guide.widget !== 'neumaticos') throw new Error(`${guide.slug}: unknown widget ${guide.widget}`)
  // Rankings («los 10 mejores…») may list up to 10 products; launch guides 2 to 6; the other guides, 4 or 5.
  const [minItems, maxItems] = guide.widget ? [0, 5] : launch ? [2, 6] : guide.ranking ? [4, 10] : [4, 5]
  if (guide.items.length < minItems || guide.items.length > maxItems) throw new Error(`${guide.slug}: ${guide.items.length} items`)
  if (launch) checkLaunch(guide)
  for (const it of guide.items) {
    if (launch && it.release_date) continue
    if (!it.asin && !(Array.isArray(it.stores) && it.stores.length > 0)) throw new Error(`${guide.slug}: item ${it.position} has neither asin nor stores`)
  }
  const day = entry.day ?? entry.monday
  const widgetCol = guide.widget ? ', widget' : ''
  const widgetVal = guide.widget ? `, ${q(guide.widget)}` : ''
  const widgetSet = guide.widget ? ', widget = excluded.widget' : ''
  const bySlug = `(select id from guides where slug = ${q(guide.slug)})`
  const lines = [
    `-- ${entry.week}. ${guide.slug} → ${day}`,
    `insert into guides (slug, title, subtitle, category, intro_md, how_to_choose_md, faq, reading_minutes, status, published_at${widgetCol}, kind)`,
    `values (${q(guide.slug)}, ${q(guide.title)}, ${q(guide.subtitle)}, ${q(guide.category)}, ${q(guide.intro_md)}, ${q(guide.how_to_choose_md)}, ${json(guide.faq)}, ${guide.reading_minutes}, 'published', ${q(publishedAt(day, entry.hour))}::timestamptz${widgetVal}, '${kind}')`,
    `on conflict (slug) do update set title = excluded.title, subtitle = excluded.subtitle, category = excluded.category, intro_md = excluded.intro_md, how_to_choose_md = excluded.how_to_choose_md, faq = excluded.faq, reading_minutes = excluded.reading_minutes, status = 'published', published_at = excluded.published_at${widgetSet}, kind = excluded.kind, updated_at = now();`,
    `delete from guide_items where guide_id = ${bySlug};`,
  ]
  for (const item of [...guide.items].sort((a, b) => a.position - b.position)) {
    lines.push(
      `insert into guide_items (guide_id, position, name, award, summary_md, pros, cons, specs, release_date, launch_price)`,
      `values (${bySlug}, ${item.position}, ${q(item.name)}, ${q(item.award)}, ${q(item.summary_md)}, ${arr(item.pros)}, ${arr(item.cons)}, ${json(item.specs)}, ${item.release_date ? `${q(item.release_date)}::date` : 'null'}, ${item.launch_price ?? 'null'});`,
      ...storeSql(item, bySlug),
    )
  }
  return lines.join('\n')
}

export function build(dir = DEFAULT_DIR, header = DEFAULT_HEADER) {
  const calendar = JSON.parse(readFileSync(join(dir, '_calendar.json'), 'utf8'))
  const out = [header.startsWith('--') ? header : `-- ${header}`, '']
  const files = new Set(readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_')))
  for (const entry of calendar) {
    const file = `${entry.slug}.json`
    if (!files.has(file)) throw new Error(`missing ${dir}/${file}`)
    const guide = JSON.parse(readFileSync(join(dir, file), 'utf8'))
    if (guide.slug !== entry.slug) throw new Error(`${file}: slug mismatch`)
    out.push(guideSql(entry, guide), '')
  }
  return out.join('\n')
}

/**
 * Links between guides (`(/guias/<slug>)` in any text) that would be a 404 when the linking guide goes out:
 * the target is in no calendar under `root`, or it is published later. One message per broken link.
 */
export function guideLinkProblems(root) {
  const when = new Map()
  const files = []
  for (const sub of readdirSync(root, { withFileTypes: true })) {
    if (!sub.isDirectory()) continue
    const cal = join(root, sub.name, '_calendar.json')
    if (!existsSync(cal)) continue
    for (const entry of JSON.parse(readFileSync(cal, 'utf8'))) {
      when.set(entry.slug, publishedAt(entry.day ?? entry.monday, entry.hour))
      files.push({ slug: entry.slug, path: join(root, sub.name, `${entry.slug}.json`) })
    }
  }
  const problems = []
  for (const { slug, path } of files) {
    if (!existsSync(path)) continue
    const text = readFileSync(path, 'utf8')
    const seen = new Set()
    for (const [, target] of text.matchAll(/\(\/guias\/([a-z0-9-]+)[)#?]/g)) {
      if (seen.has(target) || target === slug) continue
      seen.add(target)
      if (!when.has(target)) problems.push(`${slug} links to ${target}, which is not in any calendar`)
      else if (when.get(target) > when.get(slug)) problems.push(`${slug} links to ${target}, published later (${when.get(target)})`)
    }
  }
  return problems
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*\//, ''))) {
  const [dir, header] = process.argv.slice(2)
  const contentDir = dir ? resolve(dir) : DEFAULT_DIR
  const ours = new Set(readdirSync(contentDir).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => f.slice(0, -5)))
  const broken = guideLinkProblems(resolve(contentDir, '..')).filter((p) => ours.has(p.split(' ')[0]))
  if (broken.length > 0) {
    process.stderr.write(`Enlaces a guías que darían 404:\n${broken.map((p) => `  ${p}`).join('\n')}\n`)
    process.exit(1)
  }
  process.stdout.write(build(contentDir, header))
}
