import { Effect } from "effect";
import { Client, readAmbient } from "./service-provision.good";

// REVIEW-ONLY: immediate execution under the same environment makes this
// provision redundant. Use readAmbient in this example.
export const readImmediately = Effect.gen(function* () {
  const client = yield* Client;
  return yield* readAmbient.pipe(Effect.provideService(Client, client));
});

// REVIEW-ONLY: this is the incorrect "repair" of capturePinnedRead.
// Returning the ambient operation drops the pin, even with the same tag
// and a successful initial lookup. Its later caller must supply Client again.
export const captureWithoutPin = Effect.gen(function* () {
  yield* Client;
  return readAmbient;
});
