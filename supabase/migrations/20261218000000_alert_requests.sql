-- Enlaces que la gente envía a @patobaratobot, para verlos en el admin: qué productos interesan, a qué precio
-- estaban y si acabaron en seguimiento. El bot apunta una fila por cada enlace que responde con precio y ficha.

create table alert_requests (
    id bigint generated always as identity primary key,
    telegram_id bigint not null references alert_users (telegram_id) on delete cascade,
    product_id bigint not null references products (id) on delete cascade,
    -- Precio que leyó el bot al recibir el enlace; null si no pudo leerlo.
    price numeric(10, 2),
    created_at timestamptz not null default now(),
    -- Cuándo aceptó seguirlo; null si dijo que no o no contestó.
    followed_at timestamptz
);
create index alert_requests_created_idx on alert_requests (created_at desc);

-- Solo el bot (service role) lee y escribe la tabla.
alter table alert_requests enable row level security;
revoke all on alert_requests from anon, authenticated;

-- Los seguimientos anteriores a este registro también cuentan como enlaces enviados.
insert into alert_requests (telegram_id, product_id, price, created_at, followed_at)
select telegram_id, product_id, initial_price, created_at, created_at
from price_alerts;

-- Lo que ve el admin. No expone el id de Telegram ni el nombre: «usuario» es una referencia estable y anónima
-- para distinguir si varios enlaces son de la misma persona. is_admin() deja la vista vacía para cualquier otro.
create view admin_alert_requests as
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
    pr.url
from alert_requests r
join products pr on pr.id = r.product_id
where is_admin();

revoke all on admin_alert_requests from anon, authenticated;
grant select on admin_alert_requests to authenticated;

notify pgrst, 'reload schema';
