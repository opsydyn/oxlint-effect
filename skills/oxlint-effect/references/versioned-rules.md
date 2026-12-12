# Versioned Rule Guidance

Default exports target Effect 4; published 1.x remains legacy. Select `effect3`
for Effect 3, register `linteffect` once and retain existing overrides. Preset
selection is explicit policy, not proof of types or application correctness.

For each ID below, inspect the annotated failure and passing repair in its
matching pinned consumer. Consumer group READMEs document detection variants,
known alias/import/ownership limits and intentional changes to error channels.
Do not rename symbols, add casts or suppress failures to evade a detector.
A passing control labelled as a gap is not a recommended repair.

## API Selection

### Opt-In Cause Loss In 2.3+

`linteffect/no-error-cause-loss` was introduced in 2.3.0. Explicit errorModeling,
ddd and allRules selections enable it; recommended/typeAware remain unchanged.
It checks actual value imports and inline synchronous map/recovery handlers for
returned constructors that do not visibly receive the original. Read
[cause narrowing](cause-narrowing.md) for precise forms and unknown-input limits.
Legacy uses catchAll/catchAllCause; current uses catch/catchEager/catchCause and
also mapErrorEager. This retention policy is not a mandate to attach internal
causes to public payloads or change intentional domain recovery.

### Concurrency Accuracy In 2.2+

Plugin 2.2.0 and later recalibrates no-race-without-cleanup and the
two shared/global mutation rules in both majors. Do not prescribe this behaviour
to an installed 2.1.x consumer. Race warnings require a visible resource-shaped
acquisition without ownership on its branch, not simply missing finalizers on
pure/opaque tasks. Sibling cleanup does not establish ownership.

Collection writes require visible parallel scheduling (literal concurrency > 1,
global Infinity or unbounded); omission/one are clean and opaque budgets remain
unknown. Both majors use lexical state ownership, including const containers;
function-local state is not global. Unexecuted callback writes are excluded.

Only these three rules add value-import binding resolution: named Effect aliases,
package/subpath namespace imports and named subpath operations, including direct,
curried and terminal pipe forms. Shadowed/type-only bindings are excluded.
CommonJS, computed members, re-exports and stored aliases/bodies are not resolved.
Preserve race success/failure semantics and resource ownership; do not manufacture
dummy finalizers or suppress an unrelated warning. See each major's
`src/concurrency-accuracy.bad.ts`, `.good.ts` and `.contracts.ts` consumer files.

### Published 2.1 Policy

In plugin 2.1+, both recommended presets allow Effect.fn generators, explicit Effect/Layer
contracts and named Effect aliases. Their three historical bans remain opt-in
in effectComposition/allRules; they are style preferences, not correctness rules.
Preserve meaningful public contracts and use named Effect.fn for tracing. A
throwing body still needs Effect.fail/try/tryPromise rather than a suppressed rule.

Collection concurrency is sequential when omitted. no-unbounded-effect-all and
no-unbounded-concurrent-retry now require visible unbounded/Infinity budgets,
not merely missing options. Plugin 2.0.x retains its older bans and option-presence
policy; check the installed version before prescribing these changes.
An unresolved budget or later opaque spread remains
unknown, not proved bounded. Do not add ceremonial options to safe sequential work.

Current Context.Service replaces legacy Context.Tag/Effect.Service construction
where the actual consumer contract supports it. Current broad recovery uses
Effect.catch/catchEager; legacy catchAll remains legacy policy. Legacy Effect.catch
has discriminator/options arguments and is not equivalent to current broad catch.
Current Result replaces applicable legacy Either patterns. Current schema data
construction is schema .make, not the AST-level Schema.make function. Use actual
schema codec signatures, not a search-and-replace migration.

Keep mapping callbacks pure. Returning `Effect.fail` from `map`, or returning an
Effect from `gen`, succeeds with a nested Effect value: use an Effect-returning
`flatMap` or `yield* Effect.fail(taggedError)` instead. Current `mapEager` and
`flatMapEager` callbacks are checked too; a pending source defers execution, while
an already resolved source can invoke the callback during construction.

