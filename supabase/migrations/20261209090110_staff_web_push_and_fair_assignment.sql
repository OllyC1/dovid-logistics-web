-- Fair, capacity-aware automatic dispatch and durable Android Web Push alerts.
-- Assignment remains authoritative: notification delivery never gates or changes
-- the rider selected by the operational allocator.

begin;

alter table public.notifications
  drop constraint if exists notifications_channel_check;
alter table public.notifications
  add constraint notifications_channel_check
  check (channel in ('in_app','email','sms','whatsapp','push'));

create index if not exists notifications_push_queue_idx
  on public.notifications(priority desc,next_attempt_at,created_at)
  where channel='push' and status in ('queued','failed','sending');

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 20 and 2048 and endpoint like 'https://%'),
  p256dh text not null check (char_length(p256dh) between 20 and 512),
  auth text not null check (char_length(auth) between 8 and 512),
  user_agent text check (char_length(user_agent) <= 500),
  status text not null default 'active' check (status in ('active','revoked','expired')),
  failure_count integer not null default 0 check (failure_count >= 0),
  last_success_at timestamptz,
  last_failure_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_active_user_idx
  on public.push_subscriptions(user_id,updated_at desc)
  where status='active';

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public,anon,authenticated;
grant select,insert,update,delete on public.push_subscriptions to service_role;

comment on table public.push_subscriptions is
  'Server-managed staff device subscriptions. Browser clients use authenticated same-origin API routes and never access this table directly.';

create or replace function public.claim_push_notifications(worker_token uuid, batch_limit integer default 20)
returns setof public.notifications
language plpgsql
security definer
set search_path=public,auth,pg_catalog
as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service role required';
  end if;
  if worker_token is null then raise exception 'worker token required'; end if;

  return query
  with candidates as (
    select id
    from public.notifications
    where channel='push'
      and customer_id is not null
      and attempt_count < 8
      and (
        status='queued'
        or (status='failed' and next_attempt_at is not null and next_attempt_at<=now())
        or (status='sending' and lease_expires_at<now())
      )
    order by priority desc,coalesce(next_attempt_at,created_at),created_at
    for update skip locked
    limit greatest(1,least(batch_limit,50))
  )
  update public.notifications n
  set status='sending',
      claim_token=worker_token,
      claimed_at=now(),
      lease_expires_at=now()+interval '3 minutes',
      attempt_count=attempt_count+1
  from candidates c
  where n.id=c.id
  returning n.*;
end;
$$;

revoke all on function public.claim_push_notifications(uuid,integer) from public,anon,authenticated;
grant execute on function public.claim_push_notifications(uuid,integer) to service_role;

create or replace function private.queue_assignment_staff_notifications()
returns trigger
language plpgsql
security definer
set search_path=public,private,pg_catalog
as $$
declare
  selected_order public.delivery_orders%rowtype;
begin
  select * into selected_order from public.delivery_orders where id=new.order_id;
  if not found then return new; end if;

  insert into public.notifications(
    customer_id,order_id,channel,event_type,title,body,deduplication_key,
    status,delivery_status,priority,metadata,next_attempt_at
  )
  values
    (new.rider_id,new.order_id,'in_app','rider_assignment','New delivery assigned',
      'Delivery '||selected_order.order_reference||' has been assigned to you.',
      'rider-assignment:'||new.order_id,'queued','queued',95,
      jsonb_build_object('actionPath','/rider/orders/'||new.order_id,'assignmentId',new.id,'orderReference',selected_order.order_reference),now()),
    (new.rider_id,new.order_id,'push','rider_assignment','New delivery assigned',
      'Delivery '||selected_order.order_reference||' has been assigned to you.',
      'push:rider-assignment:'||new.id,'queued','queued',100,
      jsonb_build_object('actionPath','/rider/orders/'||new.order_id,'assignmentId',new.id,'orderReference',selected_order.order_reference),now())
  on conflict(deduplication_key) do nothing;

  insert into public.notifications(
    customer_id,order_id,channel,event_type,title,body,deduplication_key,
    status,delivery_status,priority,metadata,next_attempt_at
  )
  select
    membership.user_id,
    new.order_id,
    notification_channel.channel,
    'dispatch_assignment_completed',
    'Delivery assigned automatically',
    'Delivery '||selected_order.order_reference||' was assigned by the dispatch system.',
    notification_channel.prefix||new.id||':'||membership.user_id,
    'queued','queued',90,
    jsonb_build_object('actionPath','/admin/dispatch','assignmentId',new.id,'orderReference',selected_order.order_reference,'riderId',new.rider_id),
    now()
  from public.staff_memberships membership
  cross join (values
    ('in_app'::text,'admin-assignment:'::text),
    ('push'::text,'push:admin-assignment:'::text)
  ) as notification_channel(channel,prefix)
  where membership.status='active'
    and membership.staff_role in ('admin','super_admin')
  on conflict(deduplication_key) do nothing;

  return new;
end;
$$;

