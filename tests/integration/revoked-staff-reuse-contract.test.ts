import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/20261129003500_close_revoked_staff_access.sql", "utf8");
const teamManagement = readFileSync("src/components/admin/team-management.tsx", "utf8");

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
});