Current atoms are native effect/reactivity; legacy atom adapters require matching
Effect 3 peers. Atom effects must execute with registry provision; registry actions
must retain their deferred owner. Explicitly preserve mounted lifetime and cleanup.
Observer callbacks, expected absence, typed failures, defects and interruption
are distinct contracts. Do not turn an observer into recovery or fabricate success
as a generic repair. Type-aware engine opt-in does not type-enable custom JS rules.

## reactAndRuntimeBoundaries

Use `reactAndRuntimeBoundaries` or `reactAndRuntimeBoundariesRules`; legacy uses `effect3.reactAndRuntimeBoundaries`
or `effect3.reactAndRuntimeBoundariesRules`. The following controls are version-selected:

- `linteffect/no-react-state`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/reactAndRuntimeBoundaries/no-react-state.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/reactAndRuntimeBoundaries/react-state.good.ts).
- `linteffect/no-runtime-runfork`: legacy-only: [failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/reactAndRuntimeBoundaries/no-runtime-runfork.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/reactAndRuntimeBoundaries/runtime-ownership.good.ts).
- `linteffect/no-run-effect-outside-boundary`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/recovery-runtime/runners.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/recovery-runtime/valid.ts).
- `linteffect/no-or-die-outside-boundary`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/reactAndRuntimeBoundaries/no-or-die-outside-boundary.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/reactAndRuntimeBoundaries/typed-failure.good.ts).
- `linteffect/prevent-dynamic-imports`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/reactAndRuntimeBoundaries/prevent-dynamic-imports.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/reactAndRuntimeBoundaries/static-loading.good.ts).
- `linteffect/no-render-side-effects`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/reactAndRuntimeBoundaries/no-render-side-effects.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/reactAndRuntimeBoundaries/render-action.good.ts).
- `linteffect/no-inline-runtime-provide`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/reactAndRuntimeBoundaries/no-inline-runtime-provide.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/reactAndRuntimeBoundaries/runtime-boundary.good.ts).

## effectComposition

Use `effectComposition` or `effectCompositionRules`; legacy uses `effect3.effectComposition`
or `effect3.effectCompositionRules`. The following controls are version-selected:

- `linteffect/no-effect-as`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-as.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-as.good.ts).
- `linteffect/no-effect-do`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-do.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-do.good.ts).
- `linteffect/no-effect-bind`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-bind.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-bind.good.ts).
- `linteffect/no-effect-async`: legacy-only: [failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/effectComposition/no-effect-async.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/effectComposition/no-effect-async.good.ts).
- `linteffect/no-effect-ignore`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-ignore.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-ignore.good.ts).
- `linteffect/no-effect-never`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-never.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-never.good.ts).
- `linteffect/no-effect-fn-generator`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-fn-generator.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-fn-generator.good.ts).
- `linteffect/no-nested-effect-gen`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-nested-effect-gen.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-nested-effect-gen.good.ts).
- `linteffect/no-yield-without-star-in-effect-gen`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-yield-without-star-in-effect-gen.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-yield-without-star-in-effect-gen.good.ts).
- `linteffect/no-async-effect-combinator-callback`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-async-effect-combinator-callback.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-async-effect-combinator-callback.good.ts).
- `linteffect/no-throw-in-effect-logic`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-throw-in-effect-logic.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-throw-in-effect-logic.good.ts).
- `linteffect/no-try-catch-in-effect-logic`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-try-catch-in-effect-logic.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-try-catch-in-effect-logic.good.ts).
- `linteffect/no-promise-api-in-effect-logic`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-promise-api-in-effect-logic.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-promise-api-in-effect-logic.good.ts).
- `linteffect/no-swallowed-catch-all`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-swallowed-catch-all.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-swallowed-catch-all.good.ts).
- `linteffect/no-manual-effect-channels`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-manual-effect-channels.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-manual-effect-channels.good.ts).
- `linteffect/no-effect-type-alias`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-type-alias.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-effect-type-alias.good.ts).
- `linteffect/no-public-generic-effect-error`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-public-generic-effect-error.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectComposition/no-public-generic-effect-error.good.ts).

