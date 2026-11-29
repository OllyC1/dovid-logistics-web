do $$
declare status_definition text;
declare acceptance_definition text;
begin
  if not exists(
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'staff_invitations'
      and column_name = 'existing_identity'
      and data_type = 'boolean'
      and is_nullable = 'NO'
  ) then
    raise exception 'staff invitation identity-reuse context is missing';
  end if;
  if has_function_privilege('authenticated', 'public.accept_staff_invitation(uuid)', 'EXECUTE') then
    raise exception 'signed-in users can still execute staff acceptance directly';
  end if;
  if not has_function_privilege('service_role', 'public.accept_staff_invitation(uuid)', 'EXECUTE') then
    raise exception 'trusted staff acceptance execution is missing';
  end if;

  if exists(
    select 1
    from public.staff_memberships membership
    join public.staff_invitations invitation on invitation.auth_user_id = membership.user_id
    where membership.status = 'revoked'
      and invitation.status in ('pending', 'sent', 'accepted')
  ) then
    raise exception 'revoked staff still have an open invitation';
  end if;
  if exists(
    select 1
    from public.staff_memberships membership
    join public.staff_permission_grants grant_record on grant_record.user_id = membership.user_id
    where membership.status = 'revoked'
  ) then
    raise exception 'revoked staff still hold delegated permissions';
  end if;

  select pg_get_functiondef('public.set_staff_member_status(uuid,uuid,public.staff_status,text)'::regprocedure)
  into status_definition;
  if status_definition not like '%send a fresh staff invitation before restoring revoked access%'
    or status_definition not like '%delete from public.staff_permission_grants%'
    or status_definition not like '%status = ''revoked''%' then
    raise exception 'staff revocation lifecycle is incomplete';
  end if;

  select pg_get_functiondef('public.accept_staff_invitation(uuid)'::regprocedure)
  into acceptance_definition;
  if acceptance_definition not like '%identity_verified_at = null%'
    or acceptance_definition not like '%staff_role = excluded.staff_role%'
    or acceptance_definition not like '%delete from public.staff_permission_grants%' then
    raise exception 'revoked identity re-invitation lifecycle is incomplete';
  end if;
end;
$$;
