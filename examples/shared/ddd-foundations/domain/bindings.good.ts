import { Effect as E, Option } from "effect";
import type { Effect as Job } from "effect/Effect";

export const absent = (): Job<Option.Option<string>> => E.succeed(Option.none());
export const rejected = () => E.fail({ _tag: "Rejected" as const });
export const local = (Effect: { fail: (reason: string) => string }) => Effect.fail("Missing");
export const shadow = (E: { fail: (reason: string) => string }) => E.fail("Rejected");

// These are local declarations, not the Effect package or global constructors.
namespace Effect {
  export type Effect<A, Failure> = { value: A } | { failure: Failure };
}
export const unrelated = (): Effect.Effect<string, Error> => ({ value: "ok" });
export function build(Date: new () => object) { return new Date(); }
export function reject(Error: new (reason: string) => object) { throw new Error("Rejected"); }
