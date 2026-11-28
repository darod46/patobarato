-- A product sent to @patobaratobot is added even when its price cannot be read at that moment: the
-- alert starts without a price (set by the first reading, with no notice) and the product's page
-- already exists, without a price.

alter table price_alerts alter column initial_price drop not null;
alter table price_alerts alter column baseline_price drop not null;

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
    pr.short_title
from products pr
join (select product_id, min(created_at) as first_tracked from price_alerts group by product_id) t
    on t.product_id = pr.id
join product_prices pp on pp.product_id = pr.id
where pp.affiliate_url is not null;

revoke all on web_tracked_pages from anon, authenticated;
grant select on web_tracked_pages to anon, authenticated;

notify pgrst, 'reload schema';