## concurrencySafety

Use `concurrencySafety` or `concurrencySafetyRules`; legacy uses `effect3.concurrencySafety`
or `effect3.concurrencySafetyRules`. The following controls are version-selected:

- `linteffect/no-unbounded-effect-all`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-unbounded-effect-all.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-unbounded-effect-all.good.ts).
- `linteffect/no-fire-and-forget-fork`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-fire-and-forget-fork.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-fire-and-forget-fork.good.ts).
- `linteffect/no-fork-in-loop`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-fork-in-loop.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-fork-in-loop.good.ts).
- `linteffect/no-race-without-cleanup`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-race-without-cleanup.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-race-without-cleanup.good.ts).
- `linteffect/no-unobserved-fiber`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-unobserved-fiber.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-unobserved-fiber.good.ts).
- `linteffect/no-unbounded-concurrent-retry`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-unbounded-concurrent-retry.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-unbounded-concurrent-retry.good.ts).
- `linteffect/no-blocking-call-in-effect`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-blocking-call-in-effect.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-blocking-call-in-effect.good.ts).
- `linteffect/no-promise-concurrency-in-effect`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-promise-concurrency-in-effect.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-promise-concurrency-in-effect.good.ts).
- `linteffect/no-shared-mutable-state-across-fibers`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-shared-mutable-state-across-fibers.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-shared-mutable-state-across-fibers.good.ts).
- `linteffect/no-timeout-with-noninterruptible-promise`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-timeout-with-noninterruptible-promise.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-timeout-with-noninterruptible-promise.good.ts).
- `linteffect/no-uninterruptible-concurrent-region`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-uninterruptible-concurrent-region.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-uninterruptible-concurrent-region.good.ts).
- `linteffect/no-unbounded-queue-or-pubsub`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-unbounded-queue-or-pubsub.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-unbounded-queue-or-pubsub.good.ts).
- `linteffect/no-global-mutable-concurrency-state`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-global-mutable-concurrency-state.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-global-mutable-concurrency-state.good.ts).
- `linteffect/no-manual-deferred-coordination`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-manual-deferred-coordination.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-manual-deferred-coordination.good.ts).
- `linteffect/no-yield-with-held-semaphore-permit`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-yield-with-held-semaphore-permit.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-yield-with-held-semaphore-permit.good.ts).
- `linteffect/no-yield-with-held-mutable-ref`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-yield-with-held-mutable-ref.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-yield-with-held-mutable-ref.good.ts).
- `linteffect/no-unscoped-background-fiber`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-unscoped-background-fiber.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-unscoped-background-fiber.good.ts).
- `linteffect/no-acquire-without-scoped-release`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-acquire-without-scoped-release.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/concurrencySafety/no-acquire-without-scoped-release.good.ts).

## resourceLifetime

Use `resourceLifetime` or `resourceLifetimeRules`; legacy uses `effect3.resourceLifetime`
or `effect3.resourceLifetimeRules`. The following controls are version-selected:

- `linteffect/no-manual-resource-close`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-manual-resource-close.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-manual-resource-close.good.ts).
- `linteffect/no-unbound-scope`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-unbound-scope.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-unbound-scope.good.ts).
- `linteffect/no-resource-succeed-escape`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-resource-succeed-escape.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-resource-succeed-escape.good.ts).
- `linteffect/no-resource-without-acquire-release`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-resource-without-acquire-release.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-resource-without-acquire-release.good.ts).
- `linteffect/no-request-scoped-long-lived-resource`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-request-scoped-long-lived-resource.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-request-scoped-long-lived-resource.good.ts).
- `linteffect/no-global-resource-singleton`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-global-resource-singleton.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-global-resource-singleton.good.ts).
- `linteffect/no-nested-acquire-release`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-nested-acquire-release.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-nested-acquire-release.good.ts).
- `linteffect/no-missing-layer-provision-at-run`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-missing-layer-provision-at-run.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-missing-layer-provision-at-run.good.ts).
- `linteffect/no-run-with-open-resource`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-run-with-open-resource.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/resourceLifetime/no-run-with-open-resource.good.ts).

