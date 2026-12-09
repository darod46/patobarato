-- Fin de las ofertas de Amazon. Cuando un producto tiene una promoción con nombre (oferta flash, oferta por
-- tiempo limitado, exclusiva Prime), la Creators API dice a qué hora termina y para quién es. El bot lo guarda
-- con cada lectura; la web y los posts de Telegram lo muestran, y el runner deal_expiry da el chollo por
-- terminado al llegar la hora. Una rebaja normal no trae hora de fin: esas siguen terminando con check-deals.

alter table amazon_api_items
    add column deal_ends_at timestamptz,
    -- ALL, PRIME_EARLY_ACCESS o PRIME_EXCLUSIVE.
    add column deal_access text;

-- Lecturas con hora de fin: lo que mira deal_expiry en cada pasada.
create index amazon_api_items_deal_ends_idx on amazon_api_items (deal_ends_at) where deal_ends_at is not null;

-- Mismas columnas que antes y las dos nuevas al final (create or replace view no permite reordenarlas).
create or replace view web_deals as
select distinct on (p.product_id)
    p.id              as publication_id,
    p.published_at,
    p.published_price as price,
    o.previous_price,
    o.coupon,
    o.hashtags,
    p.affiliate_url,
    pr.title,
    pr.image_url,
    pr.asin,
    p.country,
    pr.store,
    pr.id             as product_id,
    case
        when o.previous_price > p.published_price and p.published_price > 0
        then round((o.previous_price - p.published_price) / o.previous_price * 100)::int
    end               as discount_pct,
    prev.min_price    as previous_min_price,
    (prev.min_price is not null and p.published_price <= prev.min_price) as is_lowest,
    p.price_before_coupon,
    pr.slug,
    pr.description,
    pr.category,
    pr.short_title,
    a.price           as api_price,
    a.previous_price  as api_previous_price,
    a.image_url       as api_image_url,
    a.checked_at      as api_checked_at,
    pr.brand,
    pr.product_type,
    pr.model,
    pr.buy_notes,
    a.deal_ends_at    as api_deal_ends_at,
    a.deal_access     as api_deal_access
from publications p
join offers o   on o.id = p.offer_id
join products pr on pr.id = p.product_id
left join amazon_api_items a
    on pr.store = 'amazon' and a.asin = pr.asin and a.country = p.country
   and a.checked_at > now() - interval '24 hours'
left join lateral (
    select min(p2.published_price) as min_price
    from publications p2
    where p2.product_id = p.product_id
      and p2.country = p.country
      and p2.published_at < p.published_at
      and p2.status <> 'draft'
) prev on true
where p.status = 'active'
order by p.product_id, p.published_at desc, p.id desc;

create or replace view web_deal_pages as
select distinct on (p.product_id)
    p.id              as publication_id,
    p.published_at,
    p.published_price as price,
    o.previous_price,
    o.coupon,
    o.hashtags,
    p.affiliate_url,
    pr.title,
    pr.image_url,
    pr.asin,
    p.country,
    pr.store,
    pr.id             as product_id,
    case
        when o.previous_price > p.published_price and p.published_price > 0
        then round((o.previous_price - p.published_price) / o.previous_price * 100)::int
    end               as discount_pct,
    prev.min_price    as previous_min_price,
    (prev.min_price is not null and p.published_price <= prev.min_price) as is_lowest,
    p.price_before_coupon,
    p.status,
    p.ended_at,
    pr.slug,
    pr.description,
    pr.category,
    pr.short_title,
    a.price           as api_price,
    a.previous_price  as api_previous_price,
    a.image_url       as api_image_url,
    a.checked_at      as api_checked_at,
    pr.brand,
    pr.product_type,
    pr.model,
    pr.buy_notes,
    a.deal_ends_at    as api_deal_ends_at,
    a.deal_access     as api_deal_access
from publications p
join offers o   on o.id = p.offer_id
join products pr on pr.id = p.product_id
left join amazon_api_items a
    on pr.store = 'amazon' and a.asin = pr.asin and a.country = p.country
   and a.checked_at > now() - interval '24 hours'
left join lateral (
    select min(p2.published_price) as min_price
    from publications p2
    where p2.product_id = p.product_id
      and p2.country = p.country
      and p2.published_at < p.published_at
      and p2.status <> 'draft'
) prev on true
where p.status <> 'draft'
order by p.product_id, (p.status = 'active') desc, p.published_at desc, p.id desc;

create or replace view web_tracked_pages as
select
    null::bigint             as publication_id,
    t.first_tracked          as published_at,
    pp.price,
    null::numeric            as previous_price,
    null::text               as coupon,
    array[]::text[]          as hashtags,
    pp.affiliate_url,
    pr.title,
    pr.image_url,
    pr.asin,
    pr.country,
    pr.store,
    pr.id                    as product_id,
    null::int                as discount_pct,
    null::numeric            as previous_min_price,
    false                    as is_lowest,
    false                    as price_before_coupon,
    'active'::text           as status,
    null::timestamptz        as ended_at,
    pr.slug,
    pr.description,
    pr.category,
    pr.short_title,
    a.price           as api_price,
    a.previous_price  as api_previous_price,
    a.image_url       as api_image_url,
    a.checked_at      as api_checked_at,
    pr.brand,
    pr.product_type,
    pr.model,
    pr.buy_notes,
    a.deal_ends_at    as api_deal_ends_at,
    a.deal_access     as api_deal_access
from products pr
join (select product_id, min(created_at) as first_tracked from price_alerts group by product_id) t
    on t.product_id = pr.id
join product_prices pp on pp.product_id = pr.id
left join amazon_api_items a
    on pr.store = 'amazon' and a.asin = pr.asin and a.country = pr.country
   and a.checked_at > now() - interval '24 hours'
where pp.affiliate_url is not null;

revoke all on web_deals, web_deal_pages, web_tracked_pages from anon, authenticated;
grant select on web_deals, web_deal_pages, web_tracked_pages to anon, authenticated;

alter table sources drop constraint sources_type_check;
alter table sources add constraint sources_type_check check (type in
    ('telegram_channel', 'aliexpress_api', 'awin_promotions', 'guide_prices', 'awin_feeds', 'event_promos', 'manual',
     'chollometro', 'channel_stats', 'ended_posts', 'guide_announce', 'product_enrich', 'price_alerts',
     'guide_aliexpress', 'amazon_api', 'product_facets', 'deal_expiry'));

-- Cada 5 minutos: un chollo se da por terminado como mucho 5 minutos después de la hora de fin de su oferta.
insert into sources (type, identifier, country, active, every_minutes)
    values ('deal_expiry', 'amazon', 'ES', true, 5)
on conflict (type, identifier) do nothing;

notify pgrst, 'reload schema';
