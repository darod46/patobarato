import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readdirSync, readFileSync } from 'node:fs'
import { build, checkSpecs, guideSql } from './build-guides-migration.mjs'


const base = {
  slug: 'g', title: 'Titulo', subtitle: 's', category: 'Motor', intro_md: 'i', how_to_choose_md: 'h',
  faq: [], reading_minutes: 3,
}
const item = (extra) => ({ position: 1, name: 'N', award: 'A', summary_md: 'm', pros: ['p'], cons: ['c'], specs: [{ label: 'A', value: '1' }, { label: 'B', value: '2' }, { label: 'C', value: '3' }], ...extra })

// The applied migration 20261124010000 predates later edits to content/guides (dates and texts), so
// it cannot be compared byte for byte with a fresh build; instead the Amazon SQL shape is pinned.
test('Amazon guides keep the original SQL shape (no widget, no note)', () => {
  const sql = guideSql({ week: 1, monday: '2026-11-23' }, {
    ...base, items: [1, 2, 3, 4].map((position) => item({ position, asin: `B00000000${position}` })),
  })
  assert.ok(sql.includes('insert into guides (slug, title, subtitle, category, intro_md, how_to_choose_md, faq, reading_minutes, status, published_at, kind)\n'))
  assert.ok(sql.includes("::timestamptz, 'compra')"))
  assert.ok(sql.includes(', kind = excluded.kind'))
  assert.ok(!sql.includes('widget'))
  assert.ok(sql.includes(
    "insert into guide_item_stores (guide_item_id, store, external_id, url, position)\n" +
    "values ((select i.id from guide_items i where i.guide_id = (select id from guides where slug = $pb$g$pb$) and i.position = 1), 'amazon', $pb$B000000001$pb$, $pb$https://www.amazon.es/dp/B000000001$pb$, 0);",
  ))
  assert.ok(sql.includes('-- 1. g → 2026-11-23'))
  assert.ok(sql.includes("$pb$2026-11-23T06:00:00Z$pb$::timestamptz, 'compra')"))
})

test('items with stores write store, url and note', () => {
  const url = 'https://www.neumaticos.es/neumaticos/michelin-205-55-16-crossclimate_2/108+200+201+202+205'
  const sql = guideSql({ week: 2, day: '2026-12-11' }, {
    ...base, widget: 'neumaticos',
    items: [1, 2, 3, 4].map((position) => item({ position, stores: [{ store: 'neumaticos', external_id: `x${position}`, url, note: 'Precio para 205/55 R16' }] })),
  })
  assert.match(sql, /insert into guide_item_stores \(guide_item_id, store, external_id, url, note, position\)/)
  assert.ok(sql.includes('$pb$neumaticos$pb$'))
  assert.ok(sql.includes(`$pb$${url}$pb$`))
  assert.ok(sql.includes('$pb$Precio para 205/55 R16$pb$'))
  assert.ok(sql.includes('2026-12-11T06:00:00Z'))
})

test('widget guide with 0 items is accepted and writes widget', () => {
  const sql = guideSql({ week: 1, day: '2026-12-04' }, { ...base, widget: 'neumaticos', items: [] })
  assert.ok(sql.includes('$pb$neumaticos$pb$'))
  assert.ok(sql.includes('widget = excluded.widget'))
  assert.ok(/guides \([^)]*widget[^)]*\)/.test(sql))
})

test('guide without widget needs 4-5 items and has no widget column', () => {
  assert.throws(() => guideSql({ week: 1, monday: '2026-11-23' }, { ...base, items: [] }), /items/)
})

test('build accepts a content dir and header', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guides-'))
  writeFileSync(join(dir, '_calendar.json'), JSON.stringify([{ week: 1, day: '2026-12-04', slug: 'g' }]))
  writeFileSync(join(dir, 'g.json'), JSON.stringify({ ...base, widget: 'neumaticos', items: [] }))
  const out = build(dir, '-- cabecera')
  assert.equal(out.split('\n')[0], '-- cabecera')
  assert.ok(out.includes('widget = excluded.widget'))
})

test('unknown widget and items without asin or stores are rejected', () => {
  assert.throws(() => guideSql({ week: 1, day: '2026-12-04' }, { ...base, widget: 'neumatikos', items: [] }), /unknown widget/)
  assert.throws(() => guideSql({ week: 1, day: '2026-12-04' }, { ...base, widget: 'neumaticos', items: [item({ stores: [] })] }), /neither asin nor stores/)
  assert.throws(() => guideSql({ week: 1, day: '2026-12-04' }, { ...base, widget: 'neumaticos', items: [item({})] }), /neither asin nor stores/)
})

test('rejects any $ in the text, which could close the $pb$ quote early', () => {
  for (const title of ['cuesta 5$pb', 'pb$ caro', 'precio $pb$']) {
    assert.throws(() => guideSql({ week: 1, monday: '2026-11-23' }, { ...base, title, widget: 'neumaticos', items: [] }), /contains \$/)
  }
})

test('rankings take up to 10 items and a calendar hour', () => {
  const items = Array.from({ length: 10 }, (_, i) => item({ position: i + 1, asin: `B00000001${i}` }))
  assert.throws(() => guideSql({ week: 1, day: '2026-12-01' }, { ...base, items }), /10 items/)
  const sql = guideSql({ week: 1, day: '2026-12-01', hour: 10 }, { ...base, ranking: true, items })
  assert.ok(sql.includes('$pb$2026-12-01T09:00:00Z$pb$::timestamptz'))
  assert.throws(() => guideSql({ week: 1, day: '2026-12-01' }, { ...base, ranking: true, items: [...items, item({ position: 11, asin: 'B0000000XX' })] }), /11 items/)
})

