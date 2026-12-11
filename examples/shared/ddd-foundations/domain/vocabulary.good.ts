import { Schema } from "effect";
import { Schema as S } from "effect";
import * as Fx from "effect";
import * as Model from "effect/Schema";
import { Literal as literal } from "effect/Schema";

// Literal data, not positional behavior flags.
export const states = [
  Schema.Literal(false), S.Literal(true), Fx.Schema.Literal(false),
  Model.Literal(true), literal(false),
];
export const isText = (input: unknown) => typeof input === "string";
export const isDefined = (input: unknown) => "undefined" !== typeof input;
export const pending = (order: { _tag: string }) => order._tag === "Pending";
export const notPaid = (order: { _tag: string }) => "Paid" !== order["_tag"];