drop trigger if exists queue_assignment_staff_notifications on public.delivery_assignments;
create trigger queue_assignment_staff_notifications
after insert on public.delivery_assignments
for each row execute function private.queue_assignment_staff_notifications();

revoke all on function private.queue_assignment_staff_notifications() from public,anon,authenticated;

create or replace function public.auto_assign_delivery_order(target_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path=public,private,pg_catalog
as $$
declare
  actor_id uuid;
  selected_candidate record;
  assignment_id uuid;
  selected_order public.delivery_orders%rowtype;
begin
  select * into selected_order
  from public.delivery_orders
  where id=target_order_id
  for update;

  if not found or selected_order.delivery_status<>'awaiting_assignment' then return null; end if;

  if selected_order.payer='sender'
    and not public.order_has_verified_payment_clearance(selected_order.id)
  then
    return null;
  end if;

  select p.id into actor_id
  from public.profiles p
  join public.staff_memberships m
    on m.user_id=p.id
   and m.status='active'
   and m.staff_role in ('admin','super_admin')
  where p.role='admin'
  order by p.created_at
  limit 1;

  if actor_id is null then return null; end if;

  select
    v.id as vehicle_id,
    v.assigned_rider_id as rider_id,
    assignment_history.last_assigned_at,
    assignment_history.assignment_count,
    greatest(coalesce(load.workload,0),coalesce(rider_load.workload,0)) as active_workload
  into selected_candidate
  from public.fleet_vehicles v
  join public.staff_memberships rider_membership
    on rider_membership.user_id=v.assigned_rider_id
   and rider_membership.staff_role='rider'
   and rider_membership.status='active'
  join public.profiles rider_profile
    on rider_profile.id=v.assigned_rider_id
   and rider_profile.role='rider'
  left join lateral (
    select count(*)::integer as workload
    from public.delivery_assignments active
    where active.vehicle_id=v.id and active.released_at is null
  ) load on true
  left join lateral (
    select count(*)::integer as workload
    from public.delivery_assignments active
    where active.rider_id=v.assigned_rider_id and active.released_at is null
  ) rider_load on true
  left join lateral (
    select max(history.assigned_at) as last_assigned_at,count(*)::bigint as assignment_count
    from public.delivery_assignments history
    where history.rider_id=v.assigned_rider_id
  ) assignment_history on true
  where v.operational_status in ('available','assigned')
    and v.safety_status='cleared'
    and v.capacity_verified_at is not null
    and coalesce(load.workload,0)<least(
      v.max_active_assignments,
      coalesce((
        select max_active_assignments_per_rider
        from public.service_area_operational_settings settings
        where settings.service_area_id=(
          select service_area_id from public.service_zones where id=selected_order.pickup_zone_id
        )
      ),1)
    )
    and coalesce(rider_load.workload,0)<coalesce((
      select max_active_assignments_per_rider
      from public.service_area_operational_settings settings
      where settings.service_area_id=(
        select service_area_id from public.service_zones where id=selected_order.pickup_zone_id
      )
    ),1)
  order by
    greatest(coalesce(load.workload,0),coalesce(rider_load.workload,0)),
    assignment_history.last_assigned_at asc nulls first,
    assignment_history.assignment_count,
    v.created_at,
    v.id
  for update of v skip locked
  limit 1;

  if selected_candidate.vehicle_id is null then
    insert into public.notifications(
      customer_id,order_id,channel,event_type,title,body,deduplication_key,
      status,delivery_status,priority,metadata,next_attempt_at
    )
    select
      membership.user_id,
      selected_order.id,
      notification_channel.channel,
      'dispatch_assignment_needed',
      'Rider assignment needed',
      'Delivery '||selected_order.order_reference||' is waiting for an eligible rider.',
      notification_channel.prefix||selected_order.id||':'||membership.user_id,
      'queued','queued',100,
      jsonb_build_object('actionPath','/admin/dispatch','orderReference',selected_order.order_reference),
      now()
    from public.staff_memberships membership
    cross join (values
      ('in_app'::text,'dispatch-assignment-needed:'::text),
      ('push'::text,'push:dispatch-assignment-needed:'::text)
    ) as notification_channel(channel,prefix)
    where membership.status='active'
      and membership.staff_role in ('admin','super_admin')
    on conflict(deduplication_key) do nothing;

    return null;
  end if;

  assignment_id:=public.assign_delivery_order(
    selected_order.id,
    selected_candidate.vehicle_id,
    selected_candidate.rider_id,
    actor_id,
    jsonb_strip_nulls(jsonb_build_object(
      'source','automatic',
      'vehicleId',selected_candidate.vehicle_id,
      'fairnessPolicy','active_workload_then_least_recently_assigned',
      'activeWorkloadBefore',selected_candidate.active_workload,
      'lastAssignedAtBefore',selected_candidate.last_assigned_at,
      'historicalAssignmentCountBefore',selected_candidate.assignment_count
    )),
    null
  );

  return assignment_id;
end;
$$;

revoke all on function public.auto_assign_delivery_order(uuid) from public,anon,authenticated;
grant execute on function public.auto_assign_delivery_order(uuid) to service_role;

commit;
