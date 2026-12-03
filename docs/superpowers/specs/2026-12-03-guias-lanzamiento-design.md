# Guías de lanzamiento — diseño

## Por qué

David quiere un tipo de guía para productos recién anunciados (una cámara, un móvil, un videojuego): se publica cuando el fabricante lo presenta, antes o alrededor de la salida a la venta. La primera es la Fujifilm X-T6 (presentada esta semana; salida a la venta prevista el 17 de diciembre de 2026), para publicar el 4 de diciembre.

El lector debe poder hacer cualquiera de las dos cosas: **reservar el modelo nuevo** o **ahorrar comprando un modelo anterior**. La guía le ayuda a decidir.

## Qué es

Una guía normal (`guides`, `/guias/<slug>`) con `kind = 'lanzamiento'`. Sus productos son:

- uno o más **modelos nuevos** (p. ej. X-T6 solo cuerpo y X-T6 con objetivo), cada uno con fecha de salida y precio oficial;
- uno a tres **predecesores** (p. ej. X-T5, X-T4), productos normales con su enlace de compra.

La página se ordena así:

```
[Portada]  LANZAMIENTO · Tecnología
           Título · subtítulo
           Sale a la venta el 17 de diciembre · Precio oficial desde 2.099 €   (tras la fecha: «A la venta desde el 17 de diciembre»)
1. Análisis                    intro_md (qué trae) + ficha(s) del modelo nuevo con [Reservar en Amazon]
2. Frente a sus predecesoras   tabla comparativa de todos los productos + fichas de los anteriores con [Ir a Amazon]
3. ¿Para quién?                how_to_choose_md (secciones «## …»), p. ej. «Compra la X-T6 si…», «Ahorra con la X-T5 si…»
4. Preguntas frecuentes
```

## Objetivos

- Tipo de guía `lanzamiento` con fecha de salida y precio oficial por modelo nuevo.
- Botón del modelo nuevo: «Reservar en <tienda>» mientras la fecha de salida (día, hora de Madrid) no haya llegado; después, el texto normal de la tienda («Ir a Amazon»). Sin intervención manual.
- Si un modelo nuevo no tiene ningún enlace de tienda (aún no hay reserva), su ficha muestra el botón de Amazon **deshabilitado** («Reservar en Amazon», no pulsable, con la nota «Aún no disponible en Amazon»). Cuando David informa el enlace (ASIN), el botón se habilita solo. Decidido por David.
- Estructura de página de arriba, con sus propios títulos de sección e índice lateral coherente.
- Etiqueta «Lanzamiento» en la tarjeta del listado `/guias`, en las tarjetas de la portada y en el banner de la última guía.
- Mismo flujo de publicación: JSON en `content/<dir>/`, `scripts/build-guides-migration.mjs` genera el SQL, David lo ejecuta.

## No objetivos (v1)

- Sección o ruta aparte (`/lanzamientos`). Descartado: duplicaría precios, admin, sitemap y portada.
- Editar el tipo, la fecha o el precio oficial desde el admin. El admin sigue funcionando para el resto de campos y no debe borrar los nuevos al guardar.
- Convertir la guía en guía normal al salir el producto, avisos de salida, alertas de precio.
- Cambios en el bot (revisión de precios) más allá de que siga funcionando con estos productos.

## Anti-objetivos

- Presentar como confirmado lo que es rumor: el texto distingue lo anunciado por el fabricante de lo filtrado o lo no confirmado («Fujifilm no lo ha confirmado»).
- Un botón «Reservar» que lleve a algo que no es una reserva (un producto distinto, una ficha de un vendedor dudoso).
- Precios en el texto escrito por el LLM (regla general de copy honesto). El precio oficial es un dato estructurado que pinta la UI, no texto libre.

## Enfoques considerados

- **A. Tipo dentro de las guías (elegido).** Columnas nuevas en `guides` y `guide_items`; `GuideView` cambia de estructura según el tipo. Reutiliza JSON, migraciones, precios, portadas, listado, sitemap y portada.
- **B. Tabla y ruta propias.** Más limpio en abstracto, pero duplica casi todo.
- **C. Sin código.** Guía normal con la estructura en el texto; sin fecha, sin botón de reserva, sin etiqueta. Queda como plan B para el 4 de diciembre si A no llega.

## Datos

Migración nueva (después de `20261207040000`):

- `guides.kind text not null default 'compra' check (kind in ('compra', 'lanzamiento'))`.
- `guide_items.release_date date` (nulo = producto normal) y `guide_items.launch_price numeric(10,2)` (precio oficial en euros, nulo si no se conoce). Un item con `release_date` es un **modelo nuevo**.
- `web_guides` expone `kind`; `web_guide_items` expone `release_date` y `launch_price`. Recrear las vistas conservando columnas, filtros y permisos actuales (`revoke`/`grant`, `notify pgrst`).

