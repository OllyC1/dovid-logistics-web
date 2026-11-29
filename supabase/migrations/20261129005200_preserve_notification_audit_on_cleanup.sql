-- Preserve immutable provider-attempt history when its customer or order is
-- removed. The notification remains as the audit parent, while its optional
-- application references are detached by PostgreSQL.

begin;

alter table public.notifications
  alter column customer_id drop not null;

alter table public.notifications
  drop constraint notifications_customer_id_fkey,
  drop constraint notifications_order_id_fkey;

alter table public.notifications
  add constraint notifications_customer_id_fkey
    foreign key (customer_id) references public.profiles(id) on delete set null,
  add constraint notifications_order_id_fkey
    foreign key (order_id) references public.delivery_orders(id) on delete set null;

comment on column public.notifications.customer_id is
  'Owning customer while available; null after privacy-safe account cleanup so immutable delivery audit can remain.';
comment on column public.notifications.order_id is
  'Related order while available; null after order cleanup so immutable delivery audit can remain.';

commit;
