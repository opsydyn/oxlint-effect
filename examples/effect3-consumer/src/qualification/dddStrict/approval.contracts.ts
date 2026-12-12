import assert from "node:assert/strict";
import { Effect } from "effect";
import { approve } from "./domain/approval.good";

const facts = { at: 9, expires: 10, reference: "A", fee: 250 };
const decide = () => Effect.runSync(approve(facts));
assert.deepEqual(decide(), { reference: "A", fee: 250 });
assert.deepEqual(decide(), decide());
assert.equal(Effect.runSync(Effect.flip(approve({ ...facts, at: 10 })))._tag, "Expired");
