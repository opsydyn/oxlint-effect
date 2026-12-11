import assert from "node:assert/strict";
import { Effect } from "effect";
import { Order, display } from "./aggregates.good";
import { OrderId } from "./integrity.good";

const id = OrderId.make("order-1");
const pending = Order.open(id);
const approved = Effect.runSync(pending.approve());
assert.equal(pending.state._tag, "Pending");
assert.equal(approved.state._tag, "Approved");
assert.equal(approved.id, id);
assert.equal(display(approved).label, "Order order-1");
const failure = Effect.runSync(Effect.flip(approved.approve()));
assert.equal(failure._tag, "AlreadyApproved");
assert.equal(failure.id, id);
