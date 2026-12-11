// Module scope is independent of import order.
// linteffect/no-raw-domain-id-alias
export type UserId = string;
// linteffect/no-boolean-domain-flag
export const flag = (shouldNotify: boolean) => shouldNotify;
// linteffect/no-magic-domain-string
export const compare = (status: string) => status === "approved";
import { Effect } from "effect";
export const task = Effect.succeed(42);
