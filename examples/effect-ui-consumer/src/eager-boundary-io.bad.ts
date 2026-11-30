import { Command, Query, Subscription } from "@effect/ui";
import * as Mount from "@effect/ui/Mount";
import { Context, Effect, Schema, Stream } from "effect";
import { effect as acquire } from "effect/Layer";

export const Refresh = Command.make(
  // EXPECT: linteffect/no-effect-ui-eager-boundary-io
  localStorage.getItem("refresh-name") ?? "Refresh", {}, () => Effect.void,
);

export const Status = Subscription.make("status", Stream.succeed(
  // EXPECT: linteffect/no-effect-ui-eager-boundary-io
  Effect.runSync(Effect.succeed("ready")),
));

export const Measure = Mount.make(
  "Measure",
  // EXPECT: linteffect/no-effect-ui-eager-boundary-io
  { beforeCommit: document.documentElement.clientWidth > 0 },
  (node: HTMLElement) => Effect.sync(() => node.getBoundingClientRect().width),
);

export class Profile extends Query.Service<Profile>()("profile", {
  success: Schema.Number,
  // EXPECT: linteffect/no-effect-ui-eager-boundary-io
  staleTime: Number(sessionStorage.getItem("profile-max-age") ?? 0),
}) {
  static readonly layer = this.toLayer(Effect.succeed(
    // EXPECT: linteffect/no-effect-ui-eager-boundary-io
    fetch("/api/profile"),
  ).pipe(Effect.map(pending => () => Effect.promise(async () => (await pending).status))));
}

class StatusService extends Context.Service<StatusService, Promise<Response>>()("status-service") {}

export const StatusLayer = acquire(StatusService)(Effect.succeed(
  // EXPECT: linteffect/no-effect-ui-eager-boundary-io
  fetch("/api/status"),
));