test('every item of a guide has the same spec labels, in the same order, with a value', () => {
  const specs = (labels) => labels.map((label) => ({ label, value: 'x' }))
  const guide = (a, b) => ({ ...base, items: [item({ position: 1, specs: specs(a) }), item({ position: 2, specs: specs(b) })] })
  assert.doesNotThrow(() => checkSpecs(guide(['A', 'B', 'C'], ['A', 'B', 'C'])))
  assert.throws(() => checkSpecs(guide(['A', 'B', 'C'], ['A', 'C', 'B'])), /differ/)
  assert.throws(() => checkSpecs(guide(['A', 'B', 'C'], ['A', 'B', 'D'])), /differ/)
  assert.throws(() => checkSpecs(guide(['A', 'B'], ['A', 'B'])), /fewer than 3/)
  assert.throws(() => checkSpecs({ ...base, items: [item({ specs: [{ label: 'A', value: ' ' }, { label: 'B', value: 'x' }, { label: 'C', value: 'x' }] })] }), /empty/)
})

test('all guides in content/ have complete comparison tables', () => {
  const root = join(import.meta.dirname, '..', 'content')
  for (const dir of readdirSync(root)) {
    for (const file of readdirSync(join(root, dir)).filter((f) => f.endsWith('.json') && !f.startsWith('_'))) {
      checkSpecs(JSON.parse(readFileSync(join(root, dir, file), 'utf8')))
    }
  }
})

const launch = (items, extra = {}) => ({ ...base, kind: 'lanzamiento', items, ...extra })
const newModel = (position, extra = {}) => item({ position, release_date: '2026-12-17', launch_price: 2099, ...extra })
const oldModel = (position) => item({ position, asin: `B00000000${position}` })

test('launch guides write kind, release date and launch price', () => {
  const sql = guideSql({ week: 1, day: '2026-12-04', hour: 9 }, launch([newModel(1, { asin: 'B0NEW00001' }), oldModel(2)]))
  assert.ok(sql.includes("::timestamptz, 'lanzamiento')"))
  assert.ok(sql.includes('insert into guide_items (guide_id, position, name, award, summary_md, pros, cons, specs, release_date, launch_price)'))
  assert.ok(sql.includes("$pb$2026-12-17$pb$::date, 2099);"))
  assert.ok(sql.includes('::jsonb, null, null);'))
})

test('a new model may have no store yet', () => {
  const sql = guideSql({ week: 1, day: '2026-12-04' }, launch([newModel(1), oldModel(2)]))
  const storeInserts = sql.split('insert into guide_item_stores').length - 1
  assert.equal(storeInserts, 1)
})

test('launch guides are validated', () => {
  const e = { week: 1, day: '2026-12-04' }
  assert.throws(() => guideSql(e, launch([newModel(1)])), /items/)
  assert.throws(() => guideSql(e, launch([newModel(1), ...[2, 3, 4, 5, 6, 7].map(oldModel)])), /items/)
  assert.throws(() => guideSql(e, launch([oldModel(1), oldModel(2)])), /new model/)
  assert.throws(() => guideSql(e, launch([newModel(1), newModel(2)])), /previous model/)
  assert.throws(() => guideSql(e, launch([oldModel(1), newModel(2)])), /first/)
  assert.throws(() => guideSql(e, launch([newModel(1, { release_date: '2026-13-40' }), oldModel(2)])), /release_date/)
  assert.throws(() => guideSql(e, launch([newModel(1, { launch_price: 0 }), oldModel(2)])), /launch_price/)
  assert.throws(() => guideSql(e, { ...launch([newModel(1), oldModel(2)]), kind: 'otro' }), /kind/)
})

test('a shopping guide still needs a store on every item', () => {
  assert.throws(
    () => guideSql({ week: 1, day: '2026-12-04' }, { ...base, items: [newModel(1), oldModel(2), oldModel(3), oldModel(4)] }),
    /neither asin nor stores/,
  )
})

test('guides only link to guides published no later than themselves (a later one would be a 404)', async () => {
  const { guideLinkProblems } = await import('./build-guides-migration.mjs')
  const root = mkdtempSync(join(tmpdir(), 'links-'))
  const dir = join(root, 'a')
  const { mkdirSync } = await import('node:fs')
  mkdirSync(dir)
  const g = (slug, intro) => ({ slug, intro_md: intro, how_to_choose_md: '', faq: [] })
  writeFileSync(join(dir, '_calendar.json'), JSON.stringify([
    { week: 1, day: '2026-12-04', hour: 10, slug: 'early' },
    { week: 2, day: '2026-12-10', slug: 'late' },
  ]))
  writeFileSync(join(dir, 'early.json'), JSON.stringify(g('early', 'Mira [la otra](/guias/late) y [esta](/guias/nope).')))
  writeFileSync(join(dir, 'late.json'), JSON.stringify(g('late', 'Antes salió [esta](/guias/early).')))
  assert.deepEqual(guideLinkProblems(root), [
    'early links to late, published later (2026-12-10T06:00:00Z)',
    'early links to nope, which is not in any calendar',
  ])
})

test('all guides in content/ only link to guides already published when they go out', async () => {
  const { guideLinkProblems } = await import('./build-guides-migration.mjs')
  assert.deepEqual(guideLinkProblems(join(import.meta.dirname, '..', 'content')), [])
})
