\set ON_ERROR_STOP on

begin;

insert into auth.users(id,raw_user_meta_data) values
  ('97000000-0000-4000-8000-000000000001','{"full_name":"Fairness Customer"}'),
  ('97000000-0000-4000-8000-000000000002','{"full_name":"Fairness Rider One"}'),
  ('97000000-0000-4000-8000-000000000003','{"full_name":"Fairness Rider Two"}'),
  ('97000000-0000-4000-8000-000000000004','{"full_name":"Fairness Admin"}');

update public.profiles set role='rider'
where id in ('97000000-0000-4000-8000-000000000002','97000000-0000-4000-8000-000000000003');
update public.profiles set role='admin' where id='97000000-0000-4000-8000-000000000004';

insert into public.staff_memberships(user_id,staff_role,status) values
  ('97000000-0000-4000-8000-000000000002','rider','active'),
  ('97000000-0000-4000-8000-000000000003','rider','active'),
  ('97000000-0000-4000-8000-000000000004','admin','active');

insert into public.fleet_vehicles(
  id,code,operational_status,assigned_rider_id,max_active_assignments,safety_status,
  max_payload_weight_grams,cargo_length_mm,cargo_width_mm,cargo_height_mm,
  capacity_verified_at,capacity_verified_by,created_at
) values
  ('97000000-0000-4000-8000-000000000010','FAIR-BIKE-1','available','97000000-0000-4000-8000-000000000002',1,'cleared',
    20000,500,400,400,now(),'97000000-0000-4000-8000-000000000004',now()-interval '2 minutes'),
  ('97000000-0000-4000-8000-000000000011','FAIR-BIKE-2','available','97000000-0000-4000-8000-000000000003',1,'cleared',
    20000,500,400,400,now(),'97000000-0000-4000-8000-000000000004',now()-interval '1 minute');

insert into public.pricing_rules(
  id,service_area_id,name,base_fee_minor,per_kilometer_minor,minimum_fee_minor,active
) values (
  '97000000-0000-4000-8000-000000000020','10000000-0000-4000-8000-000000000001',
  'Fair assignment validation',180000,22000,180000,false
);

insert into public.quotes(
  id,pricing_rule_id,customer_id,request_payload,distance_meters,amount_minor,
  expires_at,status,service_level,payment_method
) values
  ('97000000-0000-4000-8000-000000000021','97000000-0000-4000-8000-000000000020','97000000-0000-4000-8000-000000000001',
    '{"pickupZoneId":"10000000-0000-4000-8000-00000000000c","deliveryZoneId":"10000000-0000-4000-8000-00000000000c","pickupAddress":"Pickup","deliveryAddress":"Delivery","packageSize":"small","packageCategory":"parcel","additionalStops":[],"oversized":false}',
    5000,200000,now()+interval '1 hour','confirmed','standard','online'),
  ('97000000-0000-4000-8000-000000000022','97000000-0000-4000-8000-000000000020','97000000-0000-4000-8000-000000000001',
    '{"pickupZoneId":"10000000-0000-4000-8000-00000000000c","deliveryZoneId":"10000000-0000-4000-8000-00000000000c","pickupAddress":"Pickup","deliveryAddress":"Delivery","packageSize":"small","packageCategory":"parcel","additionalStops":[],"oversized":false}',
    5000,200000,now()+interval '1 hour','confirmed','standard','online'),
  ('97000000-0000-4000-8000-000000000023','97000000-0000-4000-8000-000000000020','97000000-0000-4000-8000-000000000001',
    '{"pickupZoneId":"10000000-0000-4000-8000-00000000000c","deliveryZoneId":"10000000-0000-4000-8000-00000000000c","pickupAddress":"Pickup","deliveryAddress":"Delivery","packageSize":"small","packageCategory":"parcel","additionalStops":[],"oversized":false}',
    5000,200000,now()+interval '1 hour','confirmed','standard','online'),
  ('97000000-0000-4000-8000-000000000024','97000000-0000-4000-8000-000000000020','97000000-0000-4000-8000-000000000001',
    '{"pickupZoneId":"10000000-0000-4000-8000-00000000000c","deliveryZoneId":"10000000-0000-4000-8000-00000000000c","pickupAddress":"Pickup","deliveryAddress":"Delivery","packageSize":"small","packageCategory":"parcel","additionalStops":[],"oversized":false}',
    5000,200000,now()+interval '1 hour','confirmed','standard','online');

