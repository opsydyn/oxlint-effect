import assert from "node:assert/strict";
import { Effect, Exit } from "effect";
import { handle } from "./handler";

assert.deepEqual(Effect.runSync(handle({ order_id: "order-1" })), { id: "order-1", shipping: 250 });
assert.ok(Exit.isFailure(Effect.runSyncExit(handle({ order_id: "" }))));
