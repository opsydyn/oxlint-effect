import assert from "node:assert/strict";
import { Schema } from "effect";
import { Review, classify, label, score } from "./states.good";

const decode = Schema.decodeUnknownSync(Review);
assert.equal(label(decode({ _tag: "Pending" })), "waiting");
assert.equal(label(decode({ _tag: "Approved", approvedBy: "Ada" })), "Ada");
assert.equal(label(decode({ _tag: "Rejected", reason: "Incomplete" })), "Incomplete");
assert.throws(() => decode({ _tag: "Approved" }));
assert.throws(() => decode({ _tag: "Rejected", approvedBy: "Ada" }));
assert.throws(() => decode({ approved: true, rejected: true }));
assert.deepEqual([score("pending"), score("approved"), score("rejected")], [0, 1, -1]);
assert.equal(classify("unrecognized"), "other");
