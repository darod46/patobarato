-- @patobaratobot responde a un enlace con el precio y la ficha del producto en la web, y solo lo pone en
-- seguimiento si el usuario dice que sí. La ficha tiene que existir antes de esa respuesta, así que
-- web_tracked_pages ya no exige una alerta: basta con que el bot tenga el enlace de afiliado del producto
-- (product_prices). Siguen siendo fichas sin indexar y fuera del sitemap, y solo se usan cuando el producto
-- no tiene ningún chollo publicado.

create or replace view web_tracked_pages as
select
    null::bigint             as publication_id,
    coalesce(t.first_tracked, pp.checked_at) as published_at,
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
left join (select product_id, min(created_at) as first_tracked from price_alerts group by product_id) t
    on t.product_id = pr.id
join product_prices pp on pp.product_id = pr.id
left join amazon_api_items a
    on pr.store = 'amazon' and a.asin = pr.asin and a.country = pr.country
   and a.checked_at > now() - interval '24 hours'
where pp.affiliate_url is not null;

revoke all on web_tracked_pages from anon, authenticated;
grant select on web_tracked_pages to anon, authenticated;

notify pgrst, 'reload schema';
