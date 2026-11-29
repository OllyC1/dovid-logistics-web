do $$
declare
  customer_fk text;
  order_fk text;
  customer_required boolean;
begin
  select pg_get_constraintdef(oid) into customer_fk
  from pg_constraint
  where conrelid = 'public.notifications'::regclass
    and conname = 'notifications_customer_id_fkey';

  select pg_get_constraintdef(oid) into order_fk
  from pg_constraint
  where conrelid = 'public.notifications'::regclass
    and conname = 'notifications_order_id_fkey';

  select attnotnull into customer_required
  from pg_attribute
  where attrelid = 'public.notifications'::regclass
    and attname = 'customer_id'
    and not attisdropped;

  if customer_fk not ilike '%ON DELETE SET NULL%' then
    raise exception 'notifications.customer_id must retain audit rows with ON DELETE SET NULL';
  end if;
  if order_fk not ilike '%ON DELETE SET NULL%' then
    raise exception 'notifications.order_id must retain audit rows with ON DELETE SET NULL';
  end if;
  if customer_required then
    raise exception 'notifications.customer_id must be nullable for retained audit rows';
  end if;
end
$$;
