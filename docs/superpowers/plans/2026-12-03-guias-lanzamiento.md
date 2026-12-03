# Guías de lanzamiento — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir el tipo de guía `lanzamiento` (modelo nuevo con fecha de salida y precio oficial frente a sus predecesores) y publicar con él la guía de la Fujifilm X-T6 el 4 de diciembre.

**Architecture:** Columnas nuevas en `guides` (`kind`) y `guide_items` (`release_date`, `launch_price`), expuestas por las vistas `web_guides` y `web_guide_items`. El script de migración de guías las acepta y valida. `GuideView` cambia de estructura para `kind = 'lanzamiento'`; el botón de los modelos nuevos dice «Reservar» hasta la fecha de salida y sale deshabilitado si aún no hay enlace.

**Tech Stack:** Supabase/Postgres (SQL), Node (script `.mjs` + `node --test`), Next.js 16 + React 19 + Tailwind 4 (vitest + Testing Library), admin Next.js (vitest).

**Spec:** `docs/superpowers/specs/2026-12-03-guias-lanzamiento-design.md`

## Global Constraints

- Solo iconos de `lucide-react`.
- Copy honesto: nada de afirmaciones sin respaldo; lo no confirmado por el fabricante se dice así.
- La web solo lee vistas `web_*` con la clave anónima.
- Guías `compra` (todas las existentes): ningún cambio visible.
- Commits: `git -c user.name=David -c user.email=$(git log -1 --format=%ae) commit`, mensaje terminado en las dos líneas `Co-Authored-By` / `Claude-Session` de la sesión.
- Fechas: «hoy» y la fecha de salida se comparan por día en Europe/Madrid.

## Review Focus

1. Un modelo nuevo **sin** tienda: botón «Reservar en Amazon» deshabilitado + «Aún no disponible en Amazon»; nunca un enlace vacío.
2. El día de salida (00:00 Madrid) el botón pasa de «Reservar en Amazon» a «Ir a Amazon» / «Ver precio en Amazon».
3. Guías `compra` y JSON sin `kind`: SQL generado idéntico salvo `kind` en el upsert; página idéntica.
4. Volver a ejecutar el SQL de una guía de lanzamiento no la convierte en `compra` (el upsert incluye `kind`).
5. Guardar desde el admin no borra `kind`, `release_date` ni `launch_price`.

---

### Task 1: Esquema y script de migración

**Files:**
- Create: `supabase/migrations/20261208000000_guias_lanzamiento.sql`
- Modify: `scripts/build-guides-migration.mjs` (`guideSql`)
- Test: `scripts/build-guides-migration.test.mjs`

**Interfaces:**
- Produces: columnas `guides.kind` (`'compra' | 'lanzamiento'`, por defecto `'compra'`), `guide_items.release_date date`, `guide_items.launch_price numeric(10,2)`; vistas `web_guides.kind`, `web_guide_items.release_date`, `web_guide_items.launch_price`.
- JSON: `guide.kind?`, `item.release_date?` (`YYYY-MM-DD`), `item.launch_price?` (número > 0).

- [ ] **Step 1: Tests que fallan** en `build-guides-migration.test.mjs`:
  - `lanzamiento`: el SQL contiene `kind` en insert y en `do update set kind = excluded.kind`, y los items nuevos llevan `'2026-12-17'::date` y `2099`.
  - Un item con `release_date` sin `asin` ni `stores` es válido y no genera `insert into guide_item_stores`.
  - Errores: `lanzamiento` con 1 item o con 7; sin ningún item con `release_date`; sin ningún item sin ella; un item nuevo después de uno anterior; `release_date` `'2026-13-40'`; `launch_price` `0`; `kind` `'otro'`.
  - Guía sin `kind`: el SQL inserta `'compra'` y las reglas de siempre (item sin asin ni stores sigue fallando).
