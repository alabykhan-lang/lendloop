import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireUser } from "./lib";

/**
 * PUBLIC list: name + category ONLY. No owner id/name/email ever leaves
 * the server here — data minimization by projection, not by UI hiding.
 */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").collect();
    const active = await ctx.db
      .query("requests")
      .withIndex("by_status", (q: any) => q.eq("status", "approved"))
      .collect();
    const onLoan = new Set(active.map((r: any) => r.toolId));
    return tools
      .filter((t: any) => !onLoan.has(t._id))
      .map((t: any) => ({ id: t._id, name: t.name, category: t.category }));
  },
});

/** Authenticated browse: full details + availability, filterable. */
export const listAll = query({
  args: { category: v.optional(v.string()) },
  handler: async (ctx, { category }) => {
    await requireUser(ctx);
    let tools = await ctx.db.query("tools").collect();
    if (category && category !== "all") {
      tools = tools.filter((t: any) => t.category === category);
    }
    const active = await ctx.db
      .query("requests")
      .withIndex("by_status", (q: any) => q.eq("status", "approved"))
      .collect();
    const onLoan = new Set(active.map((r: any) => r.toolId));
    return Promise.all(
      tools.map(async (t: any) => {
        const owner = await ctx.db.get(t.ownerId);
        return {
          ...t,
          available: !onLoan.has(t._id),
          ownerTrustedLender: owner?.trustedLender ?? false,
          // Owner name/email intentionally NOT returned to other users.
        };
      }),
    );
  },
});

export const myListings = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    return ctx.db
      .query("tools")
      .withIndex("by_owner", (q: any) => q.eq("ownerId", me._id))
      .collect();
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    if (!args.name.trim() || !args.description.trim()) {
      throw new Error("Name and description are required");
    }
    return ctx.db.insert("tools", { ownerId: me._id, ...args });
  },
});

/** Owner or admin may remove a listing. Enforced server-side. */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new Error("Tool not found");
    if (me.role !== "admin" && tool.ownerId !== me._id) {
      throw new Error("You can only remove your own listings");
    }
    const reqs = await ctx.db
      .query("requests")
      .withIndex("by_tool", (q: any) => q.eq("toolId", toolId))
      .collect();
    for (const r of reqs) await ctx.db.delete(r._id);
    await ctx.db.delete(toolId);
  },
});
