// linteffect/no-adhoc-domain-error: an alias before its import is still Effect.
export const reject = () => E.fail("Rejected");
// linteffect/no-adhoc-domain-error, linteffect/no-expected-state-as-error
export const missing = () => Fx.Effect.fail("Missing");
// linteffect/no-adhoc-domain-error
export const cancel = () => Task.fail("Cancelled");
// linteffect/no-effect-fail-error-message
export const discard = (error: Error) => failWith(error.message);

// linteffect/no-error-as-public-effect-error
export const load = (): E.Effect<string, Error> => E.succeed("loaded");
// linteffect/no-unknown-public-error-channel
export const save = (): Job<string, unknown> => E.succeed("saved");
// linteffect/no-mixed-effect-error-shapes
export const update = (): Fx.Effect.Effect<string, Error | string> => E.succeed("updated");

import { Effect as E } from "effect";
import * as Fx from "effect";
import * as Task from "effect/Effect";
import { fail as failWith, type Effect as Job } from "effect/Effect";
