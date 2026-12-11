import { Match as M, Schema as S } from "effect";

export const Review = S.Union(
  S.TaggedStruct("Pending", {}),
  S.TaggedStruct("Approved", { approvedBy: S.String }),
  S.TaggedStruct("Rejected", { reason: S.String }),
);
export type Review = S.Schema.Type<typeof Review>;
export const label = (state: Review) => M.value(state).pipe(
  M.tag("Pending", () => "waiting"),
  M.tag("Approved", review => review.approvedBy),
  M.tag("Rejected", review => review.reason),
  M.exhaustive,
);

export const score = M.type<"pending" | "approved" | "rejected">().pipe(
  M.when("pending", () => 0),
  M.when("approved", () => 1),
  M.when("rejected", () => -1),
  M.exhaustive,
);

// Optional metadata and independent settings are not mutually exclusive states.
export type View = { status: "Pending" | "Approved"; note?: string };
export interface Preferences { notifications: boolean; darkMode: boolean; active: boolean }
export const Settings = S.Struct({ enabled: S.Boolean, archived: S.Boolean, memo: S.optional(S.String) });

// Open input has a genuine fallback. Boolean literal variants forbid the conflicting pair.
export const classify = (input: string) => M.value(input).pipe(
  M.when("approved", () => "known"),
  M.orElse(() => "other"),
);
export type Access = { active: true; inactive: false } | { active: false; inactive: true };
