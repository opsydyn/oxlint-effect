import { Effect } from "effect";
import { type Lookup, read } from "./lookup.good";

// @ts-expect-error The caller cannot erase Missing.
const infallible: Effect.Effect<string> = read("");
// @ts-expect-error An arbitrary Error is not a declared lookup failure.
const lookup: Lookup["read"] = () => Effect.fail(new Error());
void [infallible, lookup];
