import assert from "node:assert/strict";
import { Effect, Ref } from "effect";
import { record, summary } from "./domain/messages.good";

Effect.runSync(Effect.gen(function* () {
  const count = yield* Ref.make(0);
  const event = yield* record(count, "A");
  assert.equal(event._tag, "Submitted");
  assert.equal(event.order, "A");
  assert.equal(yield* summary(count), 1);
  assert.equal(yield* summary(count), 1);
  assert.equal(yield* Ref.get(count), 1);
}));
