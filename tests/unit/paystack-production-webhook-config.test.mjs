import { describe, expect, it, vi } from "vitest";
import {
  configureProductionPaystackWebhook,
  PAYSTACK_PAYMENT_EVENTS,
  PAYSTACK_PRODUCTION_WEBHOOK_URL,
} from "../../scripts/configure-paystack-production-webhook.mjs";

const environment = {
  CONTEXT: "production",
  CONFIGURE_PAYSTACK_PRODUCTION_WEBHOOK: "true",
  PAYSTACK_SECRET_KEY: "sk_live_redacted",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("Paystack production webhook configuration", () => {
  it("updates the official endpoint and requires a successful signed ping", async () => {
    const fetchImplementation = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ status: true, data: [{ webhook_url_code: "WHK_existing1", webhook_url: PAYSTACK_PRODUCTION_WEBHOOK_URL }], meta: { next: null } }))
      .mockResolvedValueOnce(jsonResponse({ status: true, data: { webhook_url_code: "WHK_existing1" } }))
      .mockResolvedValueOnce(jsonResponse({ status: true, data: { ok: true, http_status: 200 } }));

    await expect(configureProductionPaystackWebhook(environment, fetchImplementation)).resolves.toEqual({
      skipped: false,
      action: "updated",
      pingAccepted: true,
      deliveryVerified: true,
      pingStatus: 200,
    });
    const updateRequest = fetchImplementation.mock.calls[1];
    expect(updateRequest[0]).toBe("https://api.paystack.co/integration/webhooks/endpoints/WHK_existing1");
    expect(JSON.parse(updateRequest[1].body)).toEqual({
      name: "Dovid Logistics production payments",
      url: PAYSTACK_PRODUCTION_WEBHOOK_URL,
      events: ["*"],
      enabled: true,
    });
  });

  it("creates the endpoint when it does not exist", async () => {
    const fetchImplementation = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ status: true, data: [], meta: { next: null } }))
      .mockResolvedValueOnce(jsonResponse({ status: true, data: { webhook_url_code: "WHK_created1" } }, 201))
      .mockResolvedValueOnce(jsonResponse({ status: true, data: { ok: true, http_status: 204 } }));

    await expect(configureProductionPaystackWebhook(environment, fetchImplementation)).resolves.toEqual({
      skipped: false,
      action: "created",
      pingAccepted: true,
      deliveryVerified: true,
      pingStatus: 204,
    });
    expect(fetchImplementation.mock.calls[1][0]).toBe("https://api.paystack.co/integration/webhooks/endpoints");
    expect(JSON.parse(fetchImplementation.mock.calls[1][1].body).events).toEqual(["*"]);
  });

  it("declares every payment event the application handles", () => {
    expect(PAYSTACK_PAYMENT_EVENTS).toEqual(expect.arrayContaining([
      "charge.success",
      "charge.failed",
      "refund.processed",
      "charge.dispute.create",
      "charge.dispute.resolve",
    ]));
  });

  it("accepts Paystack's success response when it omits delivery detail", async () => {
    const fetchImplementation = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ status: true, data: [{ webhook_url_code: "WHK_existing1", webhook_url: PAYSTACK_PRODUCTION_WEBHOOK_URL }], meta: { next: null } }))
      .mockResolvedValueOnce(jsonResponse({ status: true, data: { webhook_url_code: "WHK_existing1" } }))
      .mockResolvedValueOnce(jsonResponse({ status: true, message: "Webhook endpoint pinged successfully" }));

    await expect(configureProductionPaystackWebhook(environment, fetchImplementation)).resolves.toEqual({
      skipped: false,
      action: "updated",
      pingAccepted: true,
      deliveryVerified: false,
      pingStatus: null,
    });
  });

  it("fails closed when Paystack cannot deliver the signed ping", async () => {
    const fetchImplementation = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ status: true, data: [{ webhook_url_code: "WHK_existing1", webhook_url: PAYSTACK_PRODUCTION_WEBHOOK_URL }], meta: { next: null } }))
      .mockResolvedValueOnce(jsonResponse({ status: true, data: { webhook_url_code: "WHK_existing1" } }))
      .mockResolvedValueOnce(jsonResponse({ status: true, data: { ok: false, http_status: 401 } }));

    await expect(configureProductionPaystackWebhook(environment, fetchImplementation)).rejects.toThrow("signed ping");
  });
});
