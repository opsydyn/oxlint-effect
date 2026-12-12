import { Effect } from "effect";

export interface Facts {
  readonly at: number;
  readonly expires: number;
  readonly reference: string;
  readonly fee: number;
}

export const approve = (facts: Facts) => facts.at < facts.expires
  ? Effect.succeed({ reference: facts.reference, fee: facts.fee })
  : Effect.fail({ _tag: "Expired" } as const);
