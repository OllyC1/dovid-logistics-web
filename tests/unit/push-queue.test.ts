import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  sendNotification: vi.fn(),
  notificationUpdate: vi.fn(),
  attemptInsert: vi.fn(),
  subscriptionUpdate: vi.fn()
}));

vi.mock("web-push", () => ({
  sendNotification: mocks.sendNotification,
  WebPushError: class WebPushError extends Error {
    statusCode: number;
    constructor(message: string, statusCode: number) { super(message); this.statusCode = statusCode; }
  }
}));

function threeEqResult() {
  const third = vi.fn().mockResolvedValue({ error: null });
  const second = vi.fn(() => ({ eq: third }));
  return { eq: vi.fn(() => ({ eq: second })) };
}

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc: mocks.rpc,
    from: (table: string) => {
      if (table === "staff_memberships") return {
        select: () => ({ eq: () => ({ maybeSingle: vi.fn().mockResolvedValue({ data: { status: "active" } }) }) })
      };
      if (table === "push_subscriptions") return {
        select: () => ({ eq: () => ({ eq: vi.fn().mockResolvedValue({ data: [{ id: "sub-1", endpoint: "https://push.example/device", p256dh: "p".repeat(32), auth: "a".repeat(16) }], error: null }) }) }),
        update: mocks.subscriptionUpdate
      };
      if (table === "notifications") return { update: mocks.notificationUpdate };
      return { insert: mocks.attemptInsert };
    }
  })
}));

import { processPushQueue } from "@/lib/notifications/push";

describe("push queue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.WEB_PUSH_VAPID_PUBLIC_KEY = "public-key";
    process.env.WEB_PUSH_VAPID_PRIVATE_KEY = "private-key";
    process.env.WEB_PUSH_VAPID_SUBJECT = "mailto:hello@dovidlogistics.com";
    mocks.rpc.mockResolvedValue({
      data: [{
        id: "push-1",
        customer_id: "rider-1",
        event_type: "rider_assignment",
        title: "New delivery assigned",
        body: "Delivery DOV-100 has been assigned to you.",
        metadata: { actionPath: "https://malicious.example/private", orderReference: "DOV-100" },
        attempt_count: 1
      }],
      error: null
    });
    mocks.sendNotification.mockResolvedValue({ statusCode: 201, body: "", headers: {} });
    mocks.notificationUpdate.mockReturnValue(threeEqResult());
    mocks.subscriptionUpdate.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
    mocks.attemptInsert.mockResolvedValue({ error: null });
  });

  it("sends a privacy-safe assignment alert and rejects external click destinations", async () => {
    await expect(processPushQueue(1)).resolves.toEqual({
      claimed: 1,
      sent: 1,
      skipped: 0,
      retried: 0,
      failed: 0,
      expiredSubscriptions: 0
    });

    expect(mocks.sendNotification).toHaveBeenCalledOnce();
    const payload = JSON.parse(mocks.sendNotification.mock.calls[0][1]);
    expect(payload).toMatchObject({
      title: "New delivery assigned",
      body: "Delivery DOV-100 has been assigned to you.",
      url: "/staff/notifications"
    });
    expect(JSON.stringify(payload)).not.toContain("malicious.example");
    expect(mocks.notificationUpdate).toHaveBeenCalledWith(expect.objectContaining({
      status: "sent",
      delivery_status: "accepted",
      provider: "web-push"
    }));
  });
});

