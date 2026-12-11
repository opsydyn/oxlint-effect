// Module scope is independent of import order.
// linteffect/no-raw-domain-primitive-params
export function raw(userId: string, orderId: string, amount: number) { return [userId, orderId, amount]; }
// linteffect/no-raw-time-domain-field
export interface Times { createdAt: number }
// linteffect/no-overloaded-options-object
export const options = (opts: any) => opts;
import { Effect } from "effect";
export const task = Effect.succeed(42);
