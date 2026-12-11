import { Schema } from "effect";
import { OrderId } from "./integrity.good";

type Stage = "Pending" | "Approved";

/** @aggregate */
export interface Order {
  id: OrderId;
  state: Stage;
  revision: number;
  note?: string;
  lines: string[];
}

export function bypassApproval(order: Order, patch: Partial<Order>) {
  // EXPECT: linteffect/no-direct-aggregate-mutation
  order.state = "Approved";
  // EXPECT: linteffect/no-direct-aggregate-mutation
  order.revision++;
  // EXPECT: linteffect/no-direct-aggregate-mutation
  delete order.note;
  // EXPECT: linteffect/no-direct-aggregate-mutation
  order.lines.push("extra");
  // EXPECT: linteffect/no-direct-aggregate-mutation
  Object.assign(order, patch);

  // EXPECT: linteffect/no-aggregate-state-overlay
  const approved = { ...order, state: "Approved" };
  // EXPECT: linteffect/no-aggregate-state-overlay
  const patched = { ...order, ...patch };
  // EXPECT: linteffect/no-aggregate-state-overlay
  const reset = Object.assign({}, order, { revision: 0 });
  return { approved, patched, reset };
}

const Snapshot = Schema.Struct({ id: OrderId, revision: Schema.Number });
/** @aggregate */
type Snapshot = Schema.Schema.Type<typeof Snapshot>;
export const rewind = (order: Snapshot) =>
  // EXPECT: linteffect/no-aggregate-state-overlay
  ({ ...order, revision: 0 });

/** @aggregate */
export class EditableOrder {
  state: Stage = "Pending";
  private _note = "";

  // EXPECT: linteffect/no-public-aggregate-setter
  set note(next: string) { this._note = next; }
  // EXPECT: linteffect/no-public-aggregate-setter
  setState(next: Stage) { this.state = next; }
}

const editable = new EditableOrder();
// EXPECT: linteffect/no-direct-aggregate-mutation
editable.state = "Approved";
