"use node";

import { internalAction } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { hmacHex } from "./lib";

/**
 * Convex -> n8n: request notification webhook.
 *
 * Reliability design:
 *  - Payload is HMAC-SHA256 signed with N8N_WEBHOOK_SECRET; n8n verifies
 *    the signature before acting (see n8n/request-notification.json).
 *  - Only the fields the notification needs are sent (data minimization).
 *  - Retries with backoff; after the final failure the error is stamped on
 *    the request (visible in UI) instead of failing silently, and n8n's
 *    error workflow alerts on its side too.
 *  - If N8N env vars are unset (demo), we log a mock notification.
 */
export const notifyRequestEvent = internalAction({
  args: { requestId: v.id("requests"), event: v.string() },
  handler: async (ctx, { requestId, event }) => {
    const payload = await ctx.runQuery(
      internal.requests.notificationPayload,
      { requestId, event },
    );
    if (!payload) return;

    const url = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!url || !secret) {
      console.log("[demo mock notification]", payload);
      await ctx.runMutation(internal.requests.stampAutomationEvent, {
        requestId,
        note: `Notification (${event}) logged — n8n not configured`,
      });
      return;
    }

    const body = JSON.stringify(payload);
    const signature = await hmacHex(secret, body);
    let lastError = "";
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-lendloop-signature": signature,
            // Lets n8n dedupe if a retry lands after a timeout.
            "x-idempotency-key": `${requestId}:${event}`,
          },
          body,
        });
        if (res.ok) {
          await ctx.runMutation(internal.requests.stampAutomationEvent, {
            requestId,
            note: `Notification (${event}) sent via n8n`,
          });
          return;
        }
        lastError = `HTTP ${res.status}`;
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
      }
      // Backoff: 1s, 4s before attempts 2 and 3.
      if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * attempt * 1000));
    }

    // Never silent: surface the failure on the loan itself.
    console.error("n8n notification failed", { requestId, event, lastError });
    await ctx.runMutation(internal.requests.stampAutomationEvent, {
      requestId,
      note: `Notification (${event}) FAILED after 3 attempts: ${lastError}`,
    });
  },
});