## pipelineShapeAndSequencing

Use `pipelineShapeAndSequencing` or `pipelineShapeAndSequencingRules`; legacy uses `effect3.pipelineShapeAndSequencing`
or `effect3.pipelineShapeAndSequencingRules`. The following controls are version-selected:

- `linteffect/no-nested-effect-call`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/deep-effect.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/deep-effect.good.ts).
- `linteffect/no-effect-ladder`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/deep-effect.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/deep-effect.good.ts).
- `linteffect/no-flatmap-ladder`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-flatmap-ladder.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-flatmap-ladder.good.ts).
- `linteffect/no-pipe-ladder`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-pipe-ladder.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-pipe-ladder.good.ts).
- `linteffect/no-call-tower`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-call-tower.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-call-tower.good.ts).
- `linteffect/no-effect-orElse-ladder`: legacy-only: [failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/pipelineShapeAndSequencing/no-effect-orElse-ladder.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/pipelineShapeAndSequencing/terminal-recovery.good.ts).
- `linteffect/no-effect-wrapper-alias`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-effect-wrapper-alias.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-effect-wrapper-alias.good.ts).
- `linteffect/warn-effect-sync-wrapper`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/warn-effect-sync-wrapper.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/warn-effect-sync-wrapper.good.ts).
- `linteffect/no-effect-side-effect-wrapper`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-effect-side-effect-wrapper.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-effect-side-effect-wrapper.good.ts).
- `linteffect/no-effect-all-step-sequencing`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-effect-all-step-sequencing.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-effect-all-step-sequencing.good.ts).
- `linteffect/no-effect-succeed-variable`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-effect-succeed-variable.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pipelineShapeAndSequencing/no-effect-succeed-variable.good.ts).

## branchingAndLocalControlFlow

Use `branchingAndLocalControlFlow` or `branchingAndLocalControlFlowRules`; legacy uses `effect3.branchingAndLocalControlFlow`
or `effect3.branchingAndLocalControlFlowRules`. The following controls are version-selected:

- `linteffect/no-if-statement`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/no-if-statement.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/branching.good.ts).
- `linteffect/no-switch-statement`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/no-switch-statement.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/branching.good.ts).
- `linteffect/no-ternary`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/no-ternary.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/branching.good.ts).
- `linteffect/no-try-catch`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/no-try-catch.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/wrappers.good.ts).
- `linteffect/no-arrow-ladder`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/no-arrow-ladder.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/wrappers.good.ts).
- `linteffect/no-iife-wrapper`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/no-iife-wrapper.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/wrappers.good.ts).
- `linteffect/no-return-in-arrow`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/no-return-in-arrow.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/callbacks.good.ts).
- `linteffect/no-return-in-callback`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/no-return-in-callback.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/callbacks.good.ts).
- `linteffect/no-return-null`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/no-return-null.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/absence.good.ts).
- `linteffect/no-branch-in-object`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/no-branch-in-object.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/branchingAndLocalControlFlow/object-selection.good.ts).

## optionMatchAndDataNormalization

Use `optionMatchAndDataNormalization` or `optionMatchAndDataNormalizationRules`; legacy uses `effect3.optionMatchAndDataNormalization`
or `effect3.optionMatchAndDataNormalizationRules`. The following controls are version-selected:

- `linteffect/no-option-as`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-option-as.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-option-as.good.ts).
- `linteffect/no-match-void-branch`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-match-void-branch.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-match-void-branch.good.ts).
- `linteffect/no-match-effect-branch`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-match-effect-branch.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-match-effect-branch.good.ts).
- `linteffect/no-model-overlay-cast`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-model-overlay-cast.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-model-overlay-cast.good.ts).
- `linteffect/no-unknown-boolean-coercion-helper`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-unknown-boolean-coercion-helper.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-unknown-boolean-coercion-helper.good.ts).
- `linteffect/no-fromnullable-nullish-coalesce`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-fromnullable-nullish-coalesce.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-fromnullable-nullish-coalesce.good.ts).
- `linteffect/no-option-boolean-normalization`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-option-boolean-normalization.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-option-boolean-normalization.good.ts).
- `linteffect/no-string-sentinel-return`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-string-sentinel-return.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-string-sentinel-return.good.ts).
- `linteffect/no-string-sentinel-const`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-string-sentinel-const.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/optionMatchAndDataNormalization/no-string-sentinel-const.good.ts).

