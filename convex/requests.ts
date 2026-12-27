import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { requireAdmin, requireUser } from "./lib";

/**
 * Borrow-request lifecycle. Every transition:
 *  1. checks the actor server-side (owner / borrower / admin),
 *  2. patches state,
 *  3. schedules the n8n notification action (signed webhook, minimal fields).
 */

export const create = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new Error("Tool not found");
    if (tool.ownerId === me._id) throw new Error("You cannot borrow your own tool");
    if (endDate < startDate) throw new Error("End date must be after start date");

    const id = await ctx.db.insert("requests", {
      toolId, borrowerId: me._id, startDate, endDate, status: "pending",
    });
    await ctx.scheduler.runAfter(0, internal.webhooks.notifyRequestEvent, {
      requestId: id, event: "created",
    });
    return id;
  },
});

/** Only the tool owner may approve/decline. */
export const decide = mutation({
  args: { requestId: v.id("requests"), approve: v.boolean() },
  handler: async (ctx, { requestId, approve }) => {
    const me = await requireUser(ctx);
    const req = await ctx.db.get(requestId);
    if (!req) throw new Error("Request not found");
    const tool = await ctx.db.get(req.toolId);
    if (!tool || tool.ownerId !== me._id) {
      throw new Error("Only the tool owner can decide on this request");
    }
    if (req.status !== "pending") throw new Error("Request already decided");
    await ctx.db.patch(requestId, {
      status: approve ? "approved" : "declined",
    });
    await ctx.scheduler.runAfter(0, internal.webhooks.notifyRequestEvent, {
      requestId, event: approve ? "approved" : "declined",
    });
  },
});

/** Owner or borrower may mark a loan returned. */
export const markReturned = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, { requestId }) => {
    const me = await requireUser(ctx);
    const req = await ctx.db.get(requestId);
    if (!req) throw new Error("Request not found");
    const tool = await ctx.db.get(req.toolId);
    const isOwner = tool?.ownerId === me._id;
    const isBorrower = req.borrowerId === me._id;
    if (!isOwner && !isBorrower && me.role !== "admin") {
      throw new Error("Only the owner or borrower can mark this returned");
    }
    await ctx.db.patch(requestId, { status: "returned" });
    await ctx.scheduler.runAfter(0, internal.webhooks.notifyRequestEvent, {
      requestId, event: "returned",
    });
  },
});

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    return ctx.db
      .query("requests")
      .withIndex("by_borrower", (q: any) => q.eq("borrowerId", me._id))
      .collect();
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const myTools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q: any) => q.eq("ownerId", me._id))
      .collect();
    const mine = new Set(myTools.map((t: any) => t._id));
    const all = await ctx.db.query("requests").collect();
    return all.filter((r: any) => mine.has(r.toolId));
  },
});

/** Admin: view all loans. */
export const allLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return ctx.db.query("requests").collect();
  },
});

// --- Internal: used by HTTP endpoints / n8n write-back -------------------

/** Overdue = approved and endDate before today. Minimal fields only. */
export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = new Date().toISOString().slice(0, 10);
    const approved = await ctx.db
      .query("requests")
      .withIndex("by_status", (q: any) => q.eq("status", "approved"))
      .collect();
    const overdue = approved.filter((r: any) => r.endDate < today);
    return Promise.all(
      overdue.map(async (r: any) => {
        const tool = await ctx.db.get(r.toolId);
        const borrower = await ctx.db.get(r.borrowerId);
        return {
          requestId: r._id,
          toolName: tool?.name ?? "tool",
          endDate: r.endDate,
          // Only what the reminder needs: who to nudge, about what.
          borrowerEmail: borrower?.email ?? "",
          borrowerName: borrower?.name ?? "Neighbour",
        };
      }),
    );
  },
});

/**
 * Idempotent reminder write-back from n8n. Same idempotencyKey twice =
 * second call is a no-op, so n8n retries can never double-mark.
 */
export const recordReminder = internalMutation({
  args: { requestId: v.id("requests"), idempotencyKey: v.string() },
  handler: async (ctx, { requestId, idempotencyKey }) => {
    const req = await ctx.db.get(requestId);
    if (!req) return { ok: false, reason: "not found" };
    if (req.lastReminderKey === idempotencyKey) {
      return { ok: true, deduped: true };
    }
    await ctx.db.patch(requestId, {
      status: req.status === "approved" ? "overdue" : req.status,
      reminderSentAt: Date.now(),
      lastReminderKey: idempotencyKey,
      lastAutomationEvent: `Reminder sent ${new Date().toISOString().slice(0, 10)}`,
    });
    return { ok: true, deduped: false };
  },
});

/** Minimal notification payload for the n8n webhook (data minimization). */
export const notificationPayload = internalQuery({
  args: { requestId: v.id("requests"), event: v.string() },
  handler: async (ctx, { requestId, event }) => {
    const req = await ctx.db.get(requestId);
    if (!req) return null;
    const tool = await ctx.db.get(req.toolId);
    const owner = tool ? await ctx.db.get(tool.ownerId) : null;
    const borrower = await ctx.db.get(req.borrowerId);
    // Notify the owner on "created", the borrower on every other event.
    const recipient = event === "created" ? owner : borrower;
    if (!recipient) return null;
    return {
      event,
      requestId,
      toolName: tool?.name ?? "tool",
      startDate: req.startDate,
      endDate: req.endDate,
      recipientEmail: recipient.email,
      recipientName: recipient.name,
    };
  },
});

export const stampAutomationEvent = internalMutation({
  args: { requestId: v.id("requests"), note: v.string() },
  handler: async (ctx, { requestId, note }) => {
    await ctx.db.patch(requestId, { lastAutomationEvent: note });
  },
});
