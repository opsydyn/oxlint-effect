import { Match as M, Schema as S, pipe } from "effect";
import * as Match from "effect/Match";

// A completed review can lack its own payload or contain the other state's data.
export type FlatReview = {
  readonly _tag: "Pending" | "Approved" | "Rejected";
  // EXPECT: linteffect/no-optional-state-payload
  readonly approvedBy?: string;
  // EXPECT: linteffect/no-optional-state-payload
  readonly reason?: string;
  readonly note?: string;
};
export interface Request {
  readonly status: "Loading" | "Success" | "Failure";
  // EXPECT: linteffect/no-optional-state-payload
  readonly data?: string;
  // EXPECT: linteffect/no-optional-state-payload
  readonly error?: string;
}
export const ReviewForm = S.Struct({
  status: S.Literal("Pending", "Approved"),
  // EXPECT: linteffect/no-optional-state-payload
  approvedBy: S.optional(S.String),
});

// EXPECT: linteffect/no-state-boolean-cluster
export type ReviewFlags = { isPending: boolean; isApproved: boolean; isRejected: boolean };
// EXPECT: linteffect/no-state-boolean-cluster
export interface Access { active: boolean; inactive: boolean }
// EXPECT: linteffect/no-state-boolean-cluster
export const Delivery = S.Struct({ shipped: S.Boolean, cancelled: S.Boolean });

type Decision = { _tag: "Approved" } | { _tag: "Rejected" } | { _tag: "Pending" };
export const label = (state: Decision) => M.value(state).pipe(
  M.tag("Approved", () => "yes"),
  // EXPECT: linteffect/require-exhaustive-domain-match
  M.orElse(() => "no"),
);
export const score = pipe(
  Match.type<"pending" | "approved" | "rejected">(),
  Match.when("approved", () => 1),
  // EXPECT: linteffect/require-exhaustive-domain-match
  Match.orElse(() => 0),
);
const Review = S.Union(
  S.TaggedStruct("Pending", {}),
  S.TaggedStruct("Approved", { approvedBy: S.String }),
  S.TaggedStruct("Rejected", { reason: S.String }),
);
type Review = S.Schema.Type<typeof Review>;
export const actor = (state: Review) => M.value(state).pipe(
  M.tag("Approved", review => review.approvedBy),
  // EXPECT: linteffect/require-exhaustive-domain-match
  M.orElse(() => "unknown"),
);
