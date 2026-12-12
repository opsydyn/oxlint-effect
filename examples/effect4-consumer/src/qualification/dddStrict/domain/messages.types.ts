import type { Submit, Submitted } from "./messages.good";

// @ts-expect-error A boolean does not identify the command mode.
const invalid: Submit = { mode: true, verified: true };
// @ts-expect-error A domain event requires its discriminator.
const incomplete: Submitted = { order: "A" };
void [invalid, incomplete];
