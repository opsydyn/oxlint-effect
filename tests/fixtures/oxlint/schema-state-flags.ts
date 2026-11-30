import { Schema } from "effect";
import * as S from "effect/Schema";

export const InvalidDialog = Schema.Struct({ open: Schema.Boolean, asking: Schema.Boolean });
export const InvalidUpload = S.Struct({ pending: S.Boolean, complete: S.Boolean });

export const Preferences = Schema.Struct({ open: Schema.Boolean, notifications: Schema.Boolean });
export const Labels = Schema.Struct({ open: Schema.Boolean, asking: Schema.String });
export const Dialog = Schema.Union([
  Schema.TaggedStruct("Closed", {}),
  Schema.TaggedStruct("Editing", { draft: Schema.String }),
  Schema.TaggedStruct("ConfirmingDiscard", { draft: Schema.String }),
]);
export const withUnrelatedSchema = (Schema: typeof S) =>
  Schema.Struct({ open: Schema.Boolean, asking: Schema.Boolean });
