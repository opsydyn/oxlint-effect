// linteffect/no-new-date-in-domain-logic also checks declarations before imports.
export const ambient = new Date();
export const explicit = new Date(0);
import { Effect } from "effect";
export const task = Effect.succeed(42);
