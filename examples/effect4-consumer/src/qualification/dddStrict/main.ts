import { Schema } from "effect";

// Intentional wire representation at a configured application boundary.
export const WireOrder = Schema.Struct({ id: Schema.String, customerId: Schema.Number });
const OrderId = Schema.String.pipe(Schema.brand("OrderId"));
export const encode = (id: typeof OrderId.Type): string => id;
