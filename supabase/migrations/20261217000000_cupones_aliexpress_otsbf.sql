-- Cupones OTSBF de AliExpress, del correo de afiliados: válidos del 7/12/2026 00:00 al 13/12/2026 23:59:59,
-- hora del Pacífico (de las 09:00 del 7 a las 08:59:59 del 14 en España). Los importes vienen en dólares
-- (15 $ - 3 $, etc.), así que se muestran en dólares y no se rellenan discount_amount ni min_purchase: esos
-- campos son en euros y la web los usa para calcular «te queda en X €» en las guías.

insert into coupons (store, code, title, external_id, source_id, conditions, starts_at, expires_at, active)
select 'aliexpress', v.code, v.title, v.code,
       (select id from sources where type = 'manual' order by id limit 1),
       'Cupón de AliExpress con los importes en dólares estadounidenses, tal como los comunica AliExpress. ' ||
       'Válido hasta el 13 de diciembre de 2026 (hora del Pacífico).',
       '2026-12-07T08:00:00Z', '2026-12-14T07:59:59Z', true
from (values
    ('OTSBF03', '−3$ en pedidos desde 15 $'),
    ('OTSBF04', '−4$ en pedidos desde 24 $'),
    ('OTSBF08', '−8$ en pedidos desde 60 $'),
    ('OTSBF19', '−19$ en pedidos desde 115 $'),
    ('OTSBF34', '−34$ en pedidos desde 209 $'),
    ('OTSBF50', '−50$ en pedidos desde 305 $'),
    ('OTSBF66', '−66$ en pedidos desde 405 $')
) as v (code, title)
where not exists (select 1 from coupons c where c.store = 'aliexpress' and c.code = v.code);
