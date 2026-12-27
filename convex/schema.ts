import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    name: v.string(),
    email: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    trustedLender: v.boolean(),
  }).index("by_clerk_id", ["clerkId"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  }).index("by_owner", ["ownerId"]),

  requests: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("returned"),
      v.literal("overdue"),
    ),
    // Automation audit (bonus): last n8n event + reminder bookkeeping.
    lastAutomationEvent: v.optional(v.string()),
    reminderSentAt: v.optional(v.number()),
    // Idempotency: n8n write-backs carry a key; duplicates are no-ops.
    lastReminderKey: v.optional(v.string()),
  })
    .index("by_tool", ["toolId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_status", ["status"]),
});
