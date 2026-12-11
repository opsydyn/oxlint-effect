import { Order } from "./aggregates.good";
import { OrderId } from "./integrity.good";

const id = OrderId.make("order-1");
const order = Order.open(id);
// @ts-expect-error Only the owner can construct an approved order.
new Order(id, { _tag: "Approved" });
// @ts-expect-error Clients cannot rewrite aggregate state.
order.state = { _tag: "Approved" };
// @ts-expect-error No unrestricted setter is exposed.
order.setState({ _tag: "Approved" });
