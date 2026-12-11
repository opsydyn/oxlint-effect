import { Data, Effect } from "effect";
import type { OrderId } from "./integrity.good";

export class AlreadyApproved extends Data.TaggedError("AlreadyApproved")<{
  readonly id: OrderId;
}> {}

type State = { readonly _tag: "Pending" } | { readonly _tag: "Approved" };

/** @aggregate */
export class Order {
  private constructor(readonly id: OrderId, readonly state: State) {}

  static open(id: OrderId) { return new Order(id, { _tag: "Pending" }); }

  approve(): Effect.Effect<Order, AlreadyApproved> {
    if (this.state._tag === "Approved") return Effect.fail(new AlreadyApproved({ id: this.id }));
    return Effect.succeed(new Order(this.id, { _tag: "Approved" }));
  }
}

// A view adds a label, without overriding state.
export const display = (order: Order) => ({ ...order, label: `Order ${order.id}` });

// A draft is deliberately editable. It is not the aggregate.
export class Draft {
  private _note = "";
  set note(next: string) { this._note = next; }
}
export function edit(draft: Draft, note: string) { draft.note = note; }
