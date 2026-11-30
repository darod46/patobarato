-- Runner guide_aliexpress: busca cada producto de las guías en AliExpress (tienda oficial + marca y modelo
-- exactos en el título) y lo añade como segunda tienda en guide_item_stores. guide_items.aliexpress_checked_at
-- guarda cuándo se buscó por última vez, para no repetir la búsqueda en cada pasada.
alter table guide_items add column if not exists aliexpress_checked_at timestamptz;

alter table sources drop constraint sources_type_check;
alter table sources add constraint sources_type_check check (type in
    ('telegram_channel', 'aliexpress_api', 'awin_promotions', 'guide_prices', 'awin_feeds', 'event_promos', 'manual',
     'chollometro', 'channel_stats', 'ended_posts', 'guide_announce', 'product_enrich', 'price_alerts',
     'guide_aliexpress'));

-- Cada 3 horas, 20 productos por pasada; los que no encajan se vuelven a buscar a los 14 días.
insert into sources (type, identifier, country, active, every_minutes, config)
    values ('guide_aliexpress', 'guides', 'ES', true, 180, '{"batch": 20, "recheck_days": 14}'::jsonb)
on conflict (type, identifier) do nothing;
