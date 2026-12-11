import assert from "node:assert/strict";
import { Effect, Schema } from "effect";
import { CustomerId, identify, load, makeOrder, Order } from "./integrity.good";

const id = makeOrder("order-1");
const order = Schema.decodeUnknownSync(Order)({ id, customerId: "customer-1", label: "Pending" });
assert.equal(identify(order.id), id);
assert.equal(Effect.runSync(load(order.id)), id);
assert.equal(order.customerId, CustomerId.make("customer-1"));
assert.ok(!Schema.is(Order)({ ...order, id: "" }));
assert.throws(() => makeOrder(""));
