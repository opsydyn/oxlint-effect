// Legacy Effect 3: preserve a local pin only when the caller contract needs it.
import { Data, Effect } from "effect";

export class ClientClosed extends Data.TaggedError("ClientClosed")<{ readonly reason: string }> {}

export interface ClientInstance {
  readonly read: Effect.Effect<string, ClientClosed>;
}

const defaultClient: ClientInstance = {
  read: Effect.fail(new ClientClosed({ reason: "Use an explicitly supplied fixture client" })),
};
export class Client extends Effect.Service<Client>()("skill/Client", {
  accessors: true,
  succeed: defaultClient,
}) {}

// Ambient by design: the caller supplies Client when it executes the operation.
export const readAmbient = Effect.flatMap(Client, client => client.read);

// Intentional pin: a returned operation keeps the instance selected during capture.
export const capturePinnedRead = Effect.gen(function* () {
  const client = yield* Client;
  return readAmbient.pipe(Effect.provideService(Client, client));
});

// Construction owns Client; consumers of this reader do not have to provide it.
export class ClientReader extends Effect.Service<ClientReader>()("skill/ClientReader", {
  accessors: true,
  effect: Effect.map(capturePinnedRead, read => ({ read: () => read })),
}) {}
export const ClientReaderLive = ClientReader.Default;

// A legitimate local override, such as a per-request implementation.
export const readWithOverride = (client: Client) =>
  readAmbient.pipe(Effect.provideService(Client, client));