- [ ] **Step 2:** `node --test scripts/build-guides-migration.test.mjs` → FAIL.
- [ ] **Step 3: Implementar** en `guideSql`: validación de arriba; rango de items 2–6 para `lanzamiento`; columnas `kind` (siempre) y `release_date`, `launch_price` (en el insert de items, `null` si faltan); `kind = excluded.kind` en el upsert.
- [ ] **Step 4: Migración de esquema**: `alter table` con las tres columnas y el `check`, y `create or replace view` de `web_guides` y `web_guide_items` copiando la definición vigente (la de `20261129000000_guides_widget.sql` o posterior; comprobar con `grep -l "create or replace view web_guide_items"` cuál es la última) y añadiendo las columnas nuevas **al final** de la lista de columnas (Postgres no permite reordenarlas en `create or replace view`). Mantener `revoke`/`grant` y `notify pgrst, 'reload schema'`.
- [ ] **Step 5:** tests → PASS; regenerar una migración existente (p. ej. `content/guides-diciembre-5`) y comprobar con `diff` que solo cambia por `kind`.
- [ ] **Step 6: Commit** `guías: tipo lanzamiento en el esquema y el script de migración`.

### Task 2: Datos en la web

**Files:**
- Modify: `web/src/lib/types.ts`, `web/src/lib/guides-data.ts`, `web/src/lib/guides.ts`
- Test: `web/src/lib/guides-data.test.ts`, `web/src/lib/guides.test.ts`

**Interfaces:**
- Produces:
  - `GuideSummary.kind: 'compra' | 'lanzamiento'` (valor desconocido o nulo → `'compra'`).
  - `GuideItem.releaseDate: string | null` (`YYYY-MM-DD`), `GuideItem.launchPrice: number | null`.
  - `isUpcoming(releaseDate: string | null, now: Date): boolean` — `true` si la fecha es posterior al día de hoy en Europe/Madrid.
  - `launchInfo(items: GuideItem[]): { releaseDate: string; fromPrice: number | null } | null` — fecha del primer item con `releaseDate` (por posición) y menor `launchPrice`; `null` si ninguno.

- [ ] **Step 1: Tests que fallan**: mapeo de `kind`, `release_date`, `launch_price` (numérico desde texto) y valores por defecto; `isUpcoming('2026-12-17', 2026-12-16T22:59Z)` → `true`, `(…, 2026-12-16T23:00Z)` → `false` (medianoche de Madrid en invierno), `null` → `false`; `launchInfo` con dos modelos nuevos (2099 y 2399) → `{ releaseDate: '2026-12-17', fromPrice: 2099 }`.
- [ ] **Step 2:** vitest → FAIL. **Step 3:** implementar. **Step 4:** vitest → PASS.
- [ ] **Step 5: Commit** `web: datos de las guías de lanzamiento`.

### Task 3: Página de la guía de lanzamiento

**Files:**
- Modify: `web/src/components/GuideView.tsx`, `web/src/components/guides/GuideToc.tsx`, `web/src/components/guides/GuideItemCard.tsx`, `web/src/components/guides/StoreRow.tsx`, `web/src/components/BuyButton.tsx`
- Test: `web/src/components/GuideView.test.tsx`, `web/src/components/guides/*.test.tsx` existentes

**Interfaces:**
- Consumes: `isUpcoming`, `launchInfo`, `Guide.kind`, `GuideItem.releaseDate/launchPrice` (Task 2).
- Produces: `BuyButton` prop `disabled?: boolean` (renderiza un `<button disabled>` con el mismo estilo atenuado, sin `href`); `StoreRow` prop `upcoming?: boolean` (etiqueta «Reservar en <tienda>»); `GuideToc` prop `kind`.

- [ ] **Step 1: Tests que fallan** (en `GuideView.test.tsx`, guía `lanzamiento` con X-T6 sin tienda y `releaseDate` futura, X-T5 con ASIN):
  - Cabecera: «Lanzamiento» y «Sale a la venta el 17 de diciembre · Precio oficial desde 2099 €» (formato con `formatPrice`); con `now` posterior: «A la venta desde el 17 de diciembre».
  - Secciones con encabezados «Análisis», «Frente a sus predecesoras», «¿Para quién?», «Preguntas frecuentes», en ese orden; la ficha de la X-T6 dentro de «Análisis»; la de la X-T5 dentro de «Frente a sus predecesoras»; la tabla comparativa dentro de «Frente a sus predecesoras»; sin «Nuestra elección rápida».
  - X-T6 sin tienda: botón «Reservar en Amazon» deshabilitado y texto «Aún no disponible en Amazon»; ningún `a[href=""]`.
  - X-T6 con ASIN y fecha futura: enlace «Reservar en Amazon»; con fecha pasada: «Ver precio en Amazon» o «Ir a Amazon».
  - Ficha de la X-T6: «Sale el 17 de diciembre» y «Precio oficial: 2099 €».
  - Índice lateral con los cuatro apartados en ese orden.
  - Guía `compra` existente: los tests actuales siguen pasando sin cambios.
