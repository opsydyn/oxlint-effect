// EXPECT: linteffect/no-cross-context-internal-import
import { standard as rate } from "../../billing/internal/rates";
// EXPECT: linteffect/no-cross-context-internal-import
export type { Rate } from "../../billing/internal/rates";
// EXPECT: linteffect/no-infrastructure-in-domain
import { save } from "../infrastructure/store";
// EXPECT: linteffect/no-infrastructure-in-domain
export * from "../infrastructure/store";
// EXPECT: linteffect/no-transport-model-in-domain
import type { SubmitBody as Input } from "../transport/body";
// EXPECT: linteffect/no-transport-model-in-domain
export type Payload = import("../transport/body").SubmitBody;

import { Effect } from "effect";
import { OrderId } from "../../../integrity.good";

export const submit = (input: Input) => Effect.suspend(() =>
  save(OrderId.make(input.order_id), rate.cents));
