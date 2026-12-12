import type { Item } from "./validation.good";

declare const raw: unknown;
// @ts-expect-error An unknown payload is not an Item.
const unchecked: Item = raw;
// @ts-expect-error The decoded label cannot be numeric.
const invalid: Item = { label: 42 };
void [unchecked, invalid];
