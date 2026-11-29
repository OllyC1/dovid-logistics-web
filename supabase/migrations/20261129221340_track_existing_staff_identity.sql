-- Staff revocation removes authorization, not the Supabase Auth identity.
-- Record whether a new invitation is reusing an existing identity so the
-- onboarding UI never asks that person to replace a password they already own.

alter table public.staff_invitations
  add column if not exists existing_identity boolean not null default false;

comment on column public.staff_invitations.existing_identity is
  'True when staff onboarding reuses a pre-existing verified or customer Auth identity. This is workflow context only and never grants authorization.';
