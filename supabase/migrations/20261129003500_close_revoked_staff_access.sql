-- A revoked staff identity remains a valid customer identity. Close the old
-- invitation and remove delegated permissions so the same verified Auth user
-- can later receive a fresh invitation for a different staff role.

update public.staff_invitations invitation
set status = 'revoked',
    revoked_at = coalesce(invitation.revoked_at, membership.updated_at, now()),
    updated_at = now()
from public.staff_memberships membership
where membership.user_id = invitation.auth_user_id
  and membership.status = 'revoked'
  and invitation.status in ('pending', 'sent', 'accepted');

delete from public.staff_permission_grants grant_record
using public.staff_memberships membership
where membership.user_id = grant_record.user_id
  and membership.status = 'revoked';

create or replace function public.set_staff_member_status(
  target_user_id uuid,
  actor_id uuid,
  next_status public.staff_status,
  change_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_catalog'
as $function$
declare membership_record public.staff_memberships%rowtype;
begin
  if next_status not in ('active','suspended','revoked') or length(trim(change_reason)) < 8 then
    raise exception 'valid status and reason required';
  end if;
  select * into membership_record
  from public.staff_memberships
  where user_id = target_user_id
  for update;
  if not found then raise exception 'staff membership not found'; end if;
  if membership_record.staff_role in ('super_admin','admin') then
    if not private.has_staff_permission_for(actor_id,'admins.manage_permissions') then
      raise exception 'Super Admin authorization required';
    end if;
  elsif not private.has_staff_permission_for(actor_id,'staff.suspend') then
    raise exception 'staff suspension authorization required';
  end if;
  if membership_record.staff_role = 'super_admin' and next_status <> 'active' and not exists(
    select 1 from public.staff_memberships
    where staff_role = 'super_admin' and status = 'active' and user_id <> target_user_id
  ) then
    raise exception 'the last active Super Admin cannot be suspended or revoked';
  end if;
  if membership_record.status = 'revoked' and next_status = 'active' then
    raise exception 'send a fresh staff invitation before restoring revoked access';
  end if;
  if next_status = 'active' and membership_record.identity_verified_at is null then
    raise exception 'identity verification required before activation';
  end if;

  update public.staff_memberships
  set status = next_status,
      suspended_at = case when next_status = 'suspended' then now() else null end,
      suspended_by = case when next_status = 'suspended' then actor_id else null end,
      suspension_reason = case when next_status = 'suspended' then change_reason else null end,
      updated_at = now()
  where user_id = target_user_id;

  update public.profiles
  set role = case
      when next_status = 'active' and membership_record.staff_role = 'rider' then 'rider'::public.app_role
      when next_status = 'active' then 'admin'::public.app_role
      else 'customer'::public.app_role
    end,
    updated_at = now()
  where id = target_user_id;

  if next_status = 'revoked' then
    delete from public.staff_permission_grants where user_id = target_user_id;
    update public.staff_invitations
    set status = 'revoked', revoked_at = coalesce(revoked_at, now()), updated_at = now()
    where id = membership_record.invitation_id
      and is_bootstrap = false
      and status in ('pending', 'sent', 'accepted');
  end if;

  insert into public.staff_audit_events(actor_id,action,target_user_id,invitation_id,metadata)
  values(actor_id,'staff.status.changed',target_user_id,membership_record.invitation_id,
    jsonb_build_object('previousStatus',membership_record.status,'nextStatus',next_status,'reason',change_reason));
  return jsonb_build_object('status',next_status,'role',membership_record.staff_role);
end;
$function$;

create or replace function public.accept_staff_invitation(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth', 'pg_catalog'
as $function$
declare invitation_record public.staff_invitations%rowtype;
declare normalized_auth_email text;
begin
  select lower(email) into normalized_auth_email
  from auth.users
  where id = target_user_id
    and email_confirmed_at is not null
    and deleted_at is null
    and (banned_until is null or banned_until <= now())
    and encrypted_password is not null
    and encrypted_password <> '';
  if normalized_auth_email is null then raise exception 'verified active identity required'; end if;

  select * into invitation_record
  from public.staff_invitations
  where email = normalized_auth_email
    and auth_user_id = target_user_id
    and is_bootstrap = false
    and status in ('sent','accepted')
  order by created_at desc
  limit 1
  for update;
  if not found or invitation_record.expires_at <= now() then
    raise exception 'active staff invitation not found';
  end if;

  insert into public.staff_memberships(user_id,staff_role,status,invitation_id)
  values(target_user_id,invitation_record.intended_role,'pending',invitation_record.id)
  on conflict (user_id) do update set
    staff_role = excluded.staff_role,
    status = 'pending',
    invitation_id = excluded.invitation_id,
    identity_verified_at = null,
    identity_verified_by = null,
    identity_verification_method = null,
    identity_verification_reference = null,
    suspended_at = null,
    suspended_by = null,
    suspension_reason = null,
    updated_at = now();

  delete from public.staff_permission_grants where user_id = target_user_id;
  update public.profiles set role = 'customer', updated_at = now() where id = target_user_id;
  update public.staff_invitations
  set status = 'accepted', accepted_at = coalesce(accepted_at,now()), updated_at = now()
  where id = invitation_record.id;
  insert into public.staff_audit_events(actor_id,action,target_user_id,invitation_id,metadata)
  values(target_user_id,'staff.invitation.accepted',target_user_id,invitation_record.id,
    jsonb_build_object('intendedRole',invitation_record.intended_role));
  return jsonb_build_object('status','pending_verification','role',invitation_record.intended_role);
end;
$function$;

revoke all on function public.set_staff_member_status(uuid,uuid,public.staff_status,text) from public, anon, authenticated;
grant execute on function public.set_staff_member_status(uuid,uuid,public.staff_status,text) to service_role;
revoke all on function public.accept_staff_invitation(uuid) from public, anon;
grant execute on function public.accept_staff_invitation(uuid) to authenticated, service_role;
