import { Schema } from "effect";

export const Item = Schema.Struct({ label: Schema.String });
export type Item = typeof Item.Type;

export const load = Schema.decodeUnknownEffect(Item);
export const parse = Schema.decodeUnknownEffect(Schema.fromJsonString(Item));

// A synchronous decoder factory is not itself an execution.
export const decodeSync = Schema.decodeUnknownSync(Item);
