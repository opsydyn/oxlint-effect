import assert from "node:assert/strict";
import { Effect } from "effect";
import { read } from "./domain/lookup.good";

assert.equal(Effect.runSync(read("item")), "item");
const failure = Effect.runSync(Effect.flip(read("")));
assert.equal(failure._tag, "Missing");
assert.equal(failure.key, "");
