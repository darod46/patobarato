-- La página «Seguimiento» del admin muestra, junto al precio inicial (el que leyó el bot al recibir el enlace),
-- el último precio leído del producto, para ver de un vistazo si ha bajado o subido desde entonces.
-- Mismas columnas que antes y las dos nuevas al final (create or replace view no permite reordenarlas).

create or replace view admin_alert_requests as
select
    r.id,
    r.created_at,
    r.price,
    r.followed_at,
    left(md5(r.telegram_id::text), 6) as usuario,
    pr.store,
    pr.asin,
    pr.slug,
    pr.title,
    pr.short_title,
    pr.url,
    pp.price      as current_price,
    pp.checked_at as current_price_at
from alert_requests r
join products pr on pr.id = r.product_id
left join product_prices pp on pp.product_id = r.product_id
where is_admin();

revoke all on admin_alert_requests from anon, authenticated;
grant select on admin_alert_requests to authenticated;

notify pgrst, 'reload schema';
