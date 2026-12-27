import type { BorrowRequest, DemoUser, Tool } from "./types";

/**
 * DEMO SEED DATA — clearly labelled, used only when Clerk/Convex keys are
 * absent (demo mode). In production all of this lives in Convex and identity
 * comes from Clerk; see convex/ for the real backend.
 */
export const DEMO_USERS: DemoUser[] = [
  { id: "u_mubarak", name: "Mubarak (demo user)", role: "user", trustedLender: true },
  { id: "u_ada", name: "Ada (demo neighbour)", role: "user", trustedLender: false },
  { id: "u_admin", name: "Admin (demo)", role: "admin", trustedLender: false },
];

export const SEED_TOOLS: Tool[] = [
  { id: "t1", ownerId: "u_ada", name: "Cordless drill", category: "power tools", condition: "good", description: "18V drill/driver with two batteries and bit set.", available: true },
  { id: "t2", ownerId: "u_mubarak", name: "Extension ladder (6m)", category: "other", condition: "fair", description: "Aluminium extension ladder, stable on flat ground.", available: true },
  { id: "t3", ownerId: "u_ada", name: "Pressure washer", category: "cleaning", condition: "like new", description: "140 bar, patio attachment included.", available: false },
  { id: "t4", ownerId: "u_mubarak", name: "4-person tent", category: "camping", condition: "good", description: "Waterproof, sets up in ~15 minutes.", available: true },
  { id: "t5", ownerId: "u_ada", name: "Stand mixer", category: "kitchen", condition: "good", description: "5L bowl, whisk and dough hook.", available: true },
  { id: "t6", ownerId: "u_mubarak", name: "Hedge trimmer", category: "garden", condition: "well used", description: "Corded, 60cm blade. Extension lead available.", available: true },
];

const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysFromNow = (n: number) => iso(new Date(Date.now() + n * 86_400_000));

export const SEED_REQUESTS: BorrowRequest[] = [
  {
    id: "r1", toolId: "t3", borrowerId: "u_mubarak",
    startDate: daysFromNow(-6), endDate: daysFromNow(-2),
    status: "overdue",
    lastAutomationEvent: "Reminder sent 1 day ago",
    reminderSentAt: daysFromNow(-1),
  },
  {
    id: "r2", toolId: "t4", borrowerId: "u_ada",
    startDate: daysFromNow(3), endDate: daysFromNow(6),
    status: "pending",
  },
];
