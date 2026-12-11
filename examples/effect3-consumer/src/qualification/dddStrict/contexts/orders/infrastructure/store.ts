import { Effect } from "effect";
import type { OrderId } from "../../../integrity.good";

export const save = (id: OrderId, shipping: number) => Effect.succeed({ id, shipping });
