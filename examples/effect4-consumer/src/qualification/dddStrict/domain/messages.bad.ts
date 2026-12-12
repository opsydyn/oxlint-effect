import { Effect, Ref, Schema } from "effect";

/** @command */
export interface Submit {
  // EXPECT: linteffect/no-command-boolean-mode
  dryRun: boolean;
  verified: boolean;
}

/** @command */
export const ImportOrders = Schema.Struct({
  // EXPECT: linteffect/no-command-boolean-mode
  overwrite: Schema.Boolean,
});

/** @domainEvent */
// EXPECT: linteffect/no-unstructured-domain-event
export type Submitted = { order: string; at: number };

/** @domainEvent */
// EXPECT: linteffect/no-unstructured-domain-event
export const Changed = Schema.Struct({ _tag: Schema.String, order: Schema.String });

/** @command */
export const clear = (count: Ref.Ref<number>) => Ref.set(count, 0);

/** @query */
export function summary(count: Ref.Ref<number>) {
  return Effect.gen(function* () {
    // EXPECT: linteffect/no-write-in-query
    yield* Ref.update(count, n => n + 1);
    // EXPECT: linteffect/no-write-in-query
    yield* clear(count);
    return yield* Ref.get(count);
  });
}
