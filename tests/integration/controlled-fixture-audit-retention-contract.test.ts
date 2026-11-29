import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("controlled rider fixture audit retention", () => {
  it("detaches and redacts notifications without deleting immutable delivery attempts", async () => {
    const source = await readFile("src/features/testing/controlled-rider-fixtures.ts", "utf8");
    expect(source).toContain('from("notification_delivery_attempts")');
    expect(source).toContain("cleanupRedacted: true");
    expect(source).toContain("customer_id: null");
    expect(source).toContain("order_id: null");
    expect(source).not.toContain('remove(admin, "notification_delivery_attempts"');
  });

  it("keeps notification audit parents when customers or orders are removed", async () => {
    const migration = await readFile("supabase/migrations/20261129005200_preserve_notification_audit_on_cleanup.sql", "utf8");
    expect(migration.match(/on delete set null/gi)).toHaveLength(2);
    expect(migration).toContain("alter column customer_id drop not null");
  });
});
