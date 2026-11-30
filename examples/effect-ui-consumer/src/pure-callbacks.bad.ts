import { UiSchema } from "@effect/ui";
import { Html as Web } from "@effect/ui/html";
import { Schema } from "effect";

const Message = UiSchema.TaggedEnum({ Clicked: {} });
const Def = Web.component({ name: "StrictCounter", model: Schema.Struct({ count: Schema.Number }), message: Message });

const clicked = Def.update("Clicked", $ => {
  // EXPECT: linteffect/no-effect-ui-io-in-pure-callbacks
  void fetch("/api/click");
  return $.model;
});

export const Counter = Def.make({
  init: () => {
    // EXPECT: linteffect/no-effect-ui-io-in-pure-callbacks
    const saved = localStorage.getItem("count");
    return { count: Number(saved ?? 0) };
  },
  update: { Clicked: clicked },
  subscriptions: () => {
    // EXPECT: linteffect/no-effect-ui-io-in-pure-callbacks
    setInterval(() => {}, 1000);
    return [];
  },
  view: (h, model) => {
    // EXPECT: linteffect/no-effect-ui-io-in-pure-callbacks
    document.title = String(model.count);
    return h.button.on("click", () => {
      // EXPECT: linteffect/no-effect-ui-io-in-pure-callbacks
      globalThis.fetch("/api/click");
      return Message.Clicked();
    }).children(String(model.count));
  },
});
