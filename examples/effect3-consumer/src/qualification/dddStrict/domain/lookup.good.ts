import { Context, Data, Effect } from "effect";

export class Missing extends Data.TaggedError("Missing")<{ readonly key: string }> {}
export class Unavailable extends Data.TaggedError("Unavailable")<{ readonly cause: unknown }> {}

export interface Lookup {
  readonly read: (key: string) => Effect.Effect<string, Missing | Unavailable>;
  refresh(): Effect.Effect<void, Unavailable>;
}

export class Store extends Context.Tag("Store")<Store, {
  readonly size: Effect.Effect<number>;
}>() {}

export const read = (key: string): Effect.Effect<string, Missing> =>
  key.length > 0 ? Effect.succeed(key) : Effect.fail(new Missing({ key }));

// A genuine invariant violation is still a defect.
export const corruptIndex = Effect.die(new Error("Corrupt index"));
