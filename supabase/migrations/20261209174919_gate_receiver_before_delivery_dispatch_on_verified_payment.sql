begin;

-- Sender-paid and receiver-before-delivery orders are prepaid workflows. They
-- must not consume rider or vehicle capacity until immutable payment evidence
-- has been verified. Receiver-at-delivery remains dispatchable before payment.
create or replace function private.payer_requires_verified_payment_before_dispatch(
  target_payer public.payer_type
)
returns boolean
language sql
immutable
set search_path=pg_catalog
as $$
  select target_payer in ('sender','receiver_before_delivery');
$$;

revoke all on function private.payer_requires_verified_payment_before_dispatch(public.payer_type)
  from public,anon,authenticated;

create or replace function private.enforce_prepaid_dispatch_payment_clearance()
returns trigger
language plpgsql
security definer
set search_path=pg_catalog,public,private
as $$
declare
  old_dispatch_state boolean := false;
  new_dispatch_state boolean;
  assignment_started boolean;
begin
  new_dispatch_state := new.delivery_status in (
    'assigned',
    'rider_en_route_to_pickup',
    'picked_up',
    'in_transit',
    'arrived_at_destination',
    'awaiting_payment',
    'delivered',
    'delivery_failed'
  );

  if tg_op='INSERT' then
    assignment_started := new.rider_id is not null or new_dispatch_state;
  else
    old_dispatch_state := old.delivery_status in (
      'assigned',
      'rider_en_route_to_pickup',
      'picked_up',
      'in_transit',
      'arrived_at_destination',
      'awaiting_payment',
      'delivered',
      'delivery_failed'
    );
    assignment_started := (not old_dispatch_state and new_dispatch_state)
      or (
        new.rider_id is not null
        and new.rider_id is distinct from old.rider_id
      );
  end if;

  if private.payer_requires_verified_payment_before_dispatch(new.payer)
    and assignment_started
    and not public.order_has_verified_payment_clearance(new.id)
  then
    raise exception 'verified payment clearance required before prepaid assignment';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_prepaid_dispatch_payment_clearance()
  from public,anon,authenticated;

drop trigger if exists sender_dispatch_clearance_on_insert on public.delivery_orders;
drop trigger if exists sender_dispatch_clearance_on_update on public.delivery_orders;
drop trigger if exists prepaid_dispatch_clearance_on_insert on public.delivery_orders;
drop trigger if exists prepaid_dispatch_clearance_on_update on public.delivery_orders;

create trigger prepaid_dispatch_clearance_on_insert
before insert on public.delivery_orders
for each row execute function private.enforce_prepaid_dispatch_payment_clearance();

create trigger prepaid_dispatch_clearance_on_update
before update of rider_id,delivery_status on public.delivery_orders
for each row execute function private.enforce_prepaid_dispatch_payment_clearance();

drop function if exists private.enforce_sender_dispatch_payment_clearance();

-- Preserve the current fair-assignment implementation while adding the
-- corrected prepaid-payer guard before any rider candidate is selected.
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

  if private.payer_requires_verified_payment_before_dispatch(selected_order.payer)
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

revoke all on function public.auto_assign_delivery_order(uuid)
  from public,anon,authenticated;
grant execute on function public.auto_assign_delivery_order(uuid) to service_role;

create or replace function private.auto_assign_prepaid_order_after_payment()
returns trigger
language plpgsql
security definer
set search_path=pg_catalog,public,private
as $$
begin
  if old.payment_status is distinct from 'paid'
    and new.payment_status='paid'
    and private.payer_requires_verified_payment_before_dispatch(new.payer)
    and new.delivery_status='awaiting_assignment'
  then
    begin
      perform public.auto_assign_delivery_order(new.id);
    exception when others then
      -- Keep verified payment evidence committed if dispatch has a separate
      -- operational failure, and leave an audit record for staff follow-up.
      begin
        insert into public.audit_logs(
          actor_type,action,resource_type,resource_id,metadata
        ) values (
          'system',
          'dispatch.auto_assignment_failed_after_prepaid_payment',
          'delivery_order',
          new.id,
          jsonb_build_object('sqlstate',sqlstate,'error',left(sqlerrm,500))
        );
      exception when others then
        null;
      end;
    end;
  end if;

  return new;
end;
$$;

revoke all on function private.auto_assign_prepaid_order_after_payment()
  from public,anon,authenticated;

drop trigger if exists sender_auto_assignment_after_payment on public.delivery_orders;
drop trigger if exists prepaid_auto_assignment_after_payment on public.delivery_orders;

create trigger prepaid_auto_assignment_after_payment
after update of payment_status on public.delivery_orders
for each row execute function private.auto_assign_prepaid_order_after_payment();

drop function if exists private.auto_assign_sender_order_after_payment();

commit;
