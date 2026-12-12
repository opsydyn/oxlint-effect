import { Effect, Ref, Schema } from "effect";

/** @command */
export interface Submit {
  readonly mode: "Preview" | "Commit";
  readonly verified: boolean;
}

/** @domainEvent */
export const Submitted = Schema.TaggedStruct("Submitted", { order: Schema.String });
export type Submitted = typeof Submitted.Type;

/** @command */
export const record = (count: Ref.Ref<number>, order: string) =>
  Effect.as(Ref.update(count, n => n + 1), Submitted.make({ order }));

/** @query */
export const summary = (count: Ref.Ref<number>) => Ref.get(count);
