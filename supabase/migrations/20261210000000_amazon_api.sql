-- Amazon Afiliados aprobó la cuenta: la web ya puede mostrar precios y fotos de Amazon, pero solo los que da
-- su API (Creators API) y leídos en las últimas 24 horas. El runner amazon_api del bot guarda aquí cada lectura;
-- las vistas web_* añaden esas columnas (api_*) a las filas de Amazon y solo mientras la lectura es reciente.
-- Lo que el bot lee de la página de Amazon (precio publicado, products.image_url) no se muestra en la web.

create table amazon_api_items (
    asin           text        not null,
    country        text        not null default 'ES',
    -- Null: la API no da una oferta que mostrar (sin stock, no es nuevo, precio retenido) o no conoce el ASIN.
    price          numeric(12, 2),
    previous_price numeric(12, 2),
    image_url      text,
    availability   text,
    checked_at     timestamptz not null,
    primary key (asin, country)
);

-- Solo la service key del bot escribe y lee la tabla; la web la ve a través de las vistas.
alter table amazon_api_items enable row level security;
revoke all on amazon_api_items from anon, authenticated;

-- ASIN que el runner refresca: chollos activos, productos con alerta de precio y productos de las guías.
create view amazon_api_asins as
select pr.asin, pr.country
from products pr
where pr.store = 'amazon'
  and (exists (select 1 from publications p where p.product_id = pr.id and p.status = 'active')
       or exists (select 1 from price_alerts pa where pa.product_id = pr.id))
union
select s.external_id, 'ES'
from guide_item_stores s
where s.store = 'amazon';

revoke all on amazon_api_asins from anon, authenticated;

-- Mismas columnas que antes y las cuatro api_* al final (create or replace view no permite reordenarlas).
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
    a.checked_at      as api_checked_at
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
    a.checked_at      as api_checked_at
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
    a.checked_at      as api_checked_at
from products pr
join (select product_id, min(created_at) as first_tracked from price_alerts group by product_id) t
    on t.product_id = pr.id
join product_prices pp on pp.product_id = pr.id
left join amazon_api_items a
    on pr.store = 'amazon' and a.asin = pr.asin and a.country = pr.country
   and a.checked_at > now() - interval '24 hours'
where pp.affiliate_url is not null;

create or replace view web_guide_items as
select g.slug                             as guide_slug,
       i.id                               as item_id,
       i.position,
       i.name,
       i.award,
       i.summary_md,
       i.pros,
       i.cons,
       i.specs,
       coalesce(i.image_url, p.image_url) as image_url,
       s.store,
       s.external_id,
       s.url,
       s.note,
       s.position                         as store_position,
       p.id                               as product_id,
       pp.price,
       pp.previous_price,
       pp.currency,
       pp.checked_at,
       (pp.error is not null)             as price_error,
       prev.min_price                     as previous_min_price,
       cp.code                            as coupon_code,
       cp.title                           as coupon_title,
       cp.expires_at                      as coupon_expires_at,
       cp.discount_amount,
       cp.discount_pct,
       cp.min_purchase,
       pp.affiliate_url,
       i.release_date,
       i.launch_price,
       a.price                            as api_price,
       a.previous_price                   as api_previous_price,
       a.image_url                        as api_image_url,
       a.checked_at                       as api_checked_at
from guides g
join guide_items i on i.guide_id = g.id
left join guide_item_stores s on s.guide_item_id = i.id
left join products p on p.store = s.store and p.country = 'ES' and p.asin = s.external_id
left join product_prices pp on pp.product_id = p.id
left join amazon_api_items a
    on s.store = 'amazon' and a.asin = s.external_id and a.country = 'ES'
   and a.checked_at > now() - interval '24 hours'
left join lateral (
    select min(p2.published_price) as min_price
    from publications p2
    where p2.product_id = p.id
      and p2.country = 'ES'
      and p2.status <> 'draft'
) prev on true
left join lateral (
    select c.code, c.title, c.expires_at, c.discount_amount, c.discount_pct, c.min_purchase
    from coupons c
    where c.active
      and c.store = s.store
      and c.starts_at <= now()
      and (c.expires_at is null or c.expires_at > now())
    order by coalesce(case
                when c.min_purchase is not null and (pp.price is null or pp.price < c.min_purchase)
                    then 0
                when c.discount_amount > 0
                    then c.discount_amount
                when c.discount_pct > 0
                    then pp.price * c.discount_pct / 100
                else 0
              end, 0) desc,
             c.expires_at nulls last,
             c.id
    limit 1
) cp on true
where g.status = 'published'
  and g.published_at is not null and g.published_at <= now()
order by g.slug, i.position, s.position, s.id;

revoke all on web_deals, web_deal_pages, web_tracked_pages, web_guide_items from anon, authenticated;
grant select on web_deals, web_deal_pages, web_tracked_pages, web_guide_items to anon, authenticated;

alter table sources drop constraint sources_type_check;
alter table sources add constraint sources_type_check check (type in
    ('telegram_channel', 'aliexpress_api', 'awin_promotions', 'guide_prices', 'awin_feeds', 'event_promos', 'manual',
     'chollometro', 'channel_stats', 'ended_posts', 'guide_announce', 'product_enrich', 'price_alerts',
     'guide_aliexpress', 'amazon_api'));

-- Cada 4 horas: todas las lecturas quedan muy por debajo de las 24 horas aunque falle alguna pasada.
insert into sources (type, identifier, country, active, every_minutes)
    values ('amazon_api', 'creators', 'ES', true, 240)
on conflict (type, identifier) do nothing;

notify pgrst, 'reload schema';