## atomStateAndPlatformBoundaries

Use `atomStateAndPlatformBoundaries` or `atomStateAndPlatformBoundariesRules`; legacy uses `effect3.atomStateAndPlatformBoundaries`
or `effect3.atomStateAndPlatformBoundariesRules`. The following controls are version-selected:

- `linteffect/no-effect-sync-console`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/atomStateAndPlatformBoundaries/no-effect-sync-console.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/atomStateAndPlatformBoundaries/logging.good.ts).
- `linteffect/no-atom-registry-effect-sync`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/atomStateAndPlatformBoundaries/no-atom-registry-effect-sync.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/atomStateAndPlatformBoundaries/registry-actions.good.ts).
- `linteffect/no-family-collection-read`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/atomStateAndPlatformBoundaries/no-family-collection-read.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/atomStateAndPlatformBoundaries/keyed-family.good.ts).
- `linteffect/no-naked-object-state-update`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/atomStateAndPlatformBoundaries/no-naked-object-state-update.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/atomStateAndPlatformBoundaries/state-rebuild.good.ts).
- `linteffect/no-wrapgraphql-catchall`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/atomStateAndPlatformBoundaries/no-wrapgraphql-catchall.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/atomStateAndPlatformBoundaries/envelope-mapping.good.ts).

## domainModeling

Use `domainModeling` or `domainModelingRules`; legacy uses `effect3.domainModeling`
or `effect3.domainModelingRules`. The following controls are version-selected:

- `linteffect/no-raw-domain-id-alias`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-domain-id-alias.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-domain-id-alias.good.ts).
- `linteffect/no-boolean-domain-flag`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-boolean-domain-flag.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-boolean-domain-flag.good.ts).
- `linteffect/no-magic-domain-string`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-magic-domain-string.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-magic-domain-string.good.ts).
- `linteffect/no-raw-domain-primitive-params`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-domain-primitive-params.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-domain-primitive-params.good.ts).
- `linteffect/no-raw-time-domain-field`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-time-domain-field.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-time-domain-field.good.ts).
- `linteffect/no-overloaded-options-object`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-overloaded-options-object.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-overloaded-options-object.good.ts).
- `linteffect/no-domain-logic-in-conditional`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-domain-logic-in-conditional.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-domain-logic-in-conditional.good.ts).
- `linteffect/no-implicit-state-machine-object`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-implicit-state-machine-object.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-implicit-state-machine-object.good.ts).
- `linteffect/no-adhoc-domain-error`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-adhoc-domain-error.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-adhoc-domain-error.good.ts).
- `linteffect/no-domain-meaning-by-folder-only`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-domain-meaning-by-folder-only.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-domain-meaning-by-folder-only.good.ts).
- `linteffect/no-new-date-in-domain-logic`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-new-date-in-domain-logic.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-new-date-in-domain-logic.good.ts).

## errorModeling

Use `errorModeling` or `errorModelingRules`; legacy uses `effect3.errorModeling`
or `effect3.errorModelingRules`. The following controls are version-selected:

