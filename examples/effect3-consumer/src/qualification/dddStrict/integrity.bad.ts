import { type Brand, Effect as E, Schema as S } from "effect";
import * as Schema from "effect/Schema";

const OrderId = S.String.pipe(S.minLength(1), S.brand("OrderId"));
type OrderId = S.Schema.Type<typeof OrderId>;
type Quantity = number & Brand.Brand<"Quantity">;

// EXPECT: linteffect/no-domain-brand-assertion
export const unsafeOrder = (raw: string) => raw as OrderId;
// EXPECT: linteffect/no-domain-brand-assertion
export const unsafeQuantity = (raw: number) => <Quantity>raw;

export const Order = S.Struct({
  // EXPECT: linteffect/no-raw-schema-domain-id
  id: S.String,
  // EXPECT: linteffect/no-raw-schema-domain-id
  customerId: Schema.Number,
  label: S.String,
});
export const Submitted = Schema.TaggedStruct("Submitted", {
  // EXPECT: linteffect/no-raw-schema-domain-id
  orderID: S.String,
});

// EXPECT: linteffect/no-primitive-domain-return
export const identify = (id: OrderId): string => id;
// EXPECT: linteffect/no-primitive-domain-return
export function makeOrder(raw: string): string { return OrderId.make(raw); }
// EXPECT: linteffect/no-primitive-domain-return
export const load = (id: OrderId): E.Effect<string> => E.succeed(id);
// EXPECT: linteffect/no-primitive-domain-return
export const count: (amount: Quantity) => number = (amount: Quantity) => amount;
