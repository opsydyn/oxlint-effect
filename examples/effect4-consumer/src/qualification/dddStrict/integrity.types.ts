import { CustomerId, identify, makeOrder, type OrderId } from "./integrity.good";

const id: OrderId = identify(makeOrder("order-1"));
// @ts-expect-error A validated order ID cannot be replaced by raw text.
identify("order-1");
// @ts-expect-error Customer and order IDs have distinct brands.
identify(CustomerId.make("customer-1"));
void id;