- `linteffect/no-error-as-public-effect-error`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-error-as-public-effect-error.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-error-as-public-effect-error.good.ts).
- `linteffect/no-unknown-public-error-channel`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-unknown-public-error-channel.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-unknown-public-error-channel.good.ts).
- `linteffect/no-mixed-effect-error-shapes`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-mixed-effect-error-shapes.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-mixed-effect-error-shapes.good.ts).
- `linteffect/no-expected-state-as-error`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-expected-state-as-error.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-expected-state-as-error.good.ts).
- `linteffect/no-early-catchall-null`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/recovery-runtime/fallback.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/recovery-runtime/valid.ts).
- `linteffect/no-empty-error-tag`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-empty-error-tag.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-empty-error-tag.good.ts).
- `linteffect/no-exception-domain-error`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-exception-domain-error.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-exception-domain-error.good.ts).
- `linteffect/no-effect-fail-error-message`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/failures.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/valid.ts).
- `linteffect/no-catchall-generic-rethrow`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/recovery-runtime/rethrow.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/recovery-runtime/valid.ts).
- `linteffect/no-log-only-error-handling`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-log-only-error-handling.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-log-only-error-handling.good.ts).

## ddd

Use `ddd` or `dddRules`; legacy uses `effect3.ddd`
or `effect3.dddRules`. The following controls are version-selected:

- `linteffect/no-raw-domain-id-alias`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-domain-id-alias.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-domain-id-alias.good.ts).
- `linteffect/no-boolean-domain-flag`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-boolean-domain-flag.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-boolean-domain-flag.good.ts).
- `linteffect/no-magic-domain-string`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-magic-domain-string.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-magic-domain-string.good.ts).
- `linteffect/no-raw-domain-primitive-params`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-domain-primitive-params.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-domain-primitive-params.good.ts).
- `linteffect/no-raw-time-domain-field`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-time-domain-field.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-raw-time-domain-field.good.ts).
- `linteffect/no-overloaded-options-object`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-overloaded-options-object.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-overloaded-options-object.good.ts).
- `linteffect/no-domain-logic-in-conditional`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-domain-logic-in-conditional.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-domain-logic-in-conditional.good.ts).
- `linteffect/no-implicit-state-machine-object`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-implicit-state-machine-object.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-implicit-state-machine-object.good.ts).
- `linteffect/no-adhoc-domain-error`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-adhoc-domain-error.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-adhoc-domain-error.good.ts).
- `linteffect/no-domain-meaning-by-folder-only`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-domain-meaning-by-folder-only.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-domain-meaning-by-folder-only.good.ts).
- `linteffect/no-new-date-in-domain-logic`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-new-date-in-domain-logic.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/domainModeling/no-new-date-in-domain-logic.good.ts).
- `linteffect/no-error-as-public-effect-error`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-error-as-public-effect-error.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-error-as-public-effect-error.good.ts).
- `linteffect/no-unknown-public-error-channel`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-unknown-public-error-channel.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-unknown-public-error-channel.good.ts).
- `linteffect/no-mixed-effect-error-shapes`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-mixed-effect-error-shapes.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-mixed-effect-error-shapes.good.ts).
- `linteffect/no-expected-state-as-error`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-expected-state-as-error.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-expected-state-as-error.good.ts).
- `linteffect/no-early-catchall-null`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/recovery-runtime/fallback.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/recovery-runtime/valid.ts).
- `linteffect/no-empty-error-tag`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-empty-error-tag.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-empty-error-tag.good.ts).
- `linteffect/no-exception-domain-error`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-exception-domain-error.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-exception-domain-error.good.ts).
- `linteffect/no-effect-fail-error-message`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/failures.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/valid.ts).
- `linteffect/no-catchall-generic-rethrow`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/recovery-runtime/rethrow.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/recovery-runtime/valid.ts).
- `linteffect/no-log-only-error-handling`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-log-only-error-handling.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/errorModeling/no-log-only-error-handling.good.ts).

## dddStrict

