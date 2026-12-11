import { Effect } from "effect";
import { standard } from "./internal/rates";

export const shippingFee = Effect.succeed(standard.cents);
