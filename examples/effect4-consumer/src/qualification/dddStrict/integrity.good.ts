import { type Brand, Effect as E, Schema as S } from "effect";

export const OrderId = S.String.check(S.isMinLength(1)).pipe(S.brand("OrderId"));
export type OrderId = typeof OrderId.Type;
export const CustomerId = S.String.pipe(S.brand("CustomerId"));
export type CustomerId = typeof CustomerId.Type;
type Quantity = number & Brand.Brand<"Quantity">;

export const Order = S.Struct({ id: OrderId, customerId: CustomerId, label: S.String });
export const Submitted = S.TaggedStruct("Submitted", { orderID: OrderId });

export const identify = (id: OrderId): OrderId => id;
export const makeOrder = (raw: string): OrderId => OrderId.make(raw);
export const load = (id: OrderId): E.Effect<OrderId> => E.succeed(id);
export const count = (amount: Quantity) => amount;

// A derived display string is intentionally unbranded. Ordinary casts are not brands.
export const display = (id: OrderId): string => `Order ${id}`;
export const label = (input: unknown) => input as string;
export const facts = S.Struct({ paid: S.Boolean, valid: S.String });