insert into public.delivery_orders(
  id,customer_id,quote_id,order_reference,tracking_reference,idempotency_key,
  pickup_address,pickup_latitude,pickup_longitude,delivery_address,delivery_latitude,delivery_longitude,
  sender_name,sender_phone,recipient_name,recipient_phone,payer,payment_method,delivery_status,
  payment_status,distance_meters,quoted_amount_minor
) values
  ('97000000-0000-4000-8000-000000000031','97000000-0000-4000-8000-000000000001','97000000-0000-4000-8000-000000000021','DOV-FAIR-1','TRK-FAIR-1','97000000-0000-4000-8000-000000000041','Pickup',7.3,3.9,'Delivery',7.4,3.8,'Sender','08000000000','Recipient','08000000001','receiver_before_delivery','online','awaiting_assignment','unpaid',5000,200000),
  ('97000000-0000-4000-8000-000000000032','97000000-0000-4000-8000-000000000001','97000000-0000-4000-8000-000000000022','DOV-FAIR-2','TRK-FAIR-2','97000000-0000-4000-8000-000000000042','Pickup',7.3,3.9,'Delivery',7.4,3.8,'Sender','08000000000','Recipient','08000000001','receiver_before_delivery','online','awaiting_assignment','unpaid',5000,200000),
  ('97000000-0000-4000-8000-000000000033','97000000-0000-4000-8000-000000000001','97000000-0000-4000-8000-000000000023','DOV-FAIR-3','TRK-FAIR-3','97000000-0000-4000-8000-000000000043','Pickup',7.3,3.9,'Delivery',7.4,3.8,'Sender','08000000000','Recipient','08000000001','receiver_before_delivery','online','awaiting_assignment','unpaid',5000,200000),
  ('97000000-0000-4000-8000-000000000034','97000000-0000-4000-8000-000000000001','97000000-0000-4000-8000-000000000024','DOV-FAIR-PAYMENT-GATE','TRK-FAIR-PAYMENT-GATE','97000000-0000-4000-8000-000000000044','Pickup',7.3,3.9,'Delivery',7.4,3.8,'Sender','08000000000','Recipient','08000000001','sender','online','awaiting_assignment','unpaid',5000,200000);

select public.auto_assign_delivery_order('97000000-0000-4000-8000-000000000031');

do $$
begin
  if (select rider_id from public.delivery_orders where id='97000000-0000-4000-8000-000000000031') <> '97000000-0000-4000-8000-000000000002' then
    raise exception 'first equal candidate was not assigned deterministically';
  end if;
end;
$$;

update public.delivery_assignments set released_at=now(),release_reason='validation complete',assigned_at=now()-interval '2 minutes'
where order_id='97000000-0000-4000-8000-000000000031';
update public.fleet_vehicles set operational_status='available' where id='97000000-0000-4000-8000-000000000010';

select public.auto_assign_delivery_order('97000000-0000-4000-8000-000000000032');

do $$
begin
  if (select rider_id from public.delivery_orders where id='97000000-0000-4000-8000-000000000032') <> '97000000-0000-4000-8000-000000000003' then
    raise exception 'least-recently-assigned rider did not receive the second delivery';
  end if;
end;
$$;

update public.delivery_assignments set released_at=now(),release_reason='validation complete',assigned_at=now()-interval '1 minute'
where order_id='97000000-0000-4000-8000-000000000032';
update public.fleet_vehicles set operational_status='available' where id='97000000-0000-4000-8000-000000000011';

select public.auto_assign_delivery_order('97000000-0000-4000-8000-000000000033');
select public.auto_assign_delivery_order('97000000-0000-4000-8000-000000000034');

do $$
begin
  if (select rider_id from public.delivery_orders where id='97000000-0000-4000-8000-000000000033') <> '97000000-0000-4000-8000-000000000002' then
    raise exception 'round-robin rotation did not return to the least-recently-assigned rider';
  end if;
  if (select rider_id from public.delivery_orders where id='97000000-0000-4000-8000-000000000034') is not null then
    raise exception 'unpaid sender order bypassed verified payment clearance';
  end if;
  if (select count(*) from public.notifications where event_type='rider_assignment' and channel='push') <> 3 then
    raise exception 'one rider push alert was not queued per successful assignment';
  end if;
  if exists (
    select 1 from public.notifications
    where channel='push' and (body ~* '080[0-9]{8}|Pickup:' or metadata ? 'trackingReference')
  ) then
    raise exception 'push queue contains customer contact, address or private tracking data';
  end if;
end;
$$;

rollback;

select 'fair automatic assignment and push queue validation passed' as result;
