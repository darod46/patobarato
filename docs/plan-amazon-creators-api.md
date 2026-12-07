# Plan de mejoras con la Creators API de Amazon

Diciembre de 2026. Amazon Afiliados ha aprobado la cuenta y hay acceso a la Creators API (la sustituta de la
PA-API 5). Este documento recoge lo que ya está hecho, lo que conviene hacer después y en qué orden.

## Lo que ya está hecho

- El bot tiene un cliente de la Creators API (`bot/src/patobarato/stores/amazon_creators.py`) y un runner,
  `amazon_api`, que cada 4 horas lee precio, precio de referencia y foto de cada producto de Amazon que la web
  enseña: chollos activos, productos con alerta de precio y productos de las guías. Lee 10 productos por
  petición y hace una petición por segundo.
- Cada lectura se guarda en `amazon_api_items`. Las vistas `web_deals`, `web_deal_pages`, `web_tracked_pages`
  y `web_guide_items` añaden esas columnas a las filas de Amazon solo si la lectura tiene menos de 24 horas.
- La web muestra de Amazon únicamente eso: precio, precio tachado y descuento de la API, la foto de la API y,
  junto al precio, cuándo se leyó. Sin lectura reciente, la ficha queda como hasta ahora (pato de la categoría
  y «Ver precio en Amazon»). Los chollos de Amazon no llevan «Mínimo histórico» ni historial de precios.
- El canal de Telegram vuelve a aparecer en toda la web.
- Los posts de Telegram siguen enlazando a la ficha de la web (`AMAZON_LINKS_TO_WEB=true`).

## Lo que hay que vigilar desde el primer día

Estos puntos salen de la documentación de la Creators API (páginas «API Rates» y «Error Codes»), leída el
7 de diciembre de 2026:

- **El acceso se pierde sin ventas.** La cuenta deja de tener acceso si no genera ventas cualificadas durante
  30 días seguidos, y lo recupera a los dos días de enviarse una venta. Otra página habla de 10 ventas
  cualificadas en los últimos 30 días. Las dos frases no dicen lo mismo: conviene contar con la más exigente.
  Si pasa, el runner falla con `AssociateNotEligible` (se ve en `sources.last_error`) y la web vuelve sola al
  modo sin precios de Amazon al caducar las lecturas.
- **Límite de uso.** Durante los primeros 30 días, 1 petición por segundo y 8.640 al día. Después depende de
  los ingresos por artículos enviados. Con 10 productos por petición, una pasada de 2.000 productos son
  200 peticiones: hay margen de sobra.
- **Las ventas que cuentan son las de enlaces de la API.** La documentación define los ingresos que suben el
  límite como los de pedidos que vienen de enlaces creados con la Creators API, y pide no modificar los
  parámetros de esos enlaces. Hoy los enlaces de Amazon los construye el bot con el ASIN y el tag. Ver la
  mejora 1.

No he leído el Acuerdo Operativo ni las Políticas del Programa de Afiliados. La regla de las 24 horas y la de
mostrar la hora junto al precio vienen de las condiciones de la PA-API 5; conviene confirmarlas en las
condiciones actuales antes de darlas por cerradas.

## Mejoras, por orden

### 1. Usar el enlace que devuelve la API (prioridad alta)

Cada producto llega con su `detailPageURL`, ya con el tag y los parámetros de atribución de la API. Guardarlo
en `amazon_api_items` y usarlo en el botón de compra de la web cuando la lectura sea reciente. Así las ventas
cuentan para mantener el acceso y subir el límite. Es un cambio pequeño: una columna, el cliente ya recibe el
campo y `BuyButton` ya admite la URL que se le pase (hay que ver cómo convive con el subtag de seguimiento).

### 2. Dejar de leer la página de amazon.es (prioridad alta)

El bot todavía saca de la página de Amazon el precio al publicar un chollo, en `check-deals`, en los precios de
las guías y en las alertas de precio. Con la API:

- `AmazonStore.fetch_price` y `find_image` pasan a usar la API y la lectura de la página queda solo como
  último recurso, o se elimina.
- `check-deals` deja de sufrir captchas y bloqueos y puede comprobar todos los chollos activos en cada pasada
  (60 peticiones para 600 chollos) en vez de 600 visitas con pausas.
- Se puede terminar un chollo por falta de stock (`availability`), no solo porque suba el precio.
- Los precios de las guías y las alertas de @patobaratobot dejan de fallar cuando Amazon sirve una página
  genérica.

### 3. Chollos de Amazon por detección propia

Hoy los chollos de Amazon llegan de otros canales de Telegram. Con la API se pueden vigilar los productos que
ya conocemos (catálogo, guías, alertas) y publicar cuando el descuento sobre el precio de referencia supere un
umbral, sin depender de terceros. `dealDetails` indica además si es una oferta flash, a qué hora termina y qué
porcentaje se ha reclamado: sirve para escribir «termina hoy a las 23:59» en el post y en la ficha.

### 4. Mejor contenido en las fichas

- `itemInfo.features` (las viñetas del producto) y la marca como contexto para DeepSeek: descripciones más
  precisas y menos fichas «finas» sin indexar.
- Título oficial de la API para los productos añadidos solo por URL.
- Con precio visible, las fichas de Amazon ya emiten el JSON-LD de producto y entran en el sitemap sin el
  límite de 3 días; revisar en Search Console cómo evolucionan los fragmentos de producto.

### 5. Guías

- Validar en `scripts/build-guides-migration.mjs` (o en un runner) que cada ASIN de una guía existe y tiene
  oferta: evita publicar guías con productos descatalogados.
- `searchItems` para proponer productos al preparar una guía. Resuelve además que yo no pueda abrir amazon.es
  desde el navegador: la búsqueda se haría por la API desde el bot.
- Avisar en el admin cuando un producto de una guía lleve días sin oferta para sustituirlo.

### 6. Telegram

Dar de alta el canal en la cuenta de Afiliados y, cuando esté aceptado, poner `AMAZON_LINKS_TO_WEB=false` en
el bot y en el admin para que los posts enlacen directamente a Amazon. Usar en el post la foto de la API.

### 7. Pequeñas mejoras de la web

- Ordenar «por descuento» con el descuento de la API (hoy la vista ordena por el del precio publicado).
- Mostrar la disponibilidad («Quedan pocas unidades») cuando la API la dé.
- Variantes del producto (`getVariations`) en la ficha: otras tallas, colores o capacidades con su precio.
