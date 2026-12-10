-- Freeze audited per-request approval prices and select waiting deliveries by
-- operational urgency without changing fair rider allocation or safety gates.

begin;

alter table public.delivery_availability_requests
  add column approval_price_mode text,
  add column approved_amount_minor integer,
  add column approved_currency char(3),
  add column approval_pricing_snapshot jsonb;

alter table public.delivery_availability_requests
  add constraint delivery_availability_requests_approval_price_mode_check
    check (approval_price_mode is null or approval_price_mode in ('calculated','custom')),
  add constraint delivery_availability_requests_approved_amount_check
    check (approved_amount_minor is null or approved_amount_minor >= 0),
  add constraint delivery_availability_requests_approved_currency_check
    check (approved_currency is null or approved_currency = 'NGN');

comment on column public.delivery_availability_requests.approval_price_mode is
  'Whether dispatch froze the verified calculated price or entered a request-specific custom price.';
comment on column public.delivery_availability_requests.approval_pricing_snapshot is
  'Immutable-at-decision audit context for the calculated amount, approved amount, floor and authorizing staff member.';

create unique index delivery_orders_availability_request_once_idx
  on public.delivery_orders(availability_request_id)
  where availability_request_id is not null;

create or replace function private.delivery_dispatch_priority(
  service_level text,
  scheduled_at timestamptz,
  created_at timestamptz,
  evaluated_at timestamptz default now()
)
returns integer
language sql
immutable
set search_path=pg_catalog
as $$
  select case
    when service_level='scheduled' and scheduled_at is not null and scheduled_at<=evaluated_at+interval '30 minutes' then 0
    when service_level<>'scheduled' and created_at<=evaluated_at-interval '60 minutes' then 1
    when service_level='express' then 2
    when service_level='standard' then 3
    when service_level='scheduled' then 4
    else 5
  end;
$$;

revoke all on function private.delivery_dispatch_priority(text,timestamptz,timestamptz,timestamptz)
  from public,anon,authenticated;
grant execute on function private.delivery_dispatch_priority(text,timestamptz,timestamptz,timestamptz)
  to service_role;

create or replace function private.auto_assign_next_delivery()
returns uuid
language plpgsql
security definer
set search_path=pg_catalog,public,private
as $$
declare
  candidate record;
  created_assignment_id uuid;
begin
  for candidate in
    select orders.id
    from public.delivery_orders orders
    where orders.delivery_status='awaiting_assignment'
      and (
        not private.payer_requires_verified_payment_before_dispatch(orders.payer)
        or public.order_has_verified_payment_clearance(orders.id)
      )
    order by
      private.delivery_dispatch_priority(orders.service_level,orders.scheduled_at,orders.created_at,now()),
      case when orders.service_level='scheduled' then orders.scheduled_at end asc nulls last,
      orders.created_at,
      orders.id
    for update of orders skip locked
    limit 25
  loop
    begin
      created_assignment_id:=public.auto_assign_delivery_order(candidate.id);
      if created_assignment_id is not null then return created_assignment_id; end if;
    exception when others then
      insert into public.audit_logs(actor_type,action,resource_type,resource_id,metadata)
      values('system','dispatch.priority_queue_assignment_failed','delivery_order',candidate.id,
        jsonb_build_object('sqlstate',sqlstate,'error',left(sqlerrm,500)));
    end;
  end loop;
  return null;
end;
$$;

revoke all on function private.auto_assign_next_delivery() from public,anon,authenticated;
grant execute on function private.auto_assign_next_delivery() to service_role;

create or replace function private.assign_waiting_delivery_when_capacity_opens()
returns trigger
language plpgsql
security definer
set search_path=pg_catalog,public,private
as $$
begin
  if new.operational_status in ('available','assigned')
    and new.safety_status='cleared'
    and new.assigned_rider_id is not null
    and new.capacity_verified_at is not null
    and (
      new.operational_status is distinct from old.operational_status
      or new.safety_status is distinct from old.safety_status
      or new.assigned_rider_id is distinct from old.assigned_rider_id
      or new.capacity_verified_at is distinct from old.capacity_verified_at
      or new.max_active_assignments is distinct from old.max_active_assignments
    )
  then
    perform private.auto_assign_next_delivery();
  end if;
  return new;
end;
$$;

revoke all on function private.assign_waiting_delivery_when_capacity_opens() from public,anon,authenticated;

drop trigger if exists assign_waiting_delivery_when_capacity_opens on public.fleet_vehicles;
create trigger assign_waiting_delivery_when_capacity_opens
after update of operational_status,safety_status,assigned_rider_id,capacity_verified_at,max_active_assignments
on public.fleet_vehicles
for each row execute function private.assign_waiting_delivery_when_capacity_opens();

