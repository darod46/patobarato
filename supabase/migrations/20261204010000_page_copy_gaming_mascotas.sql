-- Editorial copy for the two category hashtags that had deals but no copy (gaming, mascotas).
-- Category pages are now indexed only with an editorial copy, so these two join the eight seeded on 2026-11-23.
-- Same conventions as 20261123000000_page_copy.sql: {deals} in its own sentence. No links to guides here:
-- the page lists its published guides on its own (RelatedGuides), so no link points to a guide not yet out.

insert into page_copy (kind, slug, title, h1, status, intro_md, faq)
values (
  'category', 'gaming',
  'Chollos de gaming hoy: mandos, periféricos y juegos',
  'Chollos de gaming',
  'published',
  $md$En esta sección reunimos los chollos para jugar: mandos, auriculares gaming, teclados y ratones, accesorios para consola, almacenamiento para PC y consola y, cuando aparecen, juegos y tarjetas. Las ofertas llegan de Amazon y AliExpress y el bot las publica en cuanto las encuentra.

Los periféricos y accesorios suelen bajar en Black Friday, en Prime Day y en las semanas previas a Navidad, mientras que los juegos se abaratan sobre todo unos meses después de su lanzamiento y en las rebajas de cada plataforma.

Antes de comprar, mira tres cosas. Primero, la compatibilidad: un mando o unos auriculares pueden funcionar en PC y no en una consola concreta, así que revisa la lista de la ficha. Segundo, la conexión: bluetooth es cómodo con móviles y consolas, pero en PC un receptor de 2,4 GHz o el cable suelen dar menos retraso. Tercero, en juegos físicos y tarjetas, comprueba la región y quién vende el producto.

Ahora mismo seguimos {deals} chollos activos en esta categoría.$md$,
  $json$[
    {"q": "¿Los accesorios de AliExpress funcionan en consolas oficiales?", "a_md": "Algunos sí y otros no. Revisa en la ficha la lista de compatibilidad y las opiniones de otros compradores con tu misma consola antes de comprar."},
    {"q": "¿Cuándo bajan de precio los mandos y periféricos?", "a_md": "Las bajadas más habituales llegan en Black Friday, Prime Day y antes de Navidad, aunque hay ofertas sueltas todo el año. La etiqueta «Mínimo histórico» indica que es el precio más bajo que hemos registrado para ese producto."},
    {"q": "¿Qué es un joystick de efecto Hall?", "a_md": "Un joystick que mide la posición con imanes en lugar de por contacto. Se desgasta menos y reduce el «drift», el movimiento fantasma que aparece en muchos mandos con el uso."}
  ]$json$::jsonb
)
on conflict (kind, slug) do update set title = excluded.title, h1 = excluded.h1, status = excluded.status,
  intro_md = excluded.intro_md, faq = excluded.faq;

insert into page_copy (kind, slug, title, h1, status, intro_md, faq)
values (
  'category', 'mascotas',
  'Chollos para mascotas hoy: perros y gatos',
  'Chollos para mascotas',
  'published',
  $md$Aquí están los chollos para perros, gatos y otras mascotas: fuentes y comederos, camas, rascadores, juguetes, correas y arneses, transportines, productos de higiene y, cuando aparecen, comida y arena. Las ofertas llegan de Amazon y AliExpress y el bot las publica en cuanto las encuentra.

En mascotas, el precio por kilo o por unidad importa más que el precio del paquete: un saco grande de pienso o de arena suele salir más barato por kilo, pero solo compensa si lo vas a gastar antes de que se estropee y tienes sitio para guardarlo. Para comida y antiparasitarios, sigue siempre lo que te recomiende tu veterinario y no cambies de golpe solo por una oferta.

En accesorios como camas, arneses o transportines, la talla es lo que más devoluciones provoca: mide a tu mascota antes de comprar y compárala con la tabla de tallas de la ficha. En aparatos como fuentes o comederos automáticos, comprueba que se vendan los filtros y recambios de ese modelo.

Ahora mismo seguimos {deals} chollos activos en esta categoría.$md$,
  $json$[
    {"q": "¿Compensa comprar pienso en oferta?", "a_md": "Si es el que ya come tu mascota y la fecha de consumo preferente da margen, sí. Para cambiar de pienso, hazlo poco a poco y consulta antes con tu veterinario."},
    {"q": "¿Cómo acierto con la talla de un arnés o una cama?", "a_md": "Mide a tu mascota (contorno de pecho y cuello para un arnés, largo de nariz a cola para una cama) y compáralo con la tabla de tallas del vendedor. Si estás entre dos tallas, la grande suele ser la opción segura."},
    {"q": "¿Los productos de AliExpress para mascotas son seguros?", "a_md": "Para juguetes y accesorios, revisa los materiales, que no tengan piezas pequeñas que se puedan tragar y las opiniones de otros compradores. Para comida, medicamentos o antiparasitarios, compra en tiendas o marcas que te recomiende tu veterinario."}
  ]$json$::jsonb
)
on conflict (kind, slug) do update set title = excluded.title, h1 = excluded.h1, status = excluded.status,
  intro_md = excluded.intro_md, faq = excluded.faq;
