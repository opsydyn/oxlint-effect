// Effect 4: preserve a local pin only when the caller contract needs it.
import { Context, Data, Effect, Layer } from "effect";

export class ClientClosed extends Data.TaggedError("ClientClosed")<{ readonly reason: string }> {}

export interface ClientInstance {
  readonly read: Effect.Effect<string, ClientClosed>;
}

export class Client extends Context.Service<Client, ClientInstance>()("skill/Client") {}

export class ClientReader extends Context.Service<
  ClientReader,
  { readonly read: () => Effect.Effect<string, ClientClosed> }
>()("skill/ClientReader") {}

// Ambient by design: the caller supplies Client when it executes the operation.
export const readAmbient = Effect.flatMap(Client, client => client.read);

// Intentional pin: a returned operation keeps the instance selected during capture.
export const capturePinnedRead = Effect.gen(function* () {
  const client = yield* Client;
  return readAmbient.pipe(Effect.provideService(Client, client));
});

// Construction owns Client; consumers of this reader do not have to provide it.
export const ClientReaderLive = Layer.effect(
  ClientReader,
  Effect.map(capturePinnedRead, read => ({ read: () => read })),
);

// A legitimate local override, such as a per-request implementation.
export const readWithOverride = (client: ClientInstance) =>
  readAmbient.pipe(Effect.provideService(Client, client));
