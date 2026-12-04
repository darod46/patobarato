-- Historial de precio de cada producto en la página de oferta: una fila por publicación (activa o terminada,
-- nunca borradores), con su fecha y su precio. La web oculta el precio de las tiendas que no puede mostrar
-- (Amazon mientras dure la revisión de Associates). Usa el índice publications_product_country_published_idx.

create or replace view web_price_history as
select
    p.product_id,
    p.country,
    p.published_at,
    p.published_price as price
from publications p
where p.status <> 'draft';

revoke all on web_price_history from anon, authenticated;
grant select on web_price_history to anon, authenticated;

notify pgrst, 'reload schema';