create or replace function public.release_completed_assignment()
returns trigger
language plpgsql
security definer
set search_path=public,private,pg_catalog
as $$
begin
  if new.delivery_status in ('delivered','delivery_failed','cancelled') and new.delivery_status is distinct from old.delivery_status then
    update public.delivery_assignments
    set released_at=now(),release_reason=new.delivery_status::text
    where order_id=new.id and released_at is null;

    update public.run_assignments
    set status=case when new.delivery_status='delivered' then 'delivered' when new.delivery_status='delivery_failed' then 'failed' else 'released' end,
        released_at=case when new.delivery_status in ('delivered','cancelled') then now() else released_at end
    where order_id=new.id and status in ('assigned','not_collected','collected','onboard','returning');

    update public.fleet_vehicles vehicle
    set operational_status='available',updated_at=now()
    where vehicle.id in (select assignment.vehicle_id from public.delivery_assignments assignment where assignment.order_id=new.id)
      and not exists(select 1 from public.delivery_assignments active where active.vehicle_id=vehicle.id and active.released_at is null);

    perform private.auto_assign_next_delivery();
  end if;
  return new;
end;
$$;

revoke all on function public.release_completed_assignment() from public,anon,authenticated;

create or replace function private.queue_assignment_staff_notifications()
returns trigger
language plpgsql
security definer
set search_path=pg_catalog,public,private
as $$
declare
  selected_order public.delivery_orders%rowtype;
  priority_label text;
  rider_title text;
  rider_body text;
begin
  select * into selected_order from public.delivery_orders where id=new.order_id;
  if not found then return new; end if;

  priority_label:=case private.delivery_dispatch_priority(selected_order.service_level,selected_order.scheduled_at,selected_order.created_at,now())
    when 0 then 'scheduled_due'
    when 1 then 'aged'
    when 2 then 'express'
    when 3 then 'standard'
    when 4 then 'scheduled_upcoming'
    else 'standard'
  end;
  rider_title:=case
    when priority_label='scheduled_due' then 'Scheduled delivery due soon'
    when priority_label='aged' then 'Priority delivery assigned'
    when priority_label='express' then 'Express delivery assigned'
    when selected_order.service_level='scheduled' then 'Scheduled delivery assigned'
    else 'New delivery assigned'
  end;
  rider_body:='Delivery '||selected_order.order_reference||' has been assigned to you.'||
    case when selected_order.scheduled_at is not null then ' Review the scheduled pickup time in the app.' else '' end;

  insert into public.notifications(
    customer_id,order_id,channel,event_type,title,body,deduplication_key,
    status,delivery_status,priority,metadata,next_attempt_at
  ) values
    (new.rider_id,new.order_id,'in_app','rider_assignment',rider_title,rider_body,
      'rider-assignment:'||new.order_id,'queued','queued',95,
      jsonb_strip_nulls(jsonb_build_object('actionPath','/rider/orders/'||new.order_id,'assignmentId',new.id,'orderReference',selected_order.order_reference,'serviceLevel',selected_order.service_level,'scheduledAt',selected_order.scheduled_at,'dispatchPriority',priority_label)),now()),
    (new.rider_id,new.order_id,'push','rider_assignment',rider_title,rider_body,
      'push:rider-assignment:'||new.id,'queued','queued',100,
      jsonb_strip_nulls(jsonb_build_object('actionPath','/rider/orders/'||new.order_id,'assignmentId',new.id,'orderReference',selected_order.order_reference,'serviceLevel',selected_order.service_level,'scheduledAt',selected_order.scheduled_at,'dispatchPriority',priority_label)),now())
  on conflict(deduplication_key) do nothing;

  insert into public.notifications(
    customer_id,order_id,channel,event_type,title,body,deduplication_key,
    status,delivery_status,priority,metadata,next_attempt_at
  )
  select membership.user_id,new.order_id,notification_channel.channel,
    'dispatch_assignment_completed','Delivery assigned automatically',
    'Delivery '||selected_order.order_reference||' was assigned by the dispatch system.',
    notification_channel.prefix||new.id||':'||membership.user_id,
    'queued','queued',90,
    jsonb_strip_nulls(jsonb_build_object('actionPath','/admin/dispatch','assignmentId',new.id,'orderReference',selected_order.order_reference,'riderId',new.rider_id,'serviceLevel',selected_order.service_level,'scheduledAt',selected_order.scheduled_at,'dispatchPriority',priority_label)),now()
  from public.staff_memberships membership
  cross join (values ('in_app'::text,'admin-assignment:'::text),('push'::text,'push:admin-assignment:'::text)) as notification_channel(channel,prefix)
  where membership.status='active' and membership.staff_role in ('admin','super_admin')
  on conflict(deduplication_key) do nothing;

  return new;
end;
$$;

revoke all on function private.queue_assignment_staff_notifications() from public,anon,authenticated;

commit;
