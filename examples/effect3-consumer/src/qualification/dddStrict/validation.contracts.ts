import assert from "node:assert/strict";
import { Effect } from "effect";
import { load, parse } from "./domain/validation.good";

assert.deepEqual(Effect.runSync(load({ label: "A" })), { label: "A" });
assert.deepEqual(Effect.runSync(parse('{"label":"A"}')), { label: "A" });
// flip only recovers typed failures. A thrown decoder defect fails this check.
assert.ok(Effect.runSync(Effect.flip(load({ label: 42 }))));
assert.ok(Effect.runSync(Effect.flip(parse('{"label":42}'))));
assert.ok(Effect.runSync(Effect.flip(parse("{"))));
