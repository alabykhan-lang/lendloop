import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { hmacHex, safeEqual } from "./lib";

/**
 * n8n -> Convex HTTP endpoints (used by the overdue-reminders workflow).
 * Both directions are HMAC-signed with the shared N8N_WEBHOOK_SECRET:
 *  - GET  /overdue-loans    n8n signs the string "overdue-loans:<date>"
 *  - POST /reminder-sent    n8n signs the raw JSON body; write-back is
 *                           idempotent via idempotencyKey.
 */
const http = httpRouter();

async function verify(
  req: Request,
  signedPayload: string,
): Promise<boolean> {
  const secret = process.env.N8N_WEBHOOK_SECRET;
  const signature = req.headers.get("x-lendloop-signature") ?? "";
  if (!secret || !signature) return false;
  const expected = await hmacHex(secret, signedPayload);
  return safeEqual(signature, expected);
}

http.route({
  path: "/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const today = new Date().toISOString().slice(0, 10);
    if (!(await verify(req, `overdue-loans:${today}`))) {
      return new Response("Invalid signature", { status: 401 });
    }
    const loans = await ctx.runQuery(internal.requests.overdueLoans, {});
    return Response.json({ loans });
  }),
});

http.route({
  path: "/reminder-sent",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const raw = await req.text();
    if (!(await verify(req, raw))) {
      return new Response("Invalid signature", { status: 401 });
    }
    let parsed: { requestId?: string; idempotencyKey?: string };
    try {
      parsed = JSON.parse(raw);
    } catch {
      return new Response("Bad JSON", { status: 400 });
    }
    if (!parsed.requestId || !parsed.idempotencyKey) {
      return new Response("requestId and idempotencyKey required", {
        status: 400,
      });
    }
    const result = await ctx.runMutation(internal.requests.recordReminder, {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      requestId: parsed.requestId as any,
      idempotencyKey: parsed.idempotencyKey,
    });
    return Response.json(result);
  }),
});

export default http;
