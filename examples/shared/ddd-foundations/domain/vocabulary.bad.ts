import { Schema } from "effect";

// linteffect/no-positional-boolean-literal: this parameter shadows the import.
export const fake = (Schema: { Literal: (notify: boolean) => void }) => Schema.Literal(false);
// linteffect/no-positional-boolean-literal: not an Effect Schema constructor.
export const other = (Literal: (notify: boolean) => void) => Literal(true);
// linteffect/no-magic-domain-string: raw status vocabulary, not a tagged union.
export const approved = (order: { status: string }) => "approved" === order.status;
// linteffect/no-magic-domain-string: a dynamic property is not a known discriminant.
export const compare = (order: Record<string, string>, _tag: string) => order[_tag] === "approved";
export const Receipt = Schema.String;
