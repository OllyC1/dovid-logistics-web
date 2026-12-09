import { createHash, randomUUID } from "node:crypto";
import { sendNotification, WebPushError, type PushSubscription } from "web-push";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type QueuedPushNotification = {
  id: string;
  customer_id: string;
  event_type: string;
  title: string;
  body: string;
  metadata: Record<string, unknown> | null;
  attempt_count: number;
};

type StoredPushSubscription = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

function requiredPushEnvironment() {
  const publicKey = process.env.WEB_PUSH_VAPID_PUBLIC_KEY;
  const privateKey = process.env.WEB_PUSH_VAPID_PRIVATE_KEY;
  const subject = process.env.WEB_PUSH_VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) throw new Error("Web Push VAPID configuration is incomplete");
  return { publicKey, privateKey, subject };
}

function retryAt(attempt: number) {
  const seconds = Math.min(60 * 60, 30 * 2 ** Math.min(attempt, 6));
  return new Date(Date.now() + seconds * 1000).toISOString();
}

function safeActionPath(metadata: Record<string, unknown> | null) {
  const path = metadata?.actionPath;
  return typeof path === "string" && (/^\/rider(?:\/|$)/.test(path) || /^\/admin(?:\/|$)/.test(path))
    ? path
    : "/staff/notifications";
}

function pushPayload(notification: QueuedPushNotification) {
  return JSON.stringify({
    title: notification.title.slice(0, 100),
    body: notification.body.slice(0, 240),
    eventType: notification.event_type,
    url: safeActionPath(notification.metadata),
    tag: `dovid-${notification.event_type}`.slice(0, 64)
  });
}

async function finalizeAttempt(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  notification: QueuedPushNotification,
  workerToken: string,
  changes: Record<string, unknown>,
  attempt: Record<string, unknown>
) {
  const { error: updateError } = await admin.from("notifications").update({
    ...changes,
    claim_token: null,
    claimed_at: null,
    lease_expires_at: null
  }).eq("id", notification.id).eq("claim_token", workerToken).eq("status", "sending");
  if (updateError) throw updateError;
  const { error: attemptError } = await admin.from("notification_delivery_attempts").insert({
    notification_id: notification.id,
    attempt_number: notification.attempt_count,
    provider: "web-push",
    ...attempt
  });
  if (attemptError) throw attemptError;
}

export async function processPushQueue(batchLimit = 10) {
  const vapid = requiredPushEnvironment();
  const admin = createSupabaseAdminClient();
  const workerToken = randomUUID();
  const { data, error } = await admin.rpc("claim_push_notifications", {
    worker_token: workerToken,
    batch_limit: batchLimit
  });
  if (error) throw new Error(`Push queue claim failed: ${error.message}`);

  const results = { claimed: 0, sent: 0, skipped: 0, retried: 0, failed: 0, expiredSubscriptions: 0 };
  for (const notification of (data ?? []) as QueuedPushNotification[]) {
    results.claimed += 1;
    const { data: membership } = await admin.from("staff_memberships")
      .select("status")
      .eq("user_id", notification.customer_id)
      .maybeSingle();

    if (membership?.status !== "active") {
      await finalizeAttempt(admin, notification, workerToken,
        { status: "skipped", delivery_status: "skipped", next_attempt_at: null, last_error_code: "inactive_staff", last_error_message: "Recipient is not active staff" },
        { outcome: "permanent_failure", error_code: "inactive_staff", error_message: "Recipient is not active staff" });
      results.skipped += 1;
      continue;
    }

    const { data: subscriptionRows, error: subscriptionsError } = await admin.from("push_subscriptions")
      .select("id,endpoint,p256dh,auth")
      .eq("user_id", notification.customer_id)
      .eq("status", "active");
    if (subscriptionsError) throw subscriptionsError;
    const subscriptions = (subscriptionRows ?? []) as StoredPushSubscription[];
    if (subscriptions.length === 0) {
      await finalizeAttempt(admin, notification, workerToken,
        { status: "skipped", delivery_status: "skipped", next_attempt_at: null, last_error_code: "no_active_subscription", last_error_message: "Staff member has not enabled device alerts" },
        { outcome: "configuration_error", error_code: "no_active_subscription", error_message: "Staff member has not enabled device alerts" });
      results.skipped += 1;
      continue;
    }

    const payload = pushPayload(notification);
    const topic = createHash("sha256").update(notification.id).digest("base64url").slice(0, 32);
    const outcomes = await Promise.all(subscriptions.map(async (stored) => {
      const subscription: PushSubscription = {
        endpoint: stored.endpoint,
        keys: { p256dh: stored.p256dh, auth: stored.auth }
      };
      try {
        const response = await sendNotification(subscription, payload, {
          vapidDetails: vapid,
          TTL: 60 * 60,
          urgency: "high",
          topic,
          timeout: 5000
        });
        await admin.from("push_subscriptions").update({
          failure_count: 0,
          last_success_at: new Date().toISOString(),
          last_error_code: null,
          updated_at: new Date().toISOString()
        }).eq("id", stored.id);
        return { kind: "sent" as const, statusCode: response.statusCode };
      } catch (error) {
        const statusCode = error instanceof WebPushError ? error.statusCode : 0;
        const expired = statusCode === 404 || statusCode === 410;
        await admin.from("push_subscriptions").update({
          status: expired ? "expired" : "active",
          failure_count: expired ? 1 : 2,
          last_failure_at: new Date().toISOString(),
          last_error_code: statusCode ? `push_${statusCode}` : "push_transport_error",
          updated_at: new Date().toISOString()
        }).eq("id", stored.id);
        return { kind: expired ? "expired" as const : "retry" as const, statusCode };
      }
    }));

    const sent = outcomes.filter(outcome => outcome.kind === "sent");
    results.expiredSubscriptions += outcomes.filter(outcome => outcome.kind === "expired").length;
    if (sent.length > 0) {
      await finalizeAttempt(admin, notification, workerToken,
        { status: "sent", delivery_status: "accepted", accepted_at: new Date().toISOString(), next_attempt_at: null, provider: "web-push", last_error_code: null, last_error_message: null },
        { outcome: "accepted", provider_message_id: `web-push:${sent[0].statusCode}` });
      results.sent += 1;
    } else if (outcomes.some(outcome => outcome.kind === "retry") && notification.attempt_count < 8) {
      const nextAttemptAt = retryAt(notification.attempt_count);
      await finalizeAttempt(admin, notification, workerToken,
        { status: "failed", delivery_status: "deferred", next_attempt_at: nextAttemptAt, provider: "web-push", last_error_code: "push_temporarily_unavailable", last_error_message: "Push service did not accept this attempt" },
        { outcome: "retry_scheduled", error_code: "push_temporarily_unavailable", error_message: "Push service did not accept this attempt", retry_at: nextAttemptAt });
      results.retried += 1;
    } else {
      await finalizeAttempt(admin, notification, workerToken,
        { status: "failed", delivery_status: "failed", failed_at: new Date().toISOString(), next_attempt_at: null, provider: "web-push", last_error_code: "subscriptions_expired", last_error_message: "No registered device accepted this alert" },
        { outcome: "permanent_failure", error_code: "subscriptions_expired", error_message: "No registered device accepted this alert" });
      results.failed += 1;
    }
  }
  return results;
}