JSON de guía:

```json
{ "kind": "lanzamiento", ...,
  "items": [
    { "position": 1, "asin": "…", "name": "Fujifilm X-T6 (solo cuerpo)", "release_date": "2026-12-17", "launch_price": 2099, ... },
    { "position": 2, "asin": "…", "name": "Fujifilm X-T5", ... } ] }
```

Validación en el script de migración (con tests):
- `kind` ausente = `compra`; reglas actuales sin cambios.
- `lanzamiento`: 2 a 6 items; al menos uno con `release_date` y al menos uno sin ella; los nuevos van primero; `release_date` es una fecha `YYYY-MM-DD` válida; `launch_price` número positivo si está.
- `checkSpecs` igual que ahora (mismas etiquetas en todos los items).
- El `_calendar.json` no cambia.

## Web

- Tipos: `GuideSummary.kind: 'compra' | 'lanzamiento'`; `GuideItem.releaseDate: string | null`, `GuideItem.launchPrice: number | null`. Lectura en `lib/guides-data.ts`.
- `GuideView`: con `kind === 'lanzamiento'`, la estructura de arriba. La cabecera muestra la línea de salida y precio (fecha del primer modelo nuevo; «Precio oficial desde» con el menor `launch_price`). Sin «Elección rápida» (QuickPicks). La tabla comparativa existente se reutiliza con todos los items. El índice lateral (`GuideToc`) lista Análisis, Frente a sus predecesoras, ¿Para quién?, Preguntas frecuentes.
- Botón: `BuyButton` ya acepta `label`; `StoreRow`/`GuideItemCard` pasan «Reservar en <tienda>» cuando el item tiene `releaseDate` en el futuro (comparación por día en Europe/Madrid).
- Ficha del modelo nuevo: muestra «Sale el 17 de diciembre» y «Precio oficial: 2.099 €» además de su precio en tienda si lo hay.
- Etiqueta «Lanzamiento»: `GuideTile`, `LatestGuideBanner` (junto a la categoría) y la tarjeta de `/guias`.
- Guías `compra`: sin ningún cambio visible.
- Datos estructurados: sin cambios en v1.

## Decisiones tomadas tras la revisión (de Claude, revisables)

- **Modelo nuevo sin enlace.** El script acepta items con `release_date` sin `asin` ni `stores` (con tests); el resto sigue necesitándolos. La ficha muestra el botón de Amazon deshabilitado (ver Objetivos). Al 3 de diciembre la X-T6 no está en Amazon.es; cuando aparezca, se añade el ASIN (regenerando el SQL o desde el admin).
- **Precio en tienda antes de la salida.** Si la tienda da precio de reserva, se muestra como cualquier precio; el precio oficial va aparte con su etiqueta. El bot no cambia: un ASIN de reserva sin precio queda como cualquier producto sin precio.
- **Volver a ejecutar el SQL.** El `on conflict (slug) do update` incluye `kind`; el insert de items incluye `release_date` y `launch_price`. Volver a ejecutarlo sobrescribe ediciones del admin, como hoy.
- **Admin.** Guardar una guía o sus items no debe borrar `kind`, `release_date` ni `launch_price`: comprobarlo en `admin/src/lib/guides.ts` y cubrirlo con un test.
- **Migraciones.** Dos ficheros: primero el de esquema (columnas y vistas) y después el de la guía de la X-T6 (directorio de contenido nuevo con su `_calendar.json`). David los ejecuta en ese orden.
- **Cambio de «Reservar» a «Comprar».** Se calcula en el servidor; la página de guía se regenera cada hora (ISR), así que el cambio llega como mucho una hora después de las 00:00 del día de salida. Aceptable.
- **Predecesores de la X-T6.** La X-T4 ya no se vende nueva en Amazon.es; se comparan las que sí: X-T5 y, si encaja, X-T50 o X-T30 III.

## Lo que decide quien lo construya

Nombres de componentes y archivos, cómo partir `GuideView`, iconos (solo Lucide), textos exactos de etiquetas no fijados aquí, y el formato de fecha (usar los helpers de `lib/format`).

## Restricciones

- Solo iconos Lucide. Copy honesto. La web solo lee vistas `web_*` con la clave anónima.
- Commits como David; David aplica el SQL en Supabase y hace push.
- La X-T6 se escribe con este formato en cuanto esté; si no llega a tiempo, se publica con el formato actual.