- [ ] **Step 2:** vitest → FAIL. **Step 3:** implementar (componentes nuevos solo si simplifican `GuideView`). **Step 4:** vitest, `tsc`, `lint` → PASS.
- [ ] **Step 5: Comprobación visual**: con el servidor de datos de prueba (`scratchpad/mock4.mjs` + guía de lanzamiento de ejemplo) captura de escritorio y móvil de la guía.
- [ ] **Step 6: Commit** `web: página de las guías de lanzamiento`.

### Task 4: Etiqueta «Lanzamiento» en listados

**Files:**
- Modify: `web/src/components/GuideTile.tsx`, `web/src/components/LatestGuideBanner.tsx`
- Test: `web/src/components/HomeGuides.test.tsx`, `web/src/components/LatestGuideBanner.test.tsx`

- [ ] **Step 1: Tests que fallan**: una guía `lanzamiento` muestra «Lanzamiento» en `GuideTile` (junto a la categoría) y en el banner («Último lanzamiento · Tecnología» en lugar de «Última guía · …»); una `compra`, no.
- [ ] **Step 2–4:** FAIL → implementar (icono Lucide `Rocket` o similar) → PASS.
- [ ] **Step 5: Commit** `web: etiqueta de lanzamiento en las tarjetas y el banner`.

### Task 5: Admin

**Files:**
- Test: `admin/src/lib/guides.test.ts` (o el existente que cubra `saveGuide`/`saveGuideItems`)

- [ ] **Step 1: Test**: `saveGuide` y `saveGuideItems` no envían `kind`, `release_date` ni `launch_price` en los `update` (las columnas quedan como estaban).
- [ ] **Step 2:** si falla, quitar esas claves de lo que se envía; si pasa, solo queda el test.
- [ ] **Step 3: Commit** `admin: guardar una guía no toca los campos de lanzamiento`.

### Task 6: Guía de la Fujifilm X-T6

**Files:**
- Create: `content/guides-lanzamientos/fujifilm-x-t6.json`, `content/guides-lanzamientos/_calendar.json`, `supabase/migrations/20261208010000_guia_fujifilm_x_t6.sql`, entrada en un doc de prompts de portada (`docs/guias-lanzamientos-portadas-prompts.md`).

- [ ] **Step 1: Investigar** (WebSearch + web-fetch, Amazon.es con el navegador): especificaciones oficiales de la X-T6 (Fujifilm), fecha de venta y precio oficial en España (cuerpo y kits), y especificaciones de los predecesores que se venden nuevos en Amazon.es (X-T5; X-T50 o X-T30 III si encajan) con sus ASIN.
- [ ] **Step 2: Escribir el JSON** (`kind: 'lanzamiento'`, categoría `Tecnología`): intro = análisis; items nuevos primero con `release_date` y `launch_price` y sin tienda si no está en Amazon; mismas etiquetas de specs para todos; `how_to_choose_md` con secciones «## Compra la X-T6 si…», «## Ahorra con la X-T5 si…»; FAQ. Publicación el 4 de diciembre (hora a confirmar con David; por defecto 09:00).
- [ ] **Step 3:** generar la migración con `build-guides-migration.mjs`, tests del script → PASS.
- [ ] **Step 4: Commit** `Guía de lanzamiento de la Fujifilm X-T6`.

### Final

- [ ] `web`: `npx vitest run`, `npx tsc --noEmit --incremental false`, `npm run lint`, `npx next build`; `admin`: `npx vitest run`, `tsc`; `node --test scripts/build-guides-migration.test.mjs`.
- [ ] Bundle `f89a841..main` y sincronizar con el repo local de David.
- [ ] Informar a David: ejecutar en Supabase primero `20261208000000_guias_lanzamiento.sql` y después `20261208010000_guia_fujifilm_x_t6.sql`; prompt de portada; cómo habilitar el botón cuando Amazon liste la X-T6 (admin → guía → tienda Amazon con el ASIN).