Use `dddStrict` or `dddStrictRules` for Effect 4; legacy uses
`effect3.dddStrict` or `effect3.dddStrictRules`. The preset includes `ddd`
plus three checks each for [domain integrity](domain-modeling.md#strict-integrity),
[states](domain-decisions.md#strict-state-modeling),
[aggregates](domain-modeling.md#aggregate-integrity),
[bounded contexts](domain-modeling.md#bounded-contexts),
[pure decisions](domain-modeling.md#pure-decisions),
[error contracts](domain-modeling.md#error-contracts),
[commands and events](domain-modeling.md#commands-and-events) and
[boundary validation](domain-modeling.md#boundary-validation).
See the [current examples](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/dddStrict)
and [legacy examples](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/dddStrict).

## effectFlow

Use `effectFlow` or `effectFlowRules`; legacy uses `effect3.effectFlow`
or `effect3.effectFlowRules`. The following controls are version-selected:

- `linteffect/no-piped-yield-in-gen`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectFlow/no-piped-yield-in-gen.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectFlow/no-piped-yield-in-gen.good.ts).
- `linteffect/no-gen-for-mapping`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectFlow/no-gen-for-mapping.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectFlow/no-gen-for-mapping.good.ts).
- `linteffect/prefer-gen-for-workflow`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectFlow/prefer-gen-for-workflow.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectFlow/prefer-gen-for-workflow.good.ts).
- `linteffect/no-business-logic-in-pipe`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectFlow/no-business-logic-in-pipe.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/effectFlow/no-business-logic-in-pipe.good.ts).

## pureTransformation

Use `pureTransformation` or `pureTransformationRules`; legacy uses `effect3.pureTransformation`
or `effect3.pureTransformationRules`. The following controls are version-selected:

- `linteffect/no-large-anonymous-flow`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pureTransformation/no-large-anonymous-flow.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pureTransformation/no-large-anonymous-flow.good.ts).
- `linteffect/no-effect-in-flow`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pureTransformation/no-effect-in-flow.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pureTransformation/no-effect-in-flow.good.ts).
- `linteffect/prefer-named-flow`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pureTransformation/prefer-named-flow.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pureTransformation/prefer-named-flow.good.ts).
- `linteffect/prefer-flow-for-pure-pipeline`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pureTransformation/prefer-flow-for-pure-pipeline.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/pureTransformation/prefer-flow-for-pure-pipeline.good.ts).

## behaviorDecoration

Use `behaviorDecoration` or `behaviorDecorationRules`; legacy uses `effect3.behaviorDecoration`
or `effect3.behaviorDecorationRules`. The following controls are version-selected:

- `linteffect/prefer-pipe-for-behavior`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/behaviorDecoration/prefer-pipe-for-behavior.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/behaviorDecoration/prefer-pipe-for-behavior.good.ts).
- `linteffect/prefer-decorated-effect-before-gen`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/behaviorDecoration/prefer-decorated-effect-before-gen.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/behaviorDecoration/prefer-decorated-effect-before-gen.good.ts).
- `linteffect/no-workflow-in-behavior-pipe`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/behaviorDecoration/no-workflow-in-behavior-pipe.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/behaviorDecoration/no-workflow-in-behavior-pipe.good.ts).

## styleSeparation

Use `styleSeparation` or `styleSeparationRules`; legacy uses `effect3.styleSeparation`
or `effect3.styleSeparationRules`. The following controls are version-selected:

- `linteffect/no-mixed-pillar-function`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/styleSeparation/no-mixed-pillar-function.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/styleSeparation/no-mixed-pillar-function.good.ts).
- `linteffect/no-clever-effect-expression`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/styleSeparation/no-clever-effect-expression.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/styleSeparation/no-clever-effect-expression.good.ts).
- `linteffect/prefer-extracted-concept`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/styleSeparation/prefer-extracted-concept.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/styleSeparation/prefer-extracted-concept.good.ts).

## serviceAndLayerArchitecture

Use `serviceAndLayerArchitecture` or `serviceAndLayerArchitectureRules`; legacy uses `effect3.serviceAndLayerArchitecture`
or `effect3.serviceAndLayerArchitectureRules`. The following controls are version-selected:

