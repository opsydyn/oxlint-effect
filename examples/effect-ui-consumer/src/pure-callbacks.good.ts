import { Command, Mount, Query, Subscription, UiSchema } from "@effect/ui";
import { BrowserHost, Html } from "@effect/ui/html";
import { Context, Effect, Layer, Schema, Stream } from "effect";

const Message = UiSchema.TaggedEnum({ Clicked: {}, Measured: { width: Schema.Number }, Ticked: {} });

class Save extends Command.Service<Save>()("counter/Save", {}) {
  static readonly layer = this.toLayer(Effect.succeed(() => Effect.promise(() => fetch("/api/click"))));
}

class CountQuery extends Query.Service<CountQuery>()("counter/CountQuery", { success: Schema.Number, staleTime: "10 seconds" }) {
  static readonly layer = this.toLayer(() => Effect.promise(async () => (await fetch("/api/count")).status));
}

const Measure = Mount.make("Measure", {}, (node: HTMLElement) =>
  Effect.sync(() => node.getBoundingClientRect().width));

export const Refresh = Command.make("Refresh", {}, () =>
  Effect.promise(() => fetch("/api/status")));

export const Clock = Subscription.make("clock", [], () => Stream.fromEffect(
  Effect.sync(() => localStorage.getItem("clock-offset")),
));

class Status extends Context.Service<Status, number>()("status") {}

export const StatusLayer = Layer.effect(Status, Effect.promise(async () =>
  (await fetch("/api/status")).status));

const Def = Html.component({
  name: "StrictCounter",
  model: Schema.Struct({ count: Schema.Number }),
  message: Message,
  queries: { count: { query: CountQuery, args: () => ({}) } },
});

const clicked = Def.update("Clicked", $ => $.evolve({ count: $.model.count + 1 }).run(Save.make()));

export const Counter = Def.make({
  init: () => ({ count: 0 }),
  update: {
    Clicked: clicked,
    Measured: ($, { width }) => $.evolve({ count: width }),
    Ticked: $ => $.model,
  },
  subscriptions: () => [Subscription.make("tick", [], () => Stream.fromEffect(
    Effect.as(Effect.sleep("1 second"), Message.Ticked()),
  ))],
  view: (h, model) => h.button
    .onMount(Measure().pipe(Mount.map(width => Message.Measured({ width }))))
    .on("click", () => Message.Clicked(), { preventDefault: true })
    .children(String(model.count), h.queries.count._tag),
});

export const main = () => Effect.runFork(Layer.launch(
  BrowserHost.mount(Counter, {}, document.getElementById("app")!).pipe(
    Layer.provide(Save.layer),
    Layer.provide(CountQuery.layer),
  ),
));
