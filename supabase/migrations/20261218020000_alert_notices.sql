-- Avisos de bajada de precio enviados por @patobaratobot, para verlos en la página «Seguimiento» del admin.
-- price_alerts solo guarda el último aviso (last_notified_at y el precio avisado en baseline_price) y lo pierde
-- si el usuario deja de seguir el producto. Esta tabla guarda uno por aviso; la rellena un disparador, así que
-- el bot no cambia.

create table alert_notices (
    id bigint generated always as identity primary key,
    telegram_id bigint not null references alert_users (telegram_id) on delete cascade,
    product_id bigint not null references products (id) on delete cascade,
    -- El precio del que se avisó.
    price numeric(10, 2),
    sent_at timestamptz not null
);
create index alert_notices_user_product_idx on alert_notices (telegram_id, product_id, sent_at desc);

alter table alert_notices enable row level security;
revoke all on alert_notices from anon, authenticated;

create function log_alert_notice() returns trigger language plpgsql security definer set search_path = public as $$
begin
    if new.last_notified_at is not null and new.last_notified_at is distinct from old.last_notified_at then
        insert into alert_notices (telegram_id, product_id, price, sent_at)
        values (new.telegram_id, new.product_id, new.baseline_price, new.last_notified_at);
    end if;
    return new;
end $$;
revoke all on function log_alert_notice() from public;

create trigger price_alerts_log_notice
    after update of last_notified_at on price_alerts
    for each row execute function log_alert_notice();

-- Lo que ya se sabe: el último aviso de cada seguimiento.
insert into alert_notices (telegram_id, product_id, price, sent_at)
select telegram_id, product_id, baseline_price, last_notified_at
from price_alerts
where last_notified_at is not null;

-- Mismas columnas que antes y las tres de avisos al final (create or replace view no permite reordenarlas).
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
    pp.checked_at as current_price_at,
    n.notices,
    n.last_notice_at,
    n.last_notice_price
from alert_requests r
join products pr on pr.id = r.product_id
left join product_prices pp on pp.product_id = r.product_id
left join lateral (
    -- Avisos de ese producto a esa persona desde que envió este enlace.
    select count(*)::int as notices,
           max(an.sent_at) as last_notice_at,
           (array_agg(an.price order by an.sent_at desc))[1] as last_notice_price
    from alert_notices an
    where an.telegram_id = r.telegram_id
      and an.product_id = r.product_id
      and an.sent_at >= r.created_at
) n on true
where is_admin();

revoke all on admin_alert_requests from anon, authenticated;
grant select on admin_alert_requests to authenticated;

notify pgrst, 'reload schema';