- `linteffect/prefer-effect-service`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/prefer-effect-service.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/prefer-effect-service.good.ts).
- `linteffect/no-layer-provide-in-service-definition`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-layer-provide-in-service-definition.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-layer-provide-in-service-definition.good.ts).
- `linteffect/require-service-accessors`: legacy-only: [failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/serviceAndLayerArchitecture/require-service-accessors.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/serviceAndLayerArchitecture/require-service-accessors.good.ts).
- `linteffect/require-service-dependencies`: legacy-only: [failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/serviceAndLayerArchitecture/require-service-dependencies.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect3-consumer/src/qualification/serviceAndLayerArchitecture/require-service-dependencies.good.ts).
- `linteffect/no-namespace-effect-import`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-namespace-effect-import.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-namespace-effect-import.good.ts).
- `linteffect/no-manual-service-object-export`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-manual-service-object-export.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-manual-service-object-export.good.ts).
- `linteffect/no-layer-merge-in-request-handler`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-layer-merge-in-request-handler.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-layer-merge-in-request-handler.good.ts).
- `linteffect/no-service-method-returning-promise`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-service-method-returning-promise.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-service-method-returning-promise.good.ts).
- `linteffect/prefer-layer-pipe`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/prefer-layer-pipe.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/prefer-layer-pipe.good.ts).
- `linteffect/no-inline-layer-provide-in-program`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-inline-layer-provide-in-program.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-inline-layer-provide-in-program.good.ts).
- `linteffect/prefer-layer-mergeall-for-infrastructure`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/prefer-layer-mergeall-for-infrastructure.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/prefer-layer-mergeall-for-infrastructure.good.ts).
- `linteffect/no-service-layer-scatter`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-service-layer-scatter.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/serviceAndLayerArchitecture/no-service-layer-scatter.good.ts).

## platformAndBoundaryHygiene

Use `platformAndBoundaryHygiene` or `platformAndBoundaryHygieneRules`; legacy uses `effect3.platformAndBoundaryHygiene`
or `effect3.platformAndBoundaryHygieneRules`. The following controls are version-selected:

- `linteffect/no-hidden-effect-execution`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-hidden-effect-execution.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-hidden-effect-execution.good.ts).
- `linteffect/no-boundary-try-catch-without-effect-map`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/server/no-boundary-try-catch-without-effect-map.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/server/no-boundary-try-catch-without-effect-map.good.ts).
- `linteffect/no-node-fs-in-effect-code`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-node-fs-in-effect-code.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-node-fs-in-effect-code.good.ts).
- `linteffect/no-json-parse-without-schema`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-json-parse-without-schema.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-json-parse-without-schema.good.ts).
- `linteffect/no-date-now-in-effect`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-date-now-in-effect.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-date-now-in-effect.good.ts).
- `linteffect/no-node-platform-in-shared-code`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-node-platform-in-shared-code.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-node-platform-in-shared-code.good.ts).
- `linteffect/no-process-env-direct-read`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-process-env-direct-read.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene/no-process-env-direct-read.good.ts).

## testingObservabilityAndQa

Use `testingObservabilityAndQa` or `testingObservabilityAndQaRules`; legacy uses `effect3.testingObservabilityAndQa`
or `effect3.testingObservabilityAndQaRules`. The following controls are version-selected:

- `linteffect/no-console-in-effect-flow`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/no-console-in-effect-flow.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/no-console-in-effect-flow.good.ts).
- `linteffect/no-effect-log-without-structured-context`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/no-effect-log-without-structured-context.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/no-effect-log-without-structured-context.good.ts).
- `linteffect/require-span-on-public-service-method`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/require-span-on-public-service-method.bad.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/require-span-on-public-service-method.good.ts).
- `linteffect/no-runpromise-in-non-async-test-body`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/no-runpromise-in-non-async-test-body.bad.test.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/no-runpromise-in-non-async-test-body.good.test.ts).
- `linteffect/require-effect-flip-for-error-test`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/require-effect-flip-for-error-test.bad.test.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/require-effect-flip-for-error-test.good.test.ts).
- `linteffect/no-test-mock-layer-when-default-available`: [current failure](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/no-test-mock-layer-when-default-available.bad.test.ts), [repair](https://github.com/opsydyn/oxlint-effect/tree/main/examples/effect4-consumer/src/qualification/testingObservabilityAndQa/no-test-mock-layer-when-default-available.good.test.ts).
