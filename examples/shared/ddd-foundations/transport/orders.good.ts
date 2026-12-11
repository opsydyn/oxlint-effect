import { Schema } from "effect";

// Outside domainPaths. Importing Schema here does not turn wire fields into domain data.
export type OrderId = string;
export interface OrderDto { readonly createdAt: number }
export const WireOrder = Schema.Struct({ id: Schema.String, createdAt: Schema.Number });
