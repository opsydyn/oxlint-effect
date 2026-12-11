export type OrderId = string & { readonly OrderId: unique symbol };
export type Order =
  | { readonly _tag: "Pending"; readonly id: OrderId }
  | { readonly _tag: "Approved"; readonly id: OrderId; readonly receipt: string };

export const approve = (order: Order, receipt: string): Order =>
  order._tag === "Pending" ? { _tag: "Approved", id: order.id, receipt } : order;
