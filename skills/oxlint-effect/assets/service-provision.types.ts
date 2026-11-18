// Compile-only contracts. Do not execute this file.
import { Effect } from "effect";
import { Client, ClientClosed, capturePinnedRead, readAmbient } from "./service-provision.good";
import { captureWithoutPin, readImmediately } from "./service-provision.review";

type Read<R> = Effect.Effect<string, ClientClosed, R>;
const ambient: Read<Client> = readAmbient;
const immediate: Read<Client> = readImmediately;
const pinned: Effect.Effect<Read<never>, never, Client> = capturePinnedRead;
const unpinned: Effect.Effect<Read<Client>, never, Client> = captureWithoutPin;

// @ts-expect-error A deferred unpinned operation still requires Client at execution.
const lostPin: typeof pinned = unpinned;
// @ts-expect-error Pinning the returned operation does not close the initial lookup.
const missingCaptureDependency: Effect.Effect<Read<never>> = capturePinnedRead;
// @ts-expect-error A closed environment does not erase typed failures.
const missingFailure: Effect.Effect<Effect.Effect<string>, never, Client> = capturePinnedRead;

void [ambient, immediate, pinned, unpinned, lostPin, missingCaptureDependency, missingFailure];
