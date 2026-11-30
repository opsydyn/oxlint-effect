import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Context, Effect, Schema, pipe } from "effect";
import { runPromise as start } from "effect/Effect";

const Message = UiSchema.TaggedEnum({ Clicked: {} });
const Def = Html.component({ name: "RunnerCounter", model: Schema.Struct({ count: Schema.Number }), message: Message });

const clicked = Def.update("Clicked", $ => {
  // EXPECT: linteffect/no-effect-ui-runtime-escape
  void start(Effect.void);
  return $.model;
});

export const Counter = Def.make({
  init: () => {
    // EXPECT: linteffect/no-effect-ui-runtime-escape
    return Effect.runSync(Effect.succeed({ count: 0 }));
  },
  update: { Clicked: clicked },
  subscriptions: () => {
    // EXPECT: linteffect/no-effect-ui-runtime-escape
    void pipe(Effect.void, Effect.runPromiseExit);
    return [];
  },
  view: (h, model) => {
    // EXPECT: linteffect/no-effect-ui-runtime-escape
    Effect.runForkWith(Context.empty())(Effect.void);
    return h.button.on("click", () => {
      // EXPECT: linteffect/no-effect-ui-runtime-escape
      Effect.succeed(0).pipe(Effect.runSync);
      return Message.Clicked();
    }).children(String(model.count));
  },
});
