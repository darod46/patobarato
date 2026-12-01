-- Tablas comparativas completas: en 48 guías cada producto tenía características distintas y la tabla salía
-- llena de «—». Ahora todos los productos de una guía comparten las mismas filas, con valor en todas.
-- Solo cambia specs; el trigger de guide_items pone updated_at de cada guía a hoy.

-- airpods-baratos
update guide_items set specs = $pb$[{"label": "Diseño", "value": "Abierto"}, {"label": "Cancelación de ruido", "value": "Sí"}, {"label": "Autonomía con cancelación", "value": "Hasta 4 h (20 h con estuche)"}, {"label": "Resistencia", "value": "IP57"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'airpods-baratos') and position = 1;
update guide_items set specs = $pb$[{"label": "Diseño", "value": "Abierto"}, {"label": "Cancelación de ruido", "value": "Sí"}, {"label": "Autonomía con cancelación", "value": "Hasta 4 h (20 h con estuche)"}, {"label": "Resistencia", "value": "IP54"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'airpods-baratos') and position = 2;
update guide_items set specs = $pb$[{"label": "Diseño", "value": "Intraurales con almohadillas"}, {"label": "Cancelación de ruido", "value": "Sí, sellan el oído"}, {"label": "Autonomía con cancelación", "value": "Hasta 8 h"}, {"label": "Resistencia", "value": "IP57"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'airpods-baratos') and position = 3;
update guide_items set specs = $pb$[{"label": "Diseño", "value": "Diadema, circumaurales"}, {"label": "Cancelación de ruido", "value": "Sí"}, {"label": "Autonomía con cancelación", "value": "Hasta 20 h"}, {"label": "Resistencia", "value": "No indicada"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'airpods-baratos') and position = 4;

-- drones-menos-500
update guide_items set specs = $pb$[{"label": "Peso", "value": "Menos de 249 g (C0)"}, {"label": "Vídeo", "value": "4K"}, {"label": "Control", "value": "Mando RC-N3 incluido"}, {"label": "Destacado", "value": "Detección de obstáculos omnidireccional"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'drones-menos-500') and position = 1;
update guide_items set specs = $pb$[{"label": "Peso", "value": "Menos de 249 g (C0)"}, {"label": "Vídeo", "value": "4K/60 fps HDR"}, {"label": "Control", "value": "Mando RC-N3 incluido"}, {"label": "Destacado", "value": "Sensor de 1/1,3\", hasta 31 min de vuelo"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'drones-menos-500') and position = 2;
update guide_items set specs = $pb$[{"label": "Peso", "value": "135 g (C0)"}, {"label": "Vídeo", "value": "4K estabilizado"}, {"label": "Control", "value": "Sin mando: app o voz"}, {"label": "Destacado", "value": "Despega desde la palma de la mano"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'drones-menos-500') and position = 3;
update guide_items set specs = $pb$[{"label": "Peso", "value": "Menos de 249 g (C0)"}, {"label": "Vídeo", "value": "4K"}, {"label": "Control", "value": "Mando RC-N1C incluido"}, {"label": "Destacado", "value": "3 baterías, hasta 93 min en total"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'drones-menos-500') and position = 4;

-- mini-pc-menos-400
update guide_items set specs = $pb$[{"label": "Procesador", "value": "AMD Ryzen 5 6600H (6 núcleos)"}, {"label": "RAM", "value": "16 GB DDR5"}, {"label": "Almacenamiento", "value": "SSD 512 GB"}, {"label": "Gráfica", "value": "Radeon 660M"}, {"label": "Conexión", "value": "Wi-Fi 6, BT 5.2"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mini-pc-menos-400') and position = 1;
update guide_items set specs = $pb$[{"label": "Procesador", "value": "AMD Ryzen 5 6600H (6 núcleos)"}, {"label": "RAM", "value": "16 GB DDR5"}, {"label": "Almacenamiento", "value": "SSD 512 GB"}, {"label": "Gráfica", "value": "Radeon 660M"}, {"label": "Conexión", "value": "Wi-Fi 6, BT 5.2"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mini-pc-menos-400') and position = 2;
update guide_items set specs = $pb$[{"label": "Procesador", "value": "AMD Ryzen 7 H 255 (8 núcleos)"}, {"label": "RAM", "value": "16 GB LPDDR5 (soldada)"}, {"label": "Almacenamiento", "value": "SSD 512 GB"}, {"label": "Gráfica", "value": "Radeon 780M"}, {"label": "Conexión", "value": "Wi-Fi 6, USB4"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mini-pc-menos-400') and position = 3;
update guide_items set specs = $pb$[{"label": "Procesador", "value": "AMD Ryzen 5 7430U (6 núcleos)"}, {"label": "RAM", "value": "16 GB LPDDR4"}, {"label": "Almacenamiento", "value": "SSD 512 GB"}, {"label": "Gráfica", "value": "Radeon integrada"}, {"label": "Conexión", "value": "Wi-Fi 6, BT 5.2"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mini-pc-menos-400') and position = 4;
update guide_items set specs = $pb$[{"label": "Procesador", "value": "AMD Ryzen 3 4300U (4 núcleos)"}, {"label": "RAM", "value": "16 GB LPDDR4"}, {"label": "Almacenamiento", "value": "SSD 512 GB"}, {"label": "Gráfica", "value": "Radeon integrada, hasta 3 pantallas"}, {"label": "Conexión", "value": "Wi-Fi 5"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mini-pc-menos-400') and position = 5;

-- moldeadores-de-pelo
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Moldeador multifunción"}, {"label": "Potencia", "value": "1700 W"}, {"label": "Rizado automático", "value": "Sí, efecto Coanda"}, {"label": "Destacado", "value": "Función i.d. Curl"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'moldeadores-de-pelo') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Secador y moldeador"}, {"label": "Potencia", "value": "1400 W"}, {"label": "Rizado automático", "value": "Sí, efecto Coanda"}, {"label": "Destacado", "value": "2 rizadores, cepillo y concentrador; 700 g"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'moldeadores-de-pelo') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Moldeador multifunción"}, {"label": "Potencia", "value": "1400 W"}, {"label": "Rizado automático", "value": "No"}, {"label": "Destacado", "value": "14 cabezales, 3 temperaturas"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'moldeadores-de-pelo') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Cepillo de aire"}, {"label": "Potencia", "value": "1100 W"}, {"label": "Rizado automático", "value": "No"}, {"label": "Destacado", "value": "Iónico, 2 temperaturas y aire frío"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'moldeadores-de-pelo') and position = 4;

-- munecas-para-regalar
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Muñeco bebé blandito"}, {"label": "Edad (fabricante)", "value": "12 meses a 5 años"}, {"label": "Marca", "value": "Famosa"}, {"label": "Destacado", "value": "30 cm, 5 funciones con sonidos"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'munecas-para-regalar') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Muñeca bebé"}, {"label": "Edad (fabricante)", "value": "Desde 12 meses"}, {"label": "Marca", "value": "Zapf Creation"}, {"label": "Destacado", "value": "36 cm, 7 funciones, sin pilas"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'munecas-para-regalar') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Muñeca articulada"}, {"label": "Edad (fabricante)", "value": "Desde 3 años"}, {"label": "Marca", "value": "Famosa"}, {"label": "Destacado", "value": "16 articulaciones, con pelota de fitness"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'munecas-para-regalar') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Muñeca con ropa"}, {"label": "Edad (fabricante)", "value": "Desde 3 años"}, {"label": "Marca", "value": "Mattel"}, {"label": "Destacado", "value": "Conjunto y accesorios"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'munecas-para-regalar') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Casa de muñecas"}, {"label": "Edad (fabricante)", "value": "Desde 3 años"}, {"label": "Marca", "value": "Mattel"}, {"label": "Destacado", "value": "72 x 41 x 15 cm, más de 25 accesorios, sin muñeca"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'munecas-para-regalar') and position = 5;

-- perfume-mujer-para-regalar
update guide_items set specs = $pb$[{"label": "Familia", "value": "Gourmand, vainilla"}, {"label": "Notas", "value": "Jazmín, vainilla, almizcle"}, {"label": "Concentración", "value": "Eau de parfum"}, {"label": "Tamaño", "value": "50 ml"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'perfume-mujer-para-regalar') and position = 1;
update guide_items set specs = $pb$[{"label": "Familia", "value": "Floral oriental"}, {"label": "Notas", "value": "Almendra, café, jazmín, nardo"}, {"label": "Concentración", "value": "Eau de parfum"}, {"label": "Tamaño", "value": "50 ml"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'perfume-mujer-para-regalar') and position = 2;
update guide_items set specs = $pb$[{"label": "Familia", "value": "Floral aromático"}, {"label": "Notas", "value": "Lavanda, azahar, vainilla"}, {"label": "Concentración", "value": "Eau de parfum"}, {"label": "Tamaño", "value": "30 ml"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'perfume-mujer-para-regalar') and position = 3;
update guide_items set specs = $pb$[{"label": "Familia", "value": "Oriental, vainilla salada"}, {"label": "Notas", "value": "Jazmín de agua, mandarina verde, vainilla salada, sándalo"}, {"label": "Concentración", "value": "Eau de parfum"}, {"label": "Tamaño", "value": "80 ml"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'perfume-mujer-para-regalar') and position = 4;
update guide_items set specs = $pb$[{"label": "Familia", "value": "Floral afrutado"}, {"label": "Notas", "value": "Pomelo, lichi, peonía, rosa"}, {"label": "Concentración", "value": "Eau de parfum"}, {"label": "Tamaño", "value": "50 ml"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'perfume-mujer-para-regalar') and position = 5;

-- proyectores-para-casa
update guide_items set specs = $pb$[{"label": "Resolución nativa", "value": "1920 × 1080"}, {"label": "Brillo", "value": "Sin dato ANSI o ISO fiable"}, {"label": "Sistema", "value": "No (usa TV Stick)"}, {"label": "Sonido", "value": "Altavoces estéreo, Bluetooth 5.1"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'proyectores-para-casa') and position = 1;
update guide_items set specs = $pb$[{"label": "Resolución nativa", "value": "1920 × 1080"}, {"label": "Brillo", "value": "430 lúmenes ISO"}, {"label": "Sistema", "value": "Google TV"}, {"label": "Sonido", "value": "2 × 8 W, Dolby Audio"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'proyectores-para-casa') and position = 2;
update guide_items set specs = $pb$[{"label": "Resolución nativa", "value": "1920 × 1080"}, {"label": "Brillo", "value": "700 lúmenes"}, {"label": "Sistema", "value": "Google TV"}, {"label": "Sonido", "value": "20 W, Sound by Bose"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'proyectores-para-casa') and position = 3;
update guide_items set specs = $pb$[{"label": "Resolución nativa", "value": "1920 × 1080"}, {"label": "Brillo", "value": "3.000 lúmenes"}, {"label": "Sistema", "value": "Android TV"}, {"label": "Sonido", "value": "5 W mono"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'proyectores-para-casa') and position = 4;

-- que-grafica-comprar-1080p-1440p
update guide_items set specs = $pb$[{"label": "Memoria", "value": "12 GB GDDR6, 192 bits"}, {"label": "Resolución ideal", "value": "1080p"}, {"label": "Reescalado", "value": "XeSS 2"}, {"label": "Interfaz", "value": "PCIe 4.0 x8"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-grafica-comprar-1080p-1440p') and position = 1;
update guide_items set specs = $pb$[{"label": "Memoria", "value": "8 GB GDDR7, 128 bits"}, {"label": "Resolución ideal", "value": "1080p"}, {"label": "Reescalado", "value": "DLSS 4"}, {"label": "Interfaz", "value": "PCIe 5.0 x8"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-grafica-comprar-1080p-1440p') and position = 2;
update guide_items set specs = $pb$[{"label": "Memoria", "value": "16 GB GDDR6, 128 bits"}, {"label": "Resolución ideal", "value": "1440p"}, {"label": "Reescalado", "value": "FSR 4"}, {"label": "Interfaz", "value": "PCIe 5.0 x16"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-grafica-comprar-1080p-1440p') and position = 3;
update guide_items set specs = $pb$[{"label": "Memoria", "value": "16 GB GDDR7, 128 bits"}, {"label": "Resolución ideal", "value": "1440p"}, {"label": "Reescalado", "value": "DLSS 4"}, {"label": "Interfaz", "value": "PCIe 5.0 x8"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-grafica-comprar-1080p-1440p') and position = 4;

-- que-iphone-comprar-2027
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "6,3\", 120 Hz"}, {"label": "Chip", "value": "A19"}, {"label": "Cámaras traseras", "value": "2 × 48 Mpx"}, {"label": "Almacenamiento", "value": "256 GB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-iphone-comprar-2027') and position = 1;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "6,1\", 60 Hz"}, {"label": "Chip", "value": "A19"}, {"label": "Cámaras traseras", "value": "1 × 48 Mpx"}, {"label": "Almacenamiento", "value": "256 GB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-iphone-comprar-2027') and position = 2;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "6,1\" OLED, 60 Hz"}, {"label": "Chip", "value": "A18"}, {"label": "Cámaras traseras", "value": "1 × 48 Mpx"}, {"label": "Almacenamiento", "value": "128 GB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-iphone-comprar-2027') and position = 3;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "6,5\", 120 Hz"}, {"label": "Chip", "value": "A19 Pro"}, {"label": "Cámaras traseras", "value": "1 × 48 Mpx"}, {"label": "Almacenamiento", "value": "256 GB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-iphone-comprar-2027') and position = 4;

-- que-pala-de-padel-comprar
update guide_items set specs = $pb$[{"label": "Nivel", "value": "Iniciación"}, {"label": "Marca", "value": "Head"}, {"label": "Gama", "value": "Speed (versión Evo)"}, {"label": "Material", "value": "Fibra de vidrio y grafito"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-pala-de-padel-comprar') and position = 1;
update guide_items set specs = $pb$[{"label": "Nivel", "value": "Iniciación e intermedio"}, {"label": "Marca", "value": "Siux"}, {"label": "Gama", "value": "Electra ST3"}, {"label": "Material", "value": "Fibra de carbono"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-pala-de-padel-comprar') and position = 2;
update guide_items set specs = $pb$[{"label": "Nivel", "value": "Intermedio"}, {"label": "Marca", "value": "Adidas"}, {"label": "Gama", "value": "Metalbone Team"}, {"label": "Material", "value": "No indicado"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-pala-de-padel-comprar') and position = 3;
update guide_items set specs = $pb$[{"label": "Nivel", "value": "Intermedio y avanzado"}, {"label": "Marca", "value": "Bullpadel"}, {"label": "Gama", "value": "Vertex 04 Comfort"}, {"label": "Material", "value": "Fibra de carbono"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-pala-de-padel-comprar') and position = 4;
update guide_items set specs = $pb$[{"label": "Nivel", "value": "Avanzado"}, {"label": "Marca", "value": "Nox"}, {"label": "Gama", "value": "AT10 Genius 18K (2023)"}, {"label": "Material", "value": "Carbono 18K"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'que-pala-de-padel-comprar') and position = 5;

-- televisores-65-pulgadas
update guide_items set specs = $pb$[{"label": "Panel", "value": "LED 4K"}, {"label": "Frecuencia", "value": "60 Hz"}, {"label": "HDR", "value": "HDR10"}, {"label": "Sistema", "value": "Fire TV"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'televisores-65-pulgadas') and position = 1;
update guide_items set specs = $pb$[{"label": "Panel", "value": "QLED, HVA"}, {"label": "Frecuencia", "value": "60 Hz"}, {"label": "HDR", "value": "HDR10+, Dolby Vision"}, {"label": "Sistema", "value": "Google TV"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'televisores-65-pulgadas') and position = 2;
update guide_items set specs = $pb$[{"label": "Panel", "value": "Mini LED, Quantum Dot"}, {"label": "Frecuencia", "value": "144 Hz"}, {"label": "HDR", "value": "HDR10+, Dolby Vision"}, {"label": "Sistema", "value": "VIDAA"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'televisores-65-pulgadas') and position = 3;
update guide_items set specs = $pb$[{"label": "Panel", "value": "QD-Mini LED, HVA"}, {"label": "Frecuencia", "value": "144 Hz"}, {"label": "HDR", "value": "HDR10+, Dolby Vision"}, {"label": "Sistema", "value": "Google TV"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'televisores-65-pulgadas') and position = 4;
update guide_items set specs = $pb$[{"label": "Panel", "value": "OLED 4K"}, {"label": "Frecuencia", "value": "120 Hz, VRR"}, {"label": "HDR", "value": "Dolby Vision"}, {"label": "Sistema", "value": "webOS"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'televisores-65-pulgadas') and position = 5;

-- televisores-menos-400
update guide_items set specs = $pb$[{"label": "Tamaño", "value": "50\""}, {"label": "Panel", "value": "LED 4K"}, {"label": "Sistema", "value": "Fire TV"}, {"label": "HDR", "value": "HDR10"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'televisores-menos-400') and position = 1;
update guide_items set specs = $pb$[{"label": "Tamaño", "value": "55\""}, {"label": "Panel", "value": "QLED, HVA"}, {"label": "Sistema", "value": "Google TV"}, {"label": "HDR", "value": "HDR10+, Dolby Vision"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'televisores-menos-400') and position = 2;
update guide_items set specs = $pb$[{"label": "Tamaño", "value": "55\""}, {"label": "Panel", "value": "QLED"}, {"label": "Sistema", "value": "Fire TV"}, {"label": "HDR", "value": "HDR10+"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'televisores-menos-400') and position = 3;
update guide_items set specs = $pb$[{"label": "Tamaño", "value": "50\""}, {"label": "Panel", "value": "QNED Mini LED"}, {"label": "Sistema", "value": "webOS"}, {"label": "HDR", "value": "HDR10"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'televisores-menos-400') and position = 4;

-- altavoces-bluetooth-menos-50
update guide_items set specs = $pb$[{"label": "Potencia", "value": "16 W"}, {"label": "Batería", "value": "Hasta 24 h"}, {"label": "Protección", "value": "IPX7"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'altavoces-bluetooth-menos-50') and position = 1;
update guide_items set specs = $pb$[{"label": "Potencia", "value": "12 W"}, {"label": "Batería", "value": "Más de 20 h"}, {"label": "Protección", "value": "IPX7"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'altavoces-bluetooth-menos-50') and position = 2;
update guide_items set specs = $pb$[{"label": "Potencia", "value": "4,8 W"}, {"label": "Batería", "value": "8 h + 2 h (Playtime Boost)"}, {"label": "Protección", "value": "IP68"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'altavoces-bluetooth-menos-50') and position = 3;
update guide_items set specs = $pb$[{"label": "Potencia", "value": "5 W"}, {"label": "Batería", "value": "Hasta 20 h"}, {"label": "Protección", "value": "IP67"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'altavoces-bluetooth-menos-50') and position = 4;
update guide_items set specs = $pb$[{"label": "Potencia", "value": "5 W"}, {"label": "Batería", "value": "10 h"}, {"label": "Protección", "value": "IP67"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'altavoces-bluetooth-menos-50') and position = 5;

-- baterias-externas-power-bank
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "20.000 mAh"}, {"label": "Potencia máxima", "value": "45 W"}, {"label": "Salidas", "value": "2 cables USB-C, 1 USB-C, 1 USB-A"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'baterias-externas-power-bank') and position = 1;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "10.000 mAh"}, {"label": "Potencia máxima", "value": "22,5 W"}, {"label": "Salidas", "value": "1 USB-C, 2 USB-A"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'baterias-externas-power-bank') and position = 2;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "20.000 mAh"}, {"label": "Potencia máxima", "value": "45 W"}, {"label": "Salidas", "value": "1 cable USB-C, 1 USB-C, 1 USB-A"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'baterias-externas-power-bank') and position = 3;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "10.000 mAh"}, {"label": "Potencia máxima", "value": "20 W por cable, 7,5 W inalámbrica"}, {"label": "Salidas", "value": "1 USB-C y carga inalámbrica magnética"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'baterias-externas-power-bank') and position = 4;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "20.000 mAh"}, {"label": "Potencia máxima", "value": "87 W (65 W en un puerto)"}, {"label": "Salidas", "value": "Cable USB-C y puertos adicionales"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'baterias-externas-power-bank') and position = 5;

-- cajas-de-herramientas-para-casa
update guide_items set specs = $pb$[{"label": "Piezas", "value": "131"}, {"label": "Incluye", "value": "Llaves, destornilladores, martillo, alicates, puntas"}, {"label": "Destacado", "value": "Acero cromado, 3,6 kg"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cajas-de-herramientas-para-casa') and position = 1;
update guide_items set specs = $pb$[{"label": "Piezas", "value": "89"}, {"label": "Incluye", "value": "Martillo 300 g, llave ajustable 200 mm, sierra"}, {"label": "Destacado", "value": "Cromo-vanadio, maletín plegable"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cajas-de-herramientas-para-casa') and position = 2;
update guide_items set specs = $pb$[{"label": "Piezas", "value": "126"}, {"label": "Incluye", "value": "Brocas, puntas, destornilladores, martillo, allen, metro"}, {"label": "Destacado", "value": "Taladro de 8 V con carga USB-C"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cajas-de-herramientas-para-casa') and position = 3;
update guide_items set specs = $pb$[{"label": "Piezas", "value": "142"}, {"label": "Incluye", "value": "4 alicates, 7 destornilladores, 61 puntas, nivel, sierra"}, {"label": "Destacado", "value": "Maletín de aluminio, 2 años de garantía"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cajas-de-herramientas-para-casa') and position = 4;

-- cepillos-de-dientes-electricos
update guide_items set specs = $pb$[{"label": "Tecnología", "value": "Oscilante-rotatoria"}, {"label": "Modos o intensidades", "value": "3 modos"}, {"label": "Sensor de presión", "value": "Sí"}, {"label": "Temporizador", "value": "Aviso cada 30 s"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cepillos-de-dientes-electricos') and position = 1;
update guide_items set specs = $pb$[{"label": "Tecnología", "value": "Oscilante-rotatoria"}, {"label": "Modos o intensidades", "value": "3 modos"}, {"label": "Sensor de presión", "value": "No"}, {"label": "Temporizador", "value": "Sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cepillos-de-dientes-electricos') and position = 2;
update guide_items set specs = $pb$[{"label": "Tecnología", "value": "Oscilante (iO)"}, {"label": "Modos o intensidades", "value": "3 intensidades"}, {"label": "Sensor de presión", "value": "Sí, con luz roja"}, {"label": "Temporizador", "value": "Aviso cada 30 s"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cepillos-de-dientes-electricos') and position = 3;
update guide_items set specs = $pb$[{"label": "Tecnología", "value": "Sónica"}, {"label": "Modos o intensidades", "value": "3 intensidades"}, {"label": "Sensor de presión", "value": "Sí"}, {"label": "Temporizador", "value": "Aviso cada 30 s"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cepillos-de-dientes-electricos') and position = 4;
update guide_items set specs = $pb$[{"label": "Tecnología", "value": "Sónica"}, {"label": "Modos o intensidades", "value": "2 modos y 2 intensidades"}, {"label": "Sensor de presión", "value": "Sí"}, {"label": "Temporizador", "value": "Aviso cada 30 s"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cepillos-de-dientes-electricos') and position = 5;

-- deshumidificadores-para-casa
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Peltier"}, {"label": "Capacidad", "value": "300 ml/día"}, {"label": "Depósito", "value": "0,6 L"}, {"label": "Consumo", "value": "23 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'deshumidificadores-para-casa') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Peltier"}, {"label": "Capacidad", "value": "Hasta 450 ml/día"}, {"label": "Depósito", "value": "990 ml"}, {"label": "Consumo", "value": "23 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'deshumidificadores-para-casa') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Compresor"}, {"label": "Capacidad", "value": "12 L/día"}, {"label": "Depósito", "value": "1,8 L"}, {"label": "Consumo", "value": "220 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'deshumidificadores-para-casa') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Compresor"}, {"label": "Capacidad", "value": "10 L/día"}, {"label": "Depósito", "value": "2,5 L"}, {"label": "Consumo", "value": "205 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'deshumidificadores-para-casa') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Compresor"}, {"label": "Capacidad", "value": "20 L/día"}, {"label": "Depósito", "value": "3 L"}, {"label": "Consumo", "value": "440 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'deshumidificadores-para-casa') and position = 5;

-- fuentes-de-agua-para-gatos
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "1,85 L"}, {"label": "Alimentación", "value": "Cable"}, {"label": "Destacado", "value": "Unos 35 dB, filtro PETKIT 3.0"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'fuentes-de-agua-para-gatos') and position = 1;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "2,5 L"}, {"label": "Alimentación", "value": "Cable"}, {"label": "Destacado", "value": "Acero inoxidable, tapa apta para lavavajillas"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'fuentes-de-agua-para-gatos') and position = 2;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "2 L"}, {"label": "Alimentación", "value": "Cable USB"}, {"label": "Destacado", "value": "Menos de 25 dB, app por bluetooth"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'fuentes-de-agua-para-gatos') and position = 3;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "4 L"}, {"label": "Alimentación", "value": "Batería de 4000 mAh (USB-C)"}, {"label": "Destacado", "value": "Sensor de movimiento, bandeja de acero"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'fuentes-de-agua-para-gatos') and position = 4;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "2 L"}, {"label": "Alimentación", "value": "Cable"}, {"label": "Destacado", "value": "Filtro triple, 40 dB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'fuentes-de-agua-para-gatos') and position = 5;

-- lego-para-adultos
update guide_items set specs = $pb$[{"label": "Número de set", "value": "10281"}, {"label": "Piezas", "value": "878"}, {"label": "Edad", "value": "18+"}, {"label": "Colección", "value": "Botanicals"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'lego-para-adultos') and position = 1;
update guide_items set specs = $pb$[{"label": "Número de set", "value": "72046"}, {"label": "Piezas", "value": "421"}, {"label": "Edad", "value": "18+"}, {"label": "Colección", "value": "Nintendo"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'lego-para-adultos') and position = 2;
update guide_items set specs = $pb$[{"label": "Número de set", "value": "21034"}, {"label": "Piezas", "value": "468"}, {"label": "Edad", "value": "12+"}, {"label": "Colección", "value": "Architecture"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'lego-para-adultos') and position = 3;
update guide_items set specs = $pb$[{"label": "Número de set", "value": "10343"}, {"label": "Piezas", "value": "274"}, {"label": "Edad", "value": "18+"}, {"label": "Colección", "value": "Botanicals"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'lego-para-adultos') and position = 4;
update guide_items set specs = $pb$[{"label": "Número de set", "value": "77243"}, {"label": "Piezas", "value": "251"}, {"label": "Edad", "value": "18+"}, {"label": "Colección", "value": "Speed Champions"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'lego-para-adultos') and position = 5;

-- mandos-inalambricos-pc-y-consola
update guide_items set specs = $pb$[{"label": "Plataformas", "value": "PS5, PC, Mac, iOS"}, {"label": "Conexión", "value": "Bluetooth y USB-C"}, {"label": "Alimentación", "value": "Batería recargable"}, {"label": "Joysticks", "value": "Tradicionales"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mandos-inalambricos-pc-y-consola') and position = 1;
update guide_items set specs = $pb$[{"label": "Plataformas", "value": "Xbox Series, Xbox One, PC, iOS, Android"}, {"label": "Conexión", "value": "Inalámbrica, bluetooth y USB-C"}, {"label": "Alimentación", "value": "Pilas AA"}, {"label": "Joysticks", "value": "Tradicionales"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mandos-inalambricos-pc-y-consola') and position = 2;
update guide_items set specs = $pb$[{"label": "Plataformas", "value": "Nintendo Switch"}, {"label": "Conexión", "value": "Bluetooth"}, {"label": "Alimentación", "value": "Batería recargable"}, {"label": "Joysticks", "value": "Tradicionales"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mandos-inalambricos-pc-y-consola') and position = 3;
update guide_items set specs = $pb$[{"label": "Plataformas", "value": "Windows 10+, Android 9+"}, {"label": "Conexión", "value": "2,4 GHz, cable y bluetooth"}, {"label": "Alimentación", "value": "Batería recargable"}, {"label": "Joysticks", "value": "Efecto Hall"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mandos-inalambricos-pc-y-consola') and position = 4;
update guide_items set specs = $pb$[{"label": "Plataformas", "value": "PC, Switch, Switch 2, Android, iOS"}, {"label": "Conexión", "value": "2,4 GHz, cable y bluetooth"}, {"label": "Alimentación", "value": "Batería de 1000 mAh"}, {"label": "Joysticks", "value": "Efecto Hall"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mandos-inalambricos-pc-y-consola') and position = 5;

-- mantas-electricas-y-calientacamas
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Manta"}, {"label": "Tamaño", "value": "160 x 130 cm"}, {"label": "Niveles de calor", "value": "10"}, {"label": "Apagado automático", "value": "De 1 a 9 h"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mantas-electricas-y-calientacamas') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Manta"}, {"label": "Tamaño", "value": "180 x 130 cm"}, {"label": "Niveles de calor", "value": "6"}, {"label": "Apagado automático", "value": "A las 3 h"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mantas-electricas-y-calientacamas') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Manta"}, {"label": "Tamaño", "value": "160 x 130 cm"}, {"label": "Niveles de calor", "value": "10"}, {"label": "Apagado automático", "value": "Con temporizador"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mantas-electricas-y-calientacamas') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Calientacamas (bajera)"}, {"label": "Tamaño", "value": "150 x 80 cm"}, {"label": "Niveles de calor", "value": "6"}, {"label": "Apagado automático", "value": "Hasta 6 h"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mantas-electricas-y-calientacamas') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Calientacamas doble, 2 zonas"}, {"label": "Tamaño", "value": "170 x 150 cm"}, {"label": "Niveles de calor", "value": "7 por zona"}, {"label": "Apagado automático", "value": "De 1 a 9 h"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'mantas-electricas-y-calientacamas') and position = 5;

-- termos-y-botellas-termicas
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "1,2 L"}, {"label": "Calor / frío", "value": "Hasta 24 h / 24 h"}, {"label": "Medidas", "value": "9,5 x 31,3 cm"}, {"label": "Lavavajillas", "value": "Sí, bandeja superior"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'termos-y-botellas-termicas') and position = 1;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "1,9 L"}, {"label": "Calor / frío", "value": "Hasta 45 h / 2 días"}, {"label": "Medidas", "value": "13,1 x 37,3 cm"}, {"label": "Lavavajillas", "value": "Sí, bandeja superior"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'termos-y-botellas-termicas') and position = 2;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "470 ml"}, {"label": "Calor / frío", "value": "Hasta 5 h / 12 h"}, {"label": "Medidas", "value": "8 x 9 x 20,5 cm"}, {"label": "Lavavajillas", "value": "Solo la tapa"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'termos-y-botellas-termicas') and position = 3;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "710 ml"}, {"label": "Calor / frío", "value": "Solo frío, hasta 24 h"}, {"label": "Medidas", "value": "8,2 x 27,1 cm"}, {"label": "Lavavajillas", "value": "Solo la tapa"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'termos-y-botellas-termicas') and position = 4;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "1 L"}, {"label": "Calor / frío", "value": "Hasta 12 h / 24 h"}, {"label": "Medidas", "value": "9 x 34 cm"}, {"label": "Lavavajillas", "value": "No, lavar a mano"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'termos-y-botellas-termicas') and position = 5;

-- juegos-ps5-navidades-2026
update guide_items set specs = $pb$[{"label": "Género", "value": "Acción en mundo abierto"}, {"label": "Salida", "value": "19 de noviembre de 2026"}, {"label": "Formato", "value": "Código de descarga en caja"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-ps5-navidades-2026') and position = 1;
update guide_items set specs = $pb$[{"label": "Género", "value": "Acción y aventura"}, {"label": "Salida", "value": "Octubre 2025"}, {"label": "Formato", "value": "Disco"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-ps5-navidades-2026') and position = 2;
update guide_items set specs = $pb$[{"label": "Género", "value": "Acción y aventura"}, {"label": "Salida", "value": "15 de septiembre de 2026"}, {"label": "Formato", "value": "Disco"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-ps5-navidades-2026') and position = 3;
update guide_items set specs = $pb$[{"label": "Género", "value": "Deportes (fútbol)"}, {"label": "Salida", "value": "25 de septiembre de 2026"}, {"label": "Formato", "value": "Disco"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-ps5-navidades-2026') and position = 4;
update guide_items set specs = $pb$[{"label": "Género", "value": "Rol por turnos"}, {"label": "Salida", "value": "Abril 2025"}, {"label": "Formato", "value": "Disco"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-ps5-navidades-2026') and position = 5;
update guide_items set specs = $pb$[{"label": "Género", "value": "Plataformas"}, {"label": "Salida", "value": "Septiembre 2024"}, {"label": "Formato", "value": "Disco"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-ps5-navidades-2026') and position = 6;
update guide_items set specs = $pb$[{"label": "Género", "value": "Aventura cooperativa"}, {"label": "Salida", "value": "Marzo 2025"}, {"label": "Formato", "value": "Disco"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-ps5-navidades-2026') and position = 7;
update guide_items set specs = $pb$[{"label": "Género", "value": "Acción y aventura"}, {"label": "Salida", "value": "9 de julio de 2026"}, {"label": "Formato", "value": "Disco"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-ps5-navidades-2026') and position = 8;
update guide_items set specs = $pb$[{"label": "Género", "value": "Disparos en primera persona"}, {"label": "Salida", "value": "Octubre 2025"}, {"label": "Formato", "value": "Disco"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-ps5-navidades-2026') and position = 9;
update guide_items set specs = $pb$[{"label": "Género", "value": "Acción y sigilo"}, {"label": "Salida", "value": "Marzo 2026"}, {"label": "Formato", "value": "Disco"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-ps5-navidades-2026') and position = 10;

-- juegos-switch-2-navidades-2026
update guide_items set specs = $pb$[{"label": "Género", "value": "Carreras"}, {"label": "Salida", "value": "Junio 2025"}, {"label": "Exclusivo de Switch 2", "value": "Sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-switch-2-navidades-2026') and position = 1;
update guide_items set specs = $pb$[{"label": "Género", "value": "Plataformas 3D"}, {"label": "Salida", "value": "Julio 2025"}, {"label": "Exclusivo de Switch 2", "value": "Sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-switch-2-navidades-2026') and position = 2;
update guide_items set specs = $pb$[{"label": "Género", "value": "Aventura"}, {"label": "Salida", "value": "5 de noviembre de 2026"}, {"label": "Exclusivo de Switch 2", "value": "Sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-switch-2-navidades-2026') and position = 3;
update guide_items set specs = $pb$[{"label": "Género", "value": "Rol y aventura"}, {"label": "Salida", "value": "Octubre 2025"}, {"label": "Exclusivo de Switch 2", "value": "Esta edición, sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-switch-2-navidades-2026') and position = 4;
update guide_items set specs = $pb$[{"label": "Género", "value": "Carreras y acción"}, {"label": "Salida", "value": "Noviembre 2025"}, {"label": "Exclusivo de Switch 2", "value": "Sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-switch-2-navidades-2026') and position = 5;
update guide_items set specs = $pb$[{"label": "Género", "value": "Fiesta y minijuegos"}, {"label": "Salida", "value": "Julio 2025"}, {"label": "Exclusivo de Switch 2", "value": "Esta edición, sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-switch-2-navidades-2026') and position = 6;
update guide_items set specs = $pb$[{"label": "Género", "value": "Acción"}, {"label": "Salida", "value": "Noviembre 2025"}, {"label": "Exclusivo de Switch 2", "value": "Sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-switch-2-navidades-2026') and position = 7;
update guide_items set specs = $pb$[{"label": "Género", "value": "Simulación y construcción"}, {"label": "Salida", "value": "Marzo 2026"}, {"label": "Exclusivo de Switch 2", "value": "Sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-switch-2-navidades-2026') and position = 8;
update guide_items set specs = $pb$[{"label": "Género", "value": "Acción de naves"}, {"label": "Salida", "value": "Junio 2026"}, {"label": "Exclusivo de Switch 2", "value": "Sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-switch-2-navidades-2026') and position = 9;
update guide_items set specs = $pb$[{"label": "Género", "value": "Construcción y supervivencia"}, {"label": "Salida", "value": "27 de octubre de 2026"}, {"label": "Exclusivo de Switch 2", "value": "Esta edición, sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-switch-2-navidades-2026') and position = 10;

-- juegos-xbox-navidades-2026
update guide_items set specs = $pb$[{"label": "Género", "value": "Acción en mundo abierto"}, {"label": "Salida", "value": "19 de noviembre de 2026"}, {"label": "Formato", "value": "Código de descarga en caja"}, {"label": "Series S", "value": "Sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-xbox-navidades-2026') and position = 1;
update guide_items set specs = $pb$[{"label": "Género", "value": "Disparos en tercera persona"}, {"label": "Salida", "value": "6 de octubre de 2026"}, {"label": "Formato", "value": "Disco + descarga"}, {"label": "Series S", "value": "No (disco)"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-xbox-navidades-2026') and position = 2;
update guide_items set specs = $pb$[{"label": "Género", "value": "Carreras en mundo abierto"}, {"label": "Salida", "value": "Abril 2026"}, {"label": "Formato", "value": "Código digital"}, {"label": "Series S", "value": "Sí"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-xbox-navidades-2026') and position = 3;
update guide_items set specs = $pb$[{"label": "Género", "value": "Disparos en primera persona"}, {"label": "Salida", "value": "23 de octubre de 2026"}, {"label": "Formato", "value": "Disco + descarga"}, {"label": "Series S", "value": "No (disco)"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-xbox-navidades-2026') and position = 4;
update guide_items set specs = $pb$[{"label": "Género", "value": "Deportes (fútbol)"}, {"label": "Salida", "value": "25 de septiembre de 2026"}, {"label": "Formato", "value": "Disco"}, {"label": "Series S", "value": "No (disco)"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-xbox-navidades-2026') and position = 5;
update guide_items set specs = $pb$[{"label": "Género", "value": "Rol por turnos"}, {"label": "Salida", "value": "Abril 2025"}, {"label": "Formato", "value": "Disco"}, {"label": "Series S", "value": "No (disco)"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-xbox-navidades-2026') and position = 6;
update guide_items set specs = $pb$[{"label": "Género", "value": "Aventura cooperativa"}, {"label": "Salida", "value": "Marzo 2025"}, {"label": "Formato", "value": "Disco"}, {"label": "Series S", "value": "No (disco)"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-xbox-navidades-2026') and position = 7;
update guide_items set specs = $pb$[{"label": "Género", "value": "Acción y aventura"}, {"label": "Salida", "value": "9 de julio de 2026"}, {"label": "Formato", "value": "Disco"}, {"label": "Series S", "value": "No (disco)"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-xbox-navidades-2026') and position = 8;
update guide_items set specs = $pb$[{"label": "Género", "value": "Disparos en primera persona"}, {"label": "Salida", "value": "Octubre 2025"}, {"label": "Formato", "value": "Disco"}, {"label": "Series S", "value": "No (disco)"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-xbox-navidades-2026') and position = 9;
update guide_items set specs = $pb$[{"label": "Género", "value": "Acción y sigilo"}, {"label": "Salida", "value": "Marzo 2026"}, {"label": "Formato", "value": "Disco"}, {"label": "Series S", "value": "No (disco)"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-xbox-navidades-2026') and position = 10;

-- afeitadoras-y-recortadoras-de-barba
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Recortadora de barba"}, {"label": "Autonomía", "value": "Hasta 120 min"}, {"label": "Resistencia al agua", "value": "Sí, 100 % resistente"}, {"label": "Incluye", "value": "2 peines, cabezal de afeitado y soporte de carga"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'afeitadoras-y-recortadoras-de-barba') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Afeitadora rotativa"}, {"label": "Autonomía", "value": "50 min"}, {"label": "Resistencia al agua", "value": "Sí, en seco y en húmedo"}, {"label": "Incluye", "value": "Recortador de clic"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'afeitadoras-y-recortadoras-de-barba') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "OneBlade (afeita y recorta)"}, {"label": "Autonomía", "value": "45 min"}, {"label": "Resistencia al agua", "value": "Sí, se puede usar en la ducha"}, {"label": "Incluye", "value": "Peines de 1, 3 y 5 mm"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'afeitadoras-y-recortadoras-de-barba') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Recortadora de barba"}, {"label": "Autonomía", "value": "60 min"}, {"label": "Resistencia al agua", "value": "IPX7"}, {"label": "Incluye", "value": "Peine de 20 longitudes"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'afeitadoras-y-recortadoras-de-barba') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Kit recortadora 8 en 1"}, {"label": "Autonomía", "value": "50 min"}, {"label": "Resistencia al agua", "value": "Cabezales lavables"}, {"label": "Incluye", "value": "Peines, cepillo de limpieza y funda"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'afeitadoras-y-recortadoras-de-barba') and position = 5;

-- aspiradores-escoba-sin-cable-menos-200
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Escoba sin cable, 18 V"}, {"label": "Succión", "value": "La ficha no la indica"}, {"label": "Autonomía", "value": "Hasta 60 min"}, {"label": "Ruido", "value": "82 dB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'aspiradores-escoba-sin-cable-menos-200') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Escoba sin cable"}, {"label": "Succión", "value": "55 kPa"}, {"label": "Autonomía", "value": "Hasta 80 min"}, {"label": "Ruido", "value": "62 dB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'aspiradores-escoba-sin-cable-menos-200') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Aspira y friega"}, {"label": "Succión", "value": "70 kPa"}, {"label": "Autonomía", "value": "Hasta 70 min"}, {"label": "Ruido", "value": "59 dB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'aspiradores-escoba-sin-cable-menos-200') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Aspira y friega, seco y húmedo"}, {"label": "Succión", "value": "18.000 Pa"}, {"label": "Autonomía", "value": "50 min"}, {"label": "Ruido", "value": "76 dB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'aspiradores-escoba-sin-cable-menos-200') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Escoba sin cable"}, {"label": "Succión", "value": "35 kPa"}, {"label": "Autonomía", "value": "35 min ECO / 18 min MAX"}, {"label": "Ruido", "value": "52 dB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'aspiradores-escoba-sin-cable-menos-200') and position = 5;

-- barbacoas-y-planchas-electricas
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Plancha de dos zonas"}, {"label": "Alimentación", "value": "Eléctrica, 3000 W"}, {"label": "Superficie de cocción", "value": "30 x 50 cm"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'barbacoas-y-planchas-electricas') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Barbacoa de sobremesa"}, {"label": "Alimentación", "value": "Eléctrica, 2200 W"}, {"label": "Superficie de cocción", "value": "1161 cm²"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'barbacoas-y-planchas-electricas') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Barbacoa de tapa"}, {"label": "Alimentación", "value": "Carbón"}, {"label": "Superficie de cocción", "value": "44,5 cm de diámetro"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'barbacoas-y-planchas-electricas') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Plancha XL"}, {"label": "Alimentación", "value": "Eléctrica, 2300 W"}, {"label": "Superficie de cocción", "value": "Para hasta 12 comensales"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'barbacoas-y-planchas-electricas') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Plancha inclinada Super Diet"}, {"label": "Alimentación", "value": "Eléctrica, 2500 W"}, {"label": "Superficie de cocción", "value": "46 x 28 cm"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'barbacoas-y-planchas-electricas') and position = 5;

-- cafeteras-capsulas-y-espresso-menos-150
update guide_items set specs = $pb$[{"label": "Sistema", "value": "Nespresso Original"}, {"label": "Presión", "value": "19 bares"}, {"label": "Depósito", "value": "1 L"}, {"label": "Potencia", "value": "1260 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cafeteras-capsulas-y-espresso-menos-150') and position = 1;
update guide_items set specs = $pb$[{"label": "Sistema", "value": "Nespresso Original"}, {"label": "Presión", "value": "19 bares"}, {"label": "Depósito", "value": "0,7 L"}, {"label": "Potencia", "value": "1260 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cafeteras-capsulas-y-espresso-menos-150') and position = 2;
update guide_items set specs = $pb$[{"label": "Sistema", "value": "Dolce Gusto"}, {"label": "Presión", "value": "15 bares"}, {"label": "Depósito", "value": "0,8 L"}, {"label": "Potencia", "value": "1600 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cafeteras-capsulas-y-espresso-menos-150') and position = 3;
update guide_items set specs = $pb$[{"label": "Sistema", "value": "Espresso manual (molido y E.S.E.)"}, {"label": "Presión", "value": "15 bares"}, {"label": "Depósito", "value": "1 L"}, {"label": "Potencia", "value": "1100 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cafeteras-capsulas-y-espresso-menos-150') and position = 4;
update guide_items set specs = $pb$[{"label": "Sistema", "value": "Tassimo"}, {"label": "Presión", "value": "Baja, no es de bomba"}, {"label": "Depósito", "value": "0,7 L"}, {"label": "Potencia", "value": "1400 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cafeteras-capsulas-y-espresso-menos-150') and position = 5;

-- calefactores-bajo-consumo
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Torre cerámica"}, {"label": "Potencia", "value": "Hasta 2000 W"}, {"label": "Termostato", "value": "Programable"}, {"label": "Extras", "value": "Oscilación de 60° y app Philips Air+"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'calefactores-bajo-consumo') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Cerámico (PTC)"}, {"label": "Potencia", "value": "1500 W"}, {"label": "Termostato", "value": "Sí"}, {"label": "Extras", "value": "Temporizador de 12 h, modo ECO y antivuelco"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'calefactores-bajo-consumo') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Radiador de aceite, 9 elementos"}, {"label": "Potencia", "value": "800 / 1200 / 2000 W"}, {"label": "Termostato", "value": "5–35 °C"}, {"label": "Extras", "value": "Mando giratorio"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'calefactores-bajo-consumo') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Radiador de aceite, 9 elementos"}, {"label": "Potencia", "value": "2000 W, 3 niveles"}, {"label": "Termostato", "value": "Ajustable, con antiheladas"}, {"label": "Extras", "value": "Para hasta 20 m²"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'calefactores-bajo-consumo') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Calefactor de ventilador"}, {"label": "Potencia", "value": "1000 / 2000 W"}, {"label": "Termostato", "value": "Ajustable"}, {"label": "Extras", "value": "Modo ventilador y protección contra sobrecalentamiento"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'calefactores-bajo-consumo') and position = 5;

-- camaras-de-seguridad-y-timbres-inteligentes
update guide_items set specs = $pb$[{"label": "Resolución", "value": "2K (3 MP)"}, {"label": "Uso", "value": "Exterior"}, {"label": "Alimentación", "value": "Batería, hasta 180 días"}, {"label": "Visión nocturna", "value": "En color, hasta 9 m"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'camaras-de-seguridad-y-timbres-inteligentes') and position = 1;
update guide_items set specs = $pb$[{"label": "Resolución", "value": "2K (3 MP)"}, {"label": "Uso", "value": "Interior, giro de 360°"}, {"label": "Alimentación", "value": "Adaptador de corriente"}, {"label": "Visión nocturna", "value": "Hasta 9 m"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'camaras-de-seguridad-y-timbres-inteligentes') and position = 2;
update guide_items set specs = $pb$[{"label": "Resolución", "value": "3K (5 MP)"}, {"label": "Uso", "value": "Exterior, giro de 360°"}, {"label": "Alimentación", "value": "Adaptador de corriente"}, {"label": "Visión nocturna", "value": "En color, hasta 30 m"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'camaras-de-seguridad-y-timbres-inteligentes') and position = 3;
update guide_items set specs = $pb$[{"label": "Resolución", "value": "5 MP"}, {"label": "Uso", "value": "Exterior, cúpula"}, {"label": "Alimentación", "value": "PoE (cable Ethernet)"}, {"label": "Visión nocturna", "value": "Infrarrojos, hasta 30 m"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'camaras-de-seguridad-y-timbres-inteligentes') and position = 4;
update guide_items set specs = $pb$[{"label": "Resolución", "value": "2K"}, {"label": "Uso", "value": "Timbre, IP66"}, {"label": "Alimentación", "value": "Batería, unos 6 meses"}, {"label": "Visión nocturna", "value": "Hasta 10 m"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'camaras-de-seguridad-y-timbres-inteligentes') and position = 5;

-- cortacespedes-y-robots-cortacesped
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Cortacésped eléctrico"}, {"label": "Alimentación", "value": "Cable, 1300 W"}, {"label": "Ancho de corte", "value": "34 cm"}, {"label": "Peso", "value": "13,1 kg"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cortacespedes-y-robots-cortacesped') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Cortacésped a batería"}, {"label": "Alimentación", "value": "2 baterías de 4,0 Ah incluidas"}, {"label": "Ancho de corte", "value": "38 cm"}, {"label": "Peso", "value": "17,3 kg"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cortacespedes-y-robots-cortacesped') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Robot cortacésped"}, {"label": "Alimentación", "value": "Batería integrada"}, {"label": "Ancho de corte", "value": "18 cm"}, {"label": "Peso", "value": "10,9 kg"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cortacespedes-y-robots-cortacesped') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Cortacésped eléctrico"}, {"label": "Alimentación", "value": "Cable, 1200 W"}, {"label": "Ancho de corte", "value": "32 cm"}, {"label": "Peso", "value": "9,2 kg"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cortacespedes-y-robots-cortacesped') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Cortacésped a batería"}, {"label": "Alimentación", "value": "18 V, batería no incluida"}, {"label": "Ancho de corte", "value": "30 cm"}, {"label": "Peso", "value": "8,87 kg"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'cortacespedes-y-robots-cortacesped') and position = 5;

-- depiladoras-ipl-y-cuidado-facial
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Depiladora IPL"}, {"label": "Para", "value": "Cuerpo y cara"}, {"label": "Accesorios", "value": "2"}, {"label": "Extras", "value": "Sensor SenseIQ y app Lumea"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'depiladoras-ipl-y-cuidado-facial') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Depiladora IPL"}, {"label": "Para", "value": "Cuerpo, cara y bikini"}, {"label": "Accesorios", "value": "3"}, {"label": "Extras", "value": "5 intensidades y app Lumea"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'depiladoras-ipl-y-cuidado-facial') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Cepillo facial sónico"}, {"label": "Para", "value": "Piel mixta"}, {"label": "Accesorios", "value": "Cuerpo de silicona, sin cabezales"}, {"label": "Extras", "value": "Limpieza y masaje"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'depiladoras-ipl-y-cuidado-facial') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Cepillo facial rotatorio"}, {"label": "Para", "value": "Todo tipo de piel"}, {"label": "Accesorios", "value": "4 cabezales"}, {"label": "Extras", "value": "3 intensidades, IPX7"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'depiladoras-ipl-y-cuidado-facial') and position = 4;

-- equipo-senderismo-para-empezar
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Bota de caña media (hombre)"}, {"label": "Agua", "value": "Impermeable"}, {"label": "Destacado", "value": "Suela antideslizante y cordones"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'equipo-senderismo-para-empezar') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Zapatilla de senderismo (mujer)"}, {"label": "Agua", "value": "Membrana Gore-Tex"}, {"label": "Destacado", "value": "Modelo X Ultra Pioneer"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'equipo-senderismo-para-empezar') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Mochila de 30 L"}, {"label": "Agua", "value": "Resistente al agua"}, {"label": "Destacado", "value": "580 g, espalda acolchada y cinturón"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'equipo-senderismo-para-empezar') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Mochila de 30 L"}, {"label": "Agua", "value": "Resistente al agua"}, {"label": "Destacado", "value": "4 compartimentos, compatible con bolsa de hidratación"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'equipo-senderismo-para-empezar') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Bastones (pareja)"}, {"label": "Agua", "value": "No aplica"}, {"label": "Destacado", "value": "Aluminio, 100–120 cm, 294 g cada uno"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'equipo-senderismo-para-empezar') and position = 5;

-- freidoras-de-aire-menos-100
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "5,7 L"}, {"label": "Potencia", "value": "1700 W"}, {"label": "Temperatura", "value": "75-205 ºC"}, {"label": "Programas", "value": "11"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'freidoras-de-aire-menos-100') and position = 1;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "6,2 L"}, {"label": "Potencia", "value": "1700 W"}, {"label": "Temperatura", "value": "60-200 ºC"}, {"label": "Programas", "value": "13"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'freidoras-de-aire-menos-100') and position = 2;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "7,1 L (dos cestas)"}, {"label": "Potencia", "value": "2450 W"}, {"label": "Temperatura", "value": "40-200 ºC"}, {"label": "Programas", "value": "10"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'freidoras-de-aire-menos-100') and position = 3;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "8 L"}, {"label": "Potencia", "value": "1800 W"}, {"label": "Temperatura", "value": "30-200 ºC"}, {"label": "Programas", "value": "10"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'freidoras-de-aire-menos-100') and position = 4;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "4 L"}, {"label": "Potencia", "value": "1400 W"}, {"label": "Temperatura", "value": "80-200 ºC"}, {"label": "Programas", "value": "9"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'freidoras-de-aire-menos-100') and position = 5;

-- gimnasio-en-casa-para-empezar
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Mancuernas convertibles en barra"}, {"label": "Peso o resistencia", "value": "20 kg (2 x 10 kg)"}, {"label": "Material", "value": "Discos de PE con cemento y arena"}, {"label": "Destacado", "value": "Mango moleteado de 12 cm"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'gimnasio-en-casa-para-empezar') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Banco ajustable plegable"}, {"label": "Peso o resistencia", "value": "10 kg"}, {"label": "Material", "value": "Acero y piel sintética"}, {"label": "Destacado", "value": "7 posiciones, carga máxima 300 kg"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'gimnasio-en-casa-para-empezar') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Esterilla de 10 mm"}, {"label": "Peso o resistencia", "value": "1,1 kg"}, {"label": "Material", "value": "Caucho de nitrilo (NBR)"}, {"label": "Destacado", "value": "183 x 66 cm, con correa"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'gimnasio-en-casa-para-empezar') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Bandas elásticas (5)"}, {"label": "Peso o resistencia", "value": "Resistencia de 4 a 30 lb"}, {"label": "Material", "value": "Látex natural"}, {"label": "Destacado", "value": "Bolsa de transporte"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'gimnasio-en-casa-para-empezar') and position = 4;

-- juegos-de-mesa-familiares
update guide_items set specs = $pb$[{"label": "Jugadores", "value": "2 a 5"}, {"label": "Edad", "value": "+7 años"}, {"label": "Tipo", "value": "Colocación de losetas"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-de-mesa-familiares') and position = 1;
update guide_items set specs = $pb$[{"label": "Jugadores", "value": "3 a 4"}, {"label": "Edad", "value": "+10 años"}, {"label": "Tipo", "value": "Estrategia"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-de-mesa-familiares') and position = 2;
update guide_items set specs = $pb$[{"label": "Jugadores", "value": "3 a 8"}, {"label": "Edad", "value": "+8 años"}, {"label": "Tipo", "value": "Creativo, con cartas ilustradas"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-de-mesa-familiares') and position = 3;
update guide_items set specs = $pb$[{"label": "Jugadores", "value": "2 o más, individual o por equipos"}, {"label": "Edad", "value": "+8 años"}, {"label": "Tipo", "value": "Preguntas (2400)"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-de-mesa-familiares') and position = 4;
update guide_items set specs = $pb$[{"label": "Jugadores", "value": "2 a 8"}, {"label": "Edad", "value": "+8 años"}, {"label": "Tipo", "value": "Palabras y deducción por equipos"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'juegos-de-mesa-familiares') and position = 5;

-- monitores-27-teletrabajo
update guide_items set specs = $pb$[{"label": "Resolución", "value": "QHD"}, {"label": "Frecuencia", "value": "100 Hz"}, {"label": "Panel", "value": "IPS"}, {"label": "Conexiones", "value": "HDMI 1.4, USB-C (65 W) y hub USB"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'monitores-27-teletrabajo') and position = 1;
update guide_items set specs = $pb$[{"label": "Resolución", "value": "QHD (2560 × 1440)"}, {"label": "Frecuencia", "value": "75 Hz"}, {"label": "Panel", "value": "IPS"}, {"label": "Conexiones", "value": "HDMI 1.4 y DisplayPort 1.4"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'monitores-27-teletrabajo') and position = 2;
update guide_items set specs = $pb$[{"label": "Resolución", "value": "Full HD"}, {"label": "Frecuencia", "value": "120 Hz"}, {"label": "Panel", "value": "IPS"}, {"label": "Conexiones", "value": "HDMI y VGA"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'monitores-27-teletrabajo') and position = 3;
update guide_items set specs = $pb$[{"label": "Resolución", "value": "QHD (1440p)"}, {"label": "Frecuencia", "value": "260 Hz"}, {"label": "Panel", "value": "Fast IPS"}, {"label": "Conexiones", "value": "HDMI 2.0 y DisplayPort"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'monitores-27-teletrabajo') and position = 4;
update guide_items set specs = $pb$[{"label": "Resolución", "value": "Full HD"}, {"label": "Frecuencia", "value": "120 Hz"}, {"label": "Panel", "value": "IPS"}, {"label": "Conexiones", "value": "HDMI 1.4 y VGA"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'monitores-27-teletrabajo') and position = 5;

-- moviles-menos-300
update guide_items set specs = $pb$[{"label": "Red", "value": "La ficha no lo indica"}, {"label": "Pantalla", "value": "6,99\" GOLED FHD+"}, {"label": "Memoria", "value": "6 GB + 256 GB"}, {"label": "Batería", "value": "7700 mAh, carga 45 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'moviles-menos-300') and position = 1;
update guide_items set specs = $pb$[{"label": "Red", "value": "5G"}, {"label": "Pantalla", "value": "6,67\" AMOLED, 120 Hz"}, {"label": "Memoria", "value": "8 GB + 256 GB"}, {"label": "Batería", "value": "5130 mAh, carga 45 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'moviles-menos-300') and position = 2;
update guide_items set specs = $pb$[{"label": "Red", "value": "5G"}, {"label": "Pantalla", "value": "6,72\" FHD+, 120 Hz"}, {"label": "Memoria", "value": "8 GB + 256 GB"}, {"label": "Batería", "value": "5200 mAh, TurboPower"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'moviles-menos-300') and position = 3;
update guide_items set specs = $pb$[{"label": "Red", "value": "5G"}, {"label": "Pantalla", "value": "6,7\""}, {"label": "Memoria", "value": "4 GB + 128 GB"}, {"label": "Batería", "value": "5000 mAh"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'moviles-menos-300') and position = 4;
update guide_items set specs = $pb$[{"label": "Red", "value": "La ficha no lo indica"}, {"label": "Pantalla", "value": "6,88\", 120 Hz"}, {"label": "Memoria", "value": "3 GB + 64 GB"}, {"label": "Batería", "value": "5200 mAh"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'moviles-menos-300') and position = 5;

-- piscinas-desmontables-y-depuradoras
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Piscina redonda con depuradora"}, {"label": "Medidas o caudal", "value": "366 x 76 cm"}, {"label": "Capacidad", "value": "6503 L"}, {"label": "Destacado", "value": "Depuradora de cartucho de 2006 L/h incluida"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'piscinas-desmontables-y-depuradoras') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Piscina rectangular"}, {"label": "Medidas o caudal", "value": "450 x 220 x 84 cm"}, {"label": "Capacidad", "value": "7127 L"}, {"label": "Destacado", "value": "Estructura de acero con epoxi antióxido"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'piscinas-desmontables-y-depuradoras') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Piscina rectangular"}, {"label": "Medidas o caudal", "value": "300 x 200 x 75 cm"}, {"label": "Capacidad", "value": "3834 L"}, {"label": "Destacado", "value": "Estructura de acero con epoxi antióxido"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'piscinas-desmontables-y-depuradoras') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Depuradora de arena"}, {"label": "Medidas o caudal", "value": "3500 L/h"}, {"label": "Capacidad", "value": "Para piscinas de hasta 17.000 L"}, {"label": "Destacado", "value": "Motor de 90 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'piscinas-desmontables-y-depuradoras') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Depuradora de cartucho"}, {"label": "Medidas o caudal", "value": "3785 L/h"}, {"label": "Capacidad", "value": "Para piscinas de hasta 21.100 L"}, {"label": "Destacado", "value": "Cartucho tipo A, 2,95 kg"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'piscinas-desmontables-y-depuradoras') and position = 5;

-- relojes-y-pulseras-de-actividad-menos-100
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "AMOLED 1,82\""}, {"label": "Batería", "value": "Hasta 10 días"}, {"label": "GPS", "value": "Integrado"}, {"label": "Resistencia al agua", "value": "La ficha no lo aclara"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'relojes-y-pulseras-de-actividad-menos-100') and position = 1;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "AMOLED 2,07\""}, {"label": "Batería", "value": "Hasta 24 días"}, {"label": "GPS", "value": "GNSS L1, cinco sistemas"}, {"label": "Resistencia al agua", "value": "50 m"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'relojes-y-pulseras-de-actividad-menos-100') and position = 2;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "AMOLED 1,43\""}, {"label": "Batería", "value": "Hasta 13 días"}, {"label": "GPS", "value": "Doble banda L1 + L5"}, {"label": "Resistencia al agua", "value": "IP68"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'relojes-y-pulseras-de-actividad-menos-100') and position = 3;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "AMOLED 1,72\""}, {"label": "Batería", "value": "Hasta 21 días"}, {"label": "GPS", "value": "Vía smartphone"}, {"label": "Resistencia al agua", "value": "5 ATM"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'relojes-y-pulseras-de-actividad-menos-100') and position = 4;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "OLED 1,47\""}, {"label": "Batería", "value": "Hasta 14 días"}, {"label": "GPS", "value": "Vía smartphone"}, {"label": "Resistencia al agua", "value": "50 m"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'relojes-y-pulseras-de-actividad-menos-100') and position = 5;

-- robots-aspiradores-menos-300
update guide_items set specs = $pb$[{"label": "Succión", "value": "25.000 Pa"}, {"label": "Navegación", "value": "SLAM con evitación de obstáculos"}, {"label": "Autovaciado", "value": "Sí, base que también lava y seca"}, {"label": "Friega", "value": "Sí, mopa lavada a 75 ºC"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'robots-aspiradores-menos-300') and position = 1;
update guide_items set specs = $pb$[{"label": "Succión", "value": "20.000 Pa"}, {"label": "Navegación", "value": "Láser"}, {"label": "Autovaciado", "value": "Sí, bolsa de 4 L"}, {"label": "Friega", "value": "Sí, caudal regulable"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'robots-aspiradores-menos-300') and position = 2;
update guide_items set specs = $pb$[{"label": "Succión", "value": "6000 Pa"}, {"label": "Navegación", "value": "LiDAR"}, {"label": "Autovaciado", "value": "Sí, bolsa de 4 L"}, {"label": "Friega", "value": "Sí, depósito de 150 ml"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'robots-aspiradores-menos-300') and position = 3;
update guide_items set specs = $pb$[{"label": "Succión", "value": "5000 Pa"}, {"label": "Navegación", "value": "Láser LDS"}, {"label": "Autovaciado", "value": "No"}, {"label": "Friega", "value": "Sí, depósito de 260 ml"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'robots-aspiradores-menos-300') and position = 4;
update guide_items set specs = $pb$[{"label": "Succión", "value": "5500 Pa"}, {"label": "Navegación", "value": "Láser dToF"}, {"label": "Autovaciado", "value": "No"}, {"label": "Friega", "value": "Sí, con depósito de agua"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'robots-aspiradores-menos-300') and position = 5;

-- secadores-y-planchas-de-pelo-menos-80
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Secador"}, {"label": "Potencia o temperatura", "value": "2400 W, motor AC"}, {"label": "Ajustes", "value": "7 (2 velocidades)"}, {"label": "Destacado", "value": "Iónico, 2 concentradores y difusor"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'secadores-y-planchas-de-pelo-menos-80') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Secador"}, {"label": "Potencia o temperatura", "value": "2300 W"}, {"label": "Ajustes", "value": "5 (2 velocidades)"}, {"label": "Destacado", "value": "Iónico y aire frío, boquilla y difusor"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'secadores-y-planchas-de-pelo-menos-80') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Plancha"}, {"label": "Potencia o temperatura", "value": "150–230 °C"}, {"label": "Ajustes", "value": "5"}, {"label": "Destacado", "value": "Placas flotantes de titanio, iónica"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'secadores-y-planchas-de-pelo-menos-80') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Plancha"}, {"label": "Potencia o temperatura", "value": "140–235 °C"}, {"label": "Ajustes", "value": "6"}, {"label": "Destacado", "value": "Placas de cerámica con titanio, iónica"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'secadores-y-planchas-de-pelo-menos-80') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Plancha"}, {"label": "Potencia o temperatura", "value": "150–230 °C"}, {"label": "Ajustes", "value": "9"}, {"label": "Destacado", "value": "Placas de cerámica, calienta en 10 s"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'secadores-y-planchas-de-pelo-menos-80') and position = 5;

-- ssd-nvme-y-discos-externos
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "1 TB"}, {"label": "Tipo", "value": "SSD NVMe M.2 2280"}, {"label": "Conexión", "value": "PCIe 4.0 x4"}, {"label": "Velocidad", "value": "Lectura hasta 6000 MB/s"}, {"label": "Garantía", "value": "3 años"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'ssd-nvme-y-discos-externos') and position = 1;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "1 TB"}, {"label": "Tipo", "value": "SSD NVMe M.2 2280"}, {"label": "Conexión", "value": "PCIe 3.0 x4"}, {"label": "Velocidad", "value": "Lectura hasta 2100 MB/s"}, {"label": "Garantía", "value": "5 años o TBW"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'ssd-nvme-y-discos-externos') and position = 2;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "2 TB"}, {"label": "Tipo", "value": "Disco duro externo de 2,5\""}, {"label": "Conexión", "value": "USB 3.2 Gen 1 (5 Gb/s)"}, {"label": "Velocidad", "value": "5400 rpm"}, {"label": "Garantía", "value": "3 años"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'ssd-nvme-y-discos-externos') and position = 3;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "2 TB"}, {"label": "Tipo", "value": "Disco duro externo resistente"}, {"label": "Conexión", "value": "USB-C"}, {"label": "Velocidad", "value": "Lectura hasta 130 MB/s, 5400 rpm"}, {"label": "Garantía", "value": "2 años + recuperación de datos"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'ssd-nvme-y-discos-externos') and position = 4;
update guide_items set specs = $pb$[{"label": "Capacidad", "value": "2 TB"}, {"label": "Tipo", "value": "Disco duro externo de 2,5\""}, {"label": "Conexión", "value": "USB 3.2 (5 Gbps)"}, {"label": "Velocidad", "value": "5400 rpm"}, {"label": "Garantía", "value": "2 años"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'ssd-nvme-y-discos-externos') and position = 5;

-- tablets-menos-200
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "9,7\" 2K, 120 Hz"}, {"label": "Procesador", "value": "Snapdragon 6s Gen 2"}, {"label": "Memoria", "value": "4 GB + 64 GB"}, {"label": "Batería", "value": "7600 mAh, carga 18 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'tablets-menos-200') and position = 1;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "11,45\" 2.2K NXTPAPER 4.0"}, {"label": "Procesador", "value": "MediaTek Helio G100"}, {"label": "Memoria", "value": "8 GB + 256 GB"}, {"label": "Batería", "value": "8000 mAh"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'tablets-menos-200') and position = 2;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "11\" 1920 x 1200, 90 Hz"}, {"label": "Procesador", "value": "Snapdragon 680"}, {"label": "Memoria", "value": "4 GB + 64 GB"}, {"label": "Batería", "value": "8300 mAh"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'tablets-menos-200') and position = 3;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "10,1\" WUXGA, 60 Hz"}, {"label": "Procesador", "value": "MediaTek Helio G85"}, {"label": "Memoria", "value": "4 GB + 64 GB"}, {"label": "Batería", "value": "5100 mAh"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'tablets-menos-200') and position = 4;
update guide_items set specs = $pb$[{"label": "Pantalla", "value": "8,7\" LCD 800 x 1340, 60 Hz"}, {"label": "Procesador", "value": "MediaTek Helio G99"}, {"label": "Memoria", "value": "4 GB + 64 GB"}, {"label": "Batería", "value": "5100 mAh"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'tablets-menos-200') and position = 5;

-- taladros-atornilladores-bateria
update guide_items set specs = $pb$[{"label": "Voltaje", "value": "18 V"}, {"label": "Par máximo", "value": "34 Nm"}, {"label": "Velocidad máxima", "value": "1350 rpm"}, {"label": "Batería incluida", "value": "1 × 2,0 Ah"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'taladros-atornilladores-bateria') and position = 1;
update guide_items set specs = $pb$[{"label": "Voltaje", "value": "18 V"}, {"label": "Par máximo", "value": "40 Nm"}, {"label": "Velocidad máxima", "value": "1400 rpm"}, {"label": "Batería incluida", "value": "2 × 2,0 Ah"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'taladros-atornilladores-bateria') and position = 2;
update guide_items set specs = $pb$[{"label": "Voltaje", "value": "12 V"}, {"label": "Par máximo", "value": "30 Nm"}, {"label": "Velocidad máxima", "value": "1300 rpm"}, {"label": "Batería incluida", "value": "2 × 2,0 Ah"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'taladros-atornilladores-bateria') and position = 3;
update guide_items set specs = $pb$[{"label": "Voltaje", "value": "12 V"}, {"label": "Par máximo", "value": "30 Nm"}, {"label": "Velocidad máxima", "value": "1500 rpm"}, {"label": "Batería incluida", "value": "1 × 2,0 Ah"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'taladros-atornilladores-bateria') and position = 4;
update guide_items set specs = $pb$[{"label": "Voltaje", "value": "3,6 V"}, {"label": "Par máximo", "value": "5,5 Nm"}, {"label": "Velocidad máxima", "value": "235 rpm"}, {"label": "Batería incluida", "value": "Integrada, 2,0 Ah"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'taladros-atornilladores-bateria') and position = 5;

-- ventiladores-silenciosos-verano
update guide_items set specs = $pb$[{"label": "Tipo", "value": "De pie 2 en 1, motor DC"}, {"label": "Velocidades", "value": "100 (app)"}, {"label": "Potencia", "value": "50 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'ventiladores-silenciosos-verano') and position = 1;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "De pie, motor DC"}, {"label": "Velocidades", "value": "8"}, {"label": "Potencia", "value": "36 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'ventiladores-silenciosos-verano') and position = 2;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "De pie, motor DC"}, {"label": "Velocidades", "value": "24"}, {"label": "Potencia", "value": "28 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'ventiladores-silenciosos-verano') and position = 3;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "De pie, 5 palas"}, {"label": "Velocidades", "value": "4"}, {"label": "Potencia", "value": "70 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'ventiladores-silenciosos-verano') and position = 4;
update guide_items set specs = $pb$[{"label": "Tipo", "value": "Torre compacta"}, {"label": "Velocidades", "value": "4 + turbo"}, {"label": "Potencia", "value": "7,5 W"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'ventiladores-silenciosos-verano') and position = 5;

-- zapatillas-running-empezar-a-correr
update guide_items set specs = $pb$[{"label": "Amortiguación", "value": "GEL en la parte trasera"}, {"label": "Parte superior", "value": "Malla jacquard"}, {"label": "Suela", "value": "Caucho"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'zapatillas-running-empezar-a-correr') and position = 1;
update guide_items set specs = $pb$[{"label": "Amortiguación", "value": "Fresh Foam"}, {"label": "Parte superior", "value": "Mesh técnico transpirable"}, {"label": "Suela", "value": "Caucho"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'zapatillas-running-empezar-a-correr') and position = 2;
update guide_items set specs = $pb$[{"label": "Amortiguación", "value": "Cloudfoam"}, {"label": "Parte superior", "value": "Malla con forro textil"}, {"label": "Suela", "value": "Caucho"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'zapatillas-running-empezar-a-correr') and position = 3;
update guide_items set specs = $pb$[{"label": "Amortiguación", "value": "LIGHTMOTION"}, {"label": "Parte superior", "value": "Malla con forro textil"}, {"label": "Suela", "value": "Caucho"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'zapatillas-running-empezar-a-correr') and position = 4;
update guide_items set specs = $pb$[{"label": "Amortiguación", "value": "Entresuela de espuma"}, {"label": "Parte superior", "value": "Malla transpirable"}, {"label": "Suela", "value": "Caucho"}]$pb$::jsonb
 where guide_id = (select id from guides where slug = 'zapatillas-running-empezar-a-correr') and position = 5;
