// Module scope is independent of import order.
// linteffect/no-domain-meaning-by-folder-only
export function getAdminUser(userId: string) { return userId; }
import { Effect } from "effect";
export const task = Effect.succeed(42);
