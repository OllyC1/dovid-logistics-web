-- Staff invitation acceptance is orchestrated by the authenticated application
-- route after it verifies the current user and the submitted profile details.
-- The route uses the service role; direct Data API execution is unnecessary.

revoke execute on function public.accept_staff_invitation(uuid) from authenticated;
grant execute on function public.accept_staff_invitation(uuid) to service_role;
