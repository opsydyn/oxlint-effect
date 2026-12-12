import { Context, Data, Effect as E } from "effect";

class Missing extends Data.TaggedError("Missing")<{ readonly key: string }> {}

export interface Lookup {
  // EXPECT: linteffect/no-untyped-service-error-channel
  readonly read: (key: string) => E.Effect<string, unknown>;
  // EXPECT: linteffect/no-untyped-service-error-channel
  refresh(): E.Effect<void, Error>;
  // EXPECT: linteffect/no-generic-error-union-member
  readonly cached: E.Effect<string, Missing | Error>;
}

export class Store extends Context.Service<Store, {
  // EXPECT: linteffect/no-untyped-service-error-channel
  readonly size: E.Effect<number, any>;
}>()("Store") {}

// EXPECT: linteffect/no-generic-error-union-member
export const read = (key: string): E.Effect<string, Error | Missing> =>
  E.fail(new Missing({ key }));

export const crash = (key: string) =>
  // EXPECT: linteffect/no-domain-defect-for-expected-failure
  E.die(new Missing({ key }));

export const escalate = (key: string) =>
  // EXPECT: linteffect/no-domain-defect-for-expected-failure
  E.orDie(E.fail(new Missing({ key })));
