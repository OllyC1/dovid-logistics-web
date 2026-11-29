import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/20261129003500_close_revoked_staff_access.sql", "utf8");
const identityMigration = readFileSync("supabase/migrations/20261129221340_track_existing_staff_identity.sql", "utf8");
const acceptanceRestriction = readFileSync("supabase/migrations/20261129222000_restrict_staff_acceptance_rpc.sql", "utf8");
const teamManagement = readFileSync("src/components/admin/team-management.tsx", "utf8");
const invitationApi = readFileSync("src/app/api/admin/team/invitations/route.ts", "utf8");
const staffSetup = readFileSync("src/app/staff/setup/page.tsx", "utf8");

describe("revoked staff identity reuse", () => {
  it("closes the old invitation and removes delegated permissions on revocation", () => {
    expect(migration).toContain("invitation.status in ('pending', 'sent', 'accepted')");
    expect(migration).toContain("delete from public.staff_permission_grants where user_id = target_user_id");
    expect(migration).toContain("status = 'revoked'");
  });

  it("requires a fresh invitation and verification before restoring staff access", () => {
    expect(migration).toContain("send a fresh staff invitation before restoring revoked access");
    expect(migration).toContain("identity_verified_at = null");
    expect(migration).toContain("staff_role = excluded.staff_role");
    expect(migration).toContain("update public.profiles set role = 'customer'");
  });

  it("explains that the verified identity remains a customer account", () => {
    expect(teamManagement).toContain("The verified identity remains usable as a customer");
  });

  it("reuses an existing identity without forcing an unrelated password replacement", () => {
    expect(identityMigration).toContain("existing_identity boolean not null default false");
    expect(invitationApi).toContain("reusedExistingIdentity: existingIdentity");
    expect(staffSetup).toContain("passwordRequired={!invitation.existing_identity}");
  });

  it("keeps staff acceptance behind the trusted server route", () => {
    expect(acceptanceRestriction).toContain("revoke execute on function public.accept_staff_invitation(uuid) from authenticated");
    expect(acceptanceRestriction).toContain("grant execute on function public.accept_staff_invitation(uuid) to service_role");
  });
});
