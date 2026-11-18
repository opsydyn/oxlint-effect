import { Effect, Layer } from "effect";
import { Client, ClientClosed, ClientReader, ClientReaderLive, capturePinnedRead, readAmbient, readWithOverride } from "./service-provision.good";
import { captureWithoutPin, readImmediately } from "./service-provision.review";

function check(actual: unknown, expected: unknown, contract: string): void {
  if (actual !== expected) throw new Error(`Service provision contract failed: ${contract}`);
}

const first = Client.make({ read: Effect.succeed("first") });
const second = Client.make({ read: Effect.succeed("second") });
const underFirst = Effect.provideService(Client, first);
const underSecond = Effect.provideService(Client, second);

// Same-frame redundancy: removing one redundant provision preserves either caller.
for (const [provide, expected] of [[underFirst, "first"], [underSecond, "second"]] as const) {
  check(Effect.runSync(provide(readImmediately)), expected, "immediate re-provision");
  check(Effect.runSync(provide(readAmbient)), expected, "ambient repair");
}

// Deferred work distinguishes capture from execution.
const pinned = Effect.runSync(underFirst(capturePinnedRead));
const unpinned = Effect.runSync(underFirst(captureWithoutPin));
check(Effect.runSync(underSecond(pinned)), "first", "deferred pin survives ambient change");
check(Effect.runSync(underSecond(unpinned)), "second", "dropping the pin changes behaviour");
check(Effect.runSync(underSecond(Effect.suspend(() => pinned))), "first", "pin survives nested callback");
check(Effect.runSync(underSecond(Effect.suspend(() => unpinned))), "second", "ambient callback resolves at execution");

// Layer.provide supplies Client at construction, but does not export it to callers.
const readerLayer = ClientReaderLive.pipe(Layer.provide(Layer.succeed(Client, first)));
const readFromLayer = Effect.flatMap(ClientReader, reader => reader.read()).pipe(Effect.provide(readerLayer));
check(Effect.runSync(readFromLayer), "first", "closed layer-built method");
check(Effect.runSync(underSecond(readFromLayer)), "first", "layer-built pin beats caller override");

const observations = Effect.gen(function* () {
  const before = yield* readAmbient;
  const overridden = yield* readWithOverride(second);
  const after = yield* readAmbient;
  return { before, overridden, after };
});
const observed = Effect.runSync(underFirst(observations));
check(observed.before, "first", "ambient before override");
check(observed.overridden, "second", "explicit dynamic override");
check(observed.after, "first", "ambient restored after override");

// A pin is not a lease. Keep this deliberately escaped operation as a negative control.
let open = false;
let releases = 0;
const closed = new ClientClosed({ reason: "scope closed" });
const acquireClient = Effect.acquireRelease(
  Effect.sync(() => {
    open = true;
    return Client.make({ read: Effect.suspend(() => open ? Effect.succeed("scoped") : Effect.fail(closed)) });
  }),
  () => Effect.sync(() => {
    open = false;
    releases++;
  }),
);
const escaped = Effect.runSync(Effect.scoped(Effect.gen(function* () {
  const client = yield* acquireClient;
  const operation = readWithOverride(client);
  check(yield* operation, "scoped", "pin works while resource is live");
  return operation;
})));
check(releases, 1, "capture does not delay finalization");
check(Effect.runSync(Effect.flip(escaped)), closed, "closed resource cannot be reused through a pin");
