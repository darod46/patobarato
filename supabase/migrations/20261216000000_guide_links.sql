-- Runner guide_links: mantiene vivos los enlaces de AliExpress de las guías. Los anuncios de AliExpress
-- desaparecen a menudo (el vendedor los retira o abre otro para el mismo producto) y la guía acababa
-- enlazando a una página que no existe. Cada 4 horas el bot pregunta a la API por cada anuncio enlazado:
-- si deja de existir, busca el mismo producto y cambia el enlace; si no encuentra sustituto fiable, lo
-- retira de la guía en la web (unavailable_at) hasta que vuelva a existir.

alter table guide_item_stores
    add column link_checked_at timestamptz,
    -- Comprobaciones seguidas en las que la API no ha devuelto el anuncio.
    add column link_misses int not null default 0,
    add column unavailable_at timestamptz;

-- La misma vista de antes; solo cambia que una tienda retirada (unavailable_at) no sale en la guía.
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
left join guide_item_stores s on s.guide_item_id = i.id and s.unavailable_at is null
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

revoke all on web_guide_items from anon, authenticated;
grant select on web_guide_items to anon, authenticated;

alter table sources drop constraint sources_type_check;
alter table sources add constraint sources_type_check check (type in
    ('telegram_channel', 'aliexpress_api', 'awin_promotions', 'guide_prices', 'awin_feeds', 'event_promos', 'manual',
     'chollometro', 'channel_stats', 'ended_posts', 'guide_announce', 'product_enrich', 'price_alerts',
     'guide_aliexpress', 'amazon_api', 'product_facets', 'deal_expiry', 'aliexpress_deal_check', 'guide_links'));

-- Cada 4 horas, 30 enlaces por pasada, cada uno como mucho una vez cada 12 horas.
insert into sources (type, identifier, country, active, every_minutes, config)
    values ('guide_links', 'aliexpress', 'ES', true, 240, '{"batch": 30, "recheck_hours": 12}'::jsonb)
on conflict (type, identifier) do nothing;

notify pgrst, 'reload schema';
