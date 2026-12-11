// Import-free model. With domainPaths: ["**/domain/**"], each rule fires once.
// linteffect/no-raw-domain-id-alias
export type OrderId = string;
// linteffect/no-raw-time-domain-field
export interface Order { createdAt: number }
// linteffect/no-boolean-domain-flag
export const place = (shouldNotify: boolean) => shouldNotify;
// linteffect/no-magic-domain-string
export const approved = (status: string) => status === "approved";
// linteffect/no-raw-domain-primitive-params
export const charge = (userId: string, orderId: string, amount: number) => [userId, orderId, amount];
// linteffect/no-overloaded-options-object
export const configure = (options: object) => options;
// linteffect/no-domain-logic-in-conditional
export const eligible = (order: { balance: number; amount: number; stock: number }) =>
  order.balance >= order.amount && order.amount > 0 && order.stock > 0;
// linteffect/no-implicit-state-machine-object
export const impossible = (order: { approved: boolean; rejected: boolean }) => order.approved && order.rejected;
// linteffect/no-adhoc-domain-error
export function reject() { throw new Error("Rejected"); }
// linteffect/no-domain-meaning-by-folder-only
export function getAdminOrder(orderId: string) { return orderId; }
// linteffect/no-new-date-in-domain-logic
export const now = () => new Date();
