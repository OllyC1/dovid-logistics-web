-- The founder confirmed that the reviewed Ibadan operating coverage is not
-- divided into an automatic core and a blanket-manual outskirts area.
-- Geometry is deliberately unchanged: distance, service hours, package,
-- pricing, capacity and payment controls continue to decide feasibility.

do $$
declare
  founder_id uuid := (
    select profile.id
    from auth.users identity
    join public.profiles profile on profile.id=identity.id
    where lower(identity.email)='hello@dovidlogistics.com'
      and identity.email_confirmed_at is not null
    order by identity.created_at
    limit 1
  );
  change_note text := 'Founder confirmed standard booking eligibility across all reviewed Ibadan zones; operational safety gates remain in force.';
begin
  perform set_config('app.actor_id',coalesce(founder_id::text,''),true);
  perform set_config('app.change_reason',change_note,true);

  update public.service_zones
  set booking_eligibility='standard',
      dispatch_approval_required=false,
      review_notes=concat_ws(E'\n',nullif(review_notes,''),change_note),
      updated_at=now()
  where service_area_id='10000000-0000-4000-8000-000000000001'::uuid
    and code in ('A','B','C','D','E','F','IBD')
    and (booking_eligibility is distinct from 'standard'
      or dispatch_approval_required is distinct from false);

  -- The audited material update above intentionally returns affected zones to
  -- draft. This second, non-material update records the founder-authorized
  -- re-approval while preserving the already reviewed geometry.
  update public.service_zones
  set active=true,
      operational_status='active',
      approved_by=coalesce(founder_id,approved_by),
      approved_at=now(),
      approval_boundary_hash=case
        when boundary_geojson is null then null
        else encode(extensions.digest(boundary_geojson::text,'sha256'),'hex')
      end,
      updated_at=now()
  where service_area_id='10000000-0000-4000-8000-000000000001'::uuid
    and code in ('A','B','C','D','E','F','IBD')
    and boundary_geojson is not null;

  insert into public.audit_logs(
    actor_id,actor_type,action,resource_type,resource_id,metadata
  )
  select
    founder_id,
    'admin',
    'service_zone.ibadan_standard_eligibility_confirmed',
    'service_zone',
    zone.id,
    jsonb_build_object(
      'code',zone.code,
      'bookingEligibility',zone.booking_eligibility,
      'dispatchApprovalRequired',zone.dispatch_approval_required,
      'geometryChanged',false,
      'safetyGatesPreserved',jsonb_build_array(
        'road_distance','service_hours','fleet_capacity','package_suitability',
        'profitability','payment_clearance'
      )
    )
  from public.service_zones zone
  where zone.service_area_id='10000000-0000-4000-8000-000000000001'::uuid
    and zone.code in ('A','B','C','D','E','F','IBD')
    and not exists(
      select 1
      from public.audit_logs log
      where log.resource_id=zone.id
        and log.action='service_zone.ibadan_standard_eligibility_confirmed'
    );
end $$;

