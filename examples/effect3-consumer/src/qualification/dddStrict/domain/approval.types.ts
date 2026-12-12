import { approve } from "./approval.good";

// @ts-expect-error The caller must supply the decision time.
approve({ expires: 10, reference: "A", fee: 250 });
// @ts-expect-error The caller must supply the identity.
approve({ at: 1, expires: 10, fee: 250 });
