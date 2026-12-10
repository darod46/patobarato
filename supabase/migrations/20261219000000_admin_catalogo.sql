-- El admin puede crear un borrador eligiendo un producto del feed de la tienda (Awin). Para eso necesita ver
-- el catálogo que descarga el bot y el estado de cada feed. Las tablas siguen cerradas: estas vistas solo
-- devuelven filas a los administradores (is_admin() las deja vacías para cualquier otro).

create view admin_catalog_products as
select
    p.id,
    p.store,
    p.title,
    p.brand,
    p.price,
    p.sale_price,
    -- Rebaja en %, solo cuando el feed trae precio rebajado.
    case when p.sale_price is not null and p.price > 0
         then round((p.price - p.sale_price) * 100 / p.price)::int end as discount_pct,
    p.image_url,
    p.url,
    p.updated_at
from catalog_products p
where p.in_stock and is_admin();

create view admin_catalog_feeds as
select f.store, f.products, f.last_run_at, f.last_error
from catalog_feeds f
where is_admin();

revoke all on admin_catalog_products, admin_catalog_feeds from anon, authenticated;
grant select on admin_catalog_products, admin_catalog_feeds to authenticated;

notify pgrst, 'reload schema';
