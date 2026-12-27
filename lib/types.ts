export type Role = "admin" | "user";

export interface DemoUser {
  id: string;
  name: string;
  role: Role;
  trustedLender: boolean;
}

export const CATEGORIES = [
  "power tools",
  "garden",
  "kitchen",
  "camping",
  "cleaning",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export type Condition = "like new" | "good" | "fair" | "well used";

export interface Tool {
  id: string;
  ownerId: string;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  /** Derived in Convex from active loans; stored here for the demo store. */
  available: boolean;
}

export type RequestStatus =
  | "pending"
  | "approved"
  | "declined"
  | "returned"
  | "overdue";

export interface BorrowRequest {
  id: string;
  toolId: string;
  borrowerId: string;
  startDate: string; // ISO date
  endDate: string; // ISO date
  status: RequestStatus;
  /** Bonus requirement: last automation event, e.g. "Reminder sent 2 days ago". */
  lastAutomationEvent?: string;
  reminderSentAt?: string;
}

/** Public projection — deliberately name + category ONLY (no owner details). */
export interface PublicTool {
  id: string;
  name: string;
  category: Category;
}
