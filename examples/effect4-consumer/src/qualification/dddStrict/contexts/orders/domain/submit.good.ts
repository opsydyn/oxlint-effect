import { Effect } from "effect";
import { shippingFee } from "../../billing/public";
import type { OrderId } from "../../../integrity.good";

type Receipt = { readonly id: OrderId; readonly shipping: number };
type Save = (id: OrderId, shipping: number) => Effect.Effect<Receipt>;

export const submit = (id: OrderId, save: Save) =>
  Effect.flatMap(shippingFee, fee => save(id, fee));
