import { Effect, Schema } from "effect";
import { OrderId } from "../../integrity.good";
import { submit } from "./domain/submit.good";
import { save } from "./infrastructure/store";
import type { SubmitBody } from "./transport/body";

const Body = Schema.Struct({ order_id: OrderId });
export const handle = (input: SubmitBody) =>
  Effect.flatMap(Schema.decodeUnknownEffect(Body)(input), body => submit(body.order_id, save));
