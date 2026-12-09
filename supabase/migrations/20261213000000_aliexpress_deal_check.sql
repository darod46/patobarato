-- Runner aliexpress_deal_check: cada 3 horas pregunta a la API de AliExpress el precio de los chollos activos
-- y da por terminados los que han subido (el runner ended_posts edita después sus posts de Telegram). Solo
-- revisa los chollos cuyo precio publicado vino de la API (publications.price_before_coupon): un precio
-- copiado del mensaje de un canal puede llevar cupón o monedas y no es comparable.

alter table sources drop constraint sources_type_check;
alter table sources add constraint sources_type_check check (type in
    ('telegram_channel', 'aliexpress_api', 'awin_promotions', 'guide_prices', 'awin_feeds', 'event_promos', 'manual',
     'chollometro', 'channel_stats', 'ended_posts', 'guide_announce', 'product_enrich', 'price_alerts',
     'guide_aliexpress', 'amazon_api', 'product_facets', 'deal_expiry', 'aliexpress_deal_check'));

-- 200 chollos por pasada, cada uno como mucho una vez cada 12 horas y durante 30 días desde su publicación.
-- tolerance_pct: una subida dentro de ese margen (céntimos por el cambio de divisa) no termina el chollo.
insert into sources (type, identifier, country, active, every_minutes, config)
    values ('aliexpress_deal_check', 'aliexpress', 'ES', true, 180,
            '{"batch": 200, "recheck_hours": 12, "max_age_days": 30, "tolerance_pct": 2}'::jsonb)
on conflict (type, identifier) do nothing;

notify pgrst, 'reload schema';
