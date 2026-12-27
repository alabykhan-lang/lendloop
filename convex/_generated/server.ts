/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * STUB — `npx convex dev` regenerates this file (and api.ts / dataModel.ts)
 * from the real deployment, with fully-typed ctx/args. This stub exists
 * only so `tsc --noEmit` / `next build` pass in a fresh clone before
 * Convex is linked. Do not edit by hand in prod.
 */
import {
  queryGeneric,
  mutationGeneric,
  actionGeneric,
  httpActionGeneric,
} from "convex/server";

type FnDef = {
  args?: any;
  handler: (ctx: any, args: any) => Promise<any> | any;
};
type Fn = (def: FnDef) => any;

export const query = queryGeneric as unknown as Fn;
export const mutation = mutationGeneric as unknown as Fn;
export const action = actionGeneric as unknown as Fn;
export const internalQuery = queryGeneric as unknown as Fn;
export const internalMutation = mutationGeneric as unknown as Fn;
export const internalAction = actionGeneric as unknown as Fn;
export const httpAction = httpActionGeneric as unknown as (
  handler: (ctx: any, req: Request) => Promise<Response>,
) => any;

export type QueryCtx = any;
export type MutationCtx = any;
export type ActionCtx = any;
