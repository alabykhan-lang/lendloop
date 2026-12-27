import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin, requireUser } from "./lib";

/** Create/fetch the Convex profile for the signed-in Clerk user. */
export const ensure = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q: any) => q.eq("clerkId", identity.subject))
      .unique();
    if (existing) return existing._id;
    // Role defaults to "user". Promote admins manually in the Convex
    // dashboard (or via a Clerk webhook) — never from client input.
    return ctx.db.insert("users", {
      clerkId: identity.subject,
      name: identity.name ?? "Neighbour",
      email: identity.email ?? "",
      role: "user",
      trustedLender: false,
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => requireUser(ctx),
});

/** Admin only: mark/unmark a lender as "Trusted Lender". */
export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    await ctx.db.patch(userId, { trustedLender: trusted });
  },
});
