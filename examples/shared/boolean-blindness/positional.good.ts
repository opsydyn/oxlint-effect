const submit = (order: string, options: { notify: boolean }) => ({ order, ...options });
export const namedOption = submit("order-1", { notify: true });

class Submission {
  constructor(readonly options: { order: string; notify: boolean }) {}
}
export const submission = new Submission({ order: "order-2", notify: false });

const notifyCustomer = false;
const legacySubmit = (order: string, notify: boolean) => submit(order, { notify });
export const namedValue = legacySubmit("order-3", notifyCustomer);
export const predicate = (count: number) => legacySubmit("order-4", count > 0);
