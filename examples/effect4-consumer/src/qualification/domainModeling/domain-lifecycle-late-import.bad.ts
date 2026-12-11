// Module scope is independent of import order.
// linteffect/no-domain-logic-in-conditional
export const conditional = (a: number, b: number, c: number) => a > 0 && b > 0 && c > 0;
// linteffect/no-implicit-state-machine-object
export const flags = (state: { approved: boolean; rejected: boolean }) => state.approved && state.rejected;
// linteffect/no-adhoc-domain-error
export function failure() { throw new Error("Denied"); }
import { Effect } from "effect";
export const task = Effect.succeed(42);
