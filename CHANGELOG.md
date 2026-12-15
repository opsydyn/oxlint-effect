# @opsydyn/oxlint-effect

## 2.8.0

### Minor Changes

- af7e672: Add opt-in functionalStrict rules and presets for Effect 3 and 4 that also work in plain TypeScript. Check control flow, assignment, mutable collections and nested readonly declarations. Recommended defaults stay unchanged.

## 2.7.0

### Minor Changes

- 481ea41: **Strict DDD for Effect 4 and legacy Effect 3.** Opt in with `dddStrict` or
  `effect3.dddStrict`. The preset includes all 22 existing `ddd` rules plus 24
  new checks. Use `dddStrictRules` or `effect3.dddStrictRules` to compose rules
  without registering the plugin twice. No type service is required.

  - Domain integrity: `no-domain-brand-assertion`, `no-raw-schema-domain-id`, `no-primitive-domain-return`.
  - Representable states: `no-optional-state-payload`, `no-state-boolean-cluster`, `require-exhaustive-domain-match`.
  - Aggregate integrity: `no-direct-aggregate-mutation`, `no-aggregate-state-overlay`, `no-public-aggregate-setter`.
  - Bounded contexts: `no-cross-context-internal-import`, `no-infrastructure-in-domain`, `no-transport-model-in-domain`.
  - Pure decisions: `no-domain-ambient-io`, `no-domain-nondeterminism`, `no-runtime-in-domain`.
  - Error contracts: `no-untyped-service-error-channel`, `no-generic-error-union-member`, `no-domain-defect-for-expected-failure`.
  - Commands and events: `no-command-boolean-mode`, `no-unstructured-domain-event`, `no-write-in-query`.
  - Boundary validation: `no-unvalidated-domain-input`, `no-throwing-decoder-in-effect`, `no-schema-import-as-validation`.

  **Upgrading:** Both majors' `allRules` include the additions. Membership of
  `ddd`, `domainModeling`, `recommended` and `typeAware` is unchanged. The 11
  modeling checks now accept `domainPaths` for plain TypeScript. Without it,
  Effect imports count anywhere in the file. Earlier declarations and aliased
  Effect failures or public error channels may now produce findings. Shadowed
  constructors, unrelated imports, Schema boolean literals and legitimate
  `typeof` and `_tag` guards are distinguished from violations.

  See the [strict DDD guide](https://github.com/opsydyn/oxlint-effect#strict-ddd)
  for file scope, boundary exclusions, context paths and the explicit
  `@aggregate`, `@command`, `@domainEvent` and `@query` markers.

## 2.6.0

### Minor Changes

- a14d529: Add the standalone opt-in `no-positional-boolean-literal` rule. Flag bare
  `true` and `false` arguments in calls and constructors without requiring an
  Effect import. Named options and named values remain valid. Default
  and group presets are unchanged.

## 2.5.0

### Minor Changes

- 261ce8a: Complete the opt-in Effect 4 `effectUiStrict` preset with
  `no-effect-ui-eager-boundary-io`. Flag synchronous argument evaluation that
  touches host resources or starts an Effect before a recognised Command,
  Subscription, Mount, Query, or Layer can own it. Deferred callbacks and host
  bootstrap remain valid. The default presets and Effect 3 are unchanged.
  Raise the measured full bundle limit from 32 kB to 33 kB.
- 35d2068: Add `no-effect-ui-runtime-escape` to the opt-in Effect 4 `effectUiStrict`
  preset. Detect direct, context-bound and supported piped Effect runners
  inside recognised pure UI callbacks while preserving `$.run(Command)`,
  managed descriptors and host bootstrap. The recommended presets and
  Effect 3 policy are unchanged.
- bf9ed39: Add the opt-in Effect 4 `effectUiStrict` preset and rules-only companion.
  Detect direct host I/O in recognised Effect UI pure callbacks while preserving
  Command issuance, managed descriptors, Query reads, and host bootstrap. Existing
  recommended presets and legacy rule maps are unchanged. Add pinned fixtures and
  packed lint qualification, with no new runtime dependencies. Raise the measured
  runtime cap from 31 kB to 32 kB for this rule.

### Patch Changes

- 38330ae: Add service-provision guidance and paired Effect 4 and legacy Effect 3 examples.
  Distinguish ambient dependencies, intentional environment pins, dynamic overrides,
  and resource ownership. Packed runtime and type contracts show when removing a
  provision changes behaviour or requirements, and why a pin cannot extend scope.
  Uncertain cases stay review-only; no rules, presets, or runtime dependencies change.

## 2.4.0

### Minor Changes

- ed2de31: Allow `linteffect/no-implicit-state-machine-object` to check explicitly configured boolean flag pairs in Effect `Schema.Struct` declarations. For example, `schemaFlagPairs: [["open", "asking"]]` reports a dialog model whose flags can represent an impossible state. Projects opt in by setting the option on the existing rule.

## 2.3.0

### Minor Changes

- f3da996: Add no-error-cause-loss for inline error mappings that do not visibly pass the
  original into a returned constructor. The rule uses real import/parameter
  bindings, respects overwritten object properties and treats opaque inputs as
  unknown. Support current and legacy map/recovery APIs with annotated failures,
  clean controls, type checks and packed runtime contracts.

  Enable this retention policy in errorModeling, ddd and allRules only; recommended
  and its typeAware companion remain unchanged. Deliberate capture-and-erase
  boundaries should not opt into a retention contract they do not own.

  Document the measured runtime budget revision from 30 KB to 31 KB for this new
  detector, without adding dependencies or hiding secondary output. The existing
  agent corpus now demonstrates three actual opt-in diagnostics instead of a
  review-only gap.

### Patch Changes

- 9e6142b: Add anti-slop-inspired cause-narrowing guidance to the companion agent skill,
  with matched Effect 4 and legacy Effect 3 review counterexamples, repairs,
  runtime contracts and negative-type controls. Clarify cause identity, actually
  sequenced observation, typed failure boundaries and public disclosure.

  Review-only examples explicitly document gaps in existing lint coverage; this
  does not add runtime rules or change preset policy. Correct the observer guide's
  distinction between legacy tapError warnings and the current Effect 4 policy.

- 69a7f3a: Document the consumer-owned tsrs preview for built-in type-aware linting,
  including rollback and why standalone compiler checks should stay in place.
  The typeAware presets, default backend guidance, and package dependencies
  are unchanged.

## 2.2.0

### Minor Changes

- 66df23d: Improve three concurrency rules for both supported Effect majors. Race cleanup
  warnings now require visible acquisition without a local owner, rather than
  requiring dummy finalizers on pure or opaque tasks. Cleanup on another race
  branch no longer hides an unowned acquisition.

  Shared/global mutation checks distinguish explicit parallel collections from
  sequential defaults, use lexical ownership in both majors, and recognise const
  containers. These three rules resolve real Effect value imports, aliases and
  namespace/subpath forms while excluding shadowed and type-only bindings. Add
  annotated failures, clean controls and packed runtime contracts; retain existing
  rule IDs, presets and documented limits for opaque code.

## 2.1.0

### Minor Changes

- ac4835b: Allow traced Effect.fn generators and explicit Effect/Layer service contracts in
  both recommended presets and their typeAware companions. The three former bans
  remain available through explicit rules, effectComposition and allRules; their
  diagnostics now identify the opt-in style policy.

  Correct collection concurrency checks to reject visible `"unbounded"` and Infinity
  budgets instead of the sequential default. Apply the same correction to retry
  amplification checks, honour effective property order and retain opaque-value
  limits. Add annotated failures, clean controls and packed type/runtime contracts
  for both supported Effect majors. No runtime dependency or rule ID changes.

## 2.0.1

### Patch Changes

- 70997ee: Refresh documentation for the published Effect 4-first 2.x package. Add a runnable
  Bun/npm quick start, clarify explicit Effect 3 preset migration, make current
  agent-skill assets primary, and record the completed 2.0.0 release.

  Add a frozen npm-installed 2.0.0 / Effect 4 DDD example with annotated failures,
  clean repairs, exact JSON diagnostic checks and runtime contracts. Retain the
  legacy npm example separately. No rule behaviour changes.

## 2.0.0

### Major Changes

- 056559e: Make Effect 4 the default policy for plugin presets and version-sensitive rules.
  This is a breaking configuration change: Effect 3 projects must select the
  `effect3` namespace or set `effectVersion: 3` on manually configured sensitive
  rules. Existing rule IDs and the single `linteffect` plugin registration remain.

  Add version-specific recovery, generator, callback and behaviour-decoration
  recognition, with annotated failing examples, clean repairs and packed consumer
  contracts for both Effect majors. Keep removed Effect 3 APIs in the legacy
  presets rather than default Effect 4 presets. Type-aware presets remain opt-in.

  Add exhaustive current and legacy lint/type/runtime-contract corpora, all group
  and rules-only composition checks, version-selected packaged agent-skill assets
  and a conjunctive group release guard. Legacy-only policies include service
  accessors/dependencies, Effect.async, orElse ladders and Runtime.runFork; current
  manual configuration remains inactive for those removed APIs. Preserve stable
  rule IDs and explicit syntax-local limits, including import, alias and ownership
  gaps. Correct current envelope recovery and schema data-constructor guidance.
  Cover current eager mapping/sequencing callbacks and behaviour pipes. Correct
  failure repairs to delegate in generators or return Effects from flatMap, rather
  than accidentally treating an Effect as a successful map/return value.

  This changeset stages the major release; it does not establish release readiness.
  The exhaustive qualification and release gates must pass before publication.

## 1.2.0

### Minor Changes

- a84a2c5: Ship an installable `oxlint-effect` companion agent skill for configuring the
  installed plugin, diagnosing DDD warnings, and performing requested repairs.

  - Include configuration guidance and paired failure/repair examples covering all
    21 existing DDD rules: domain identity, commands, states, predicates, time,
    policy context, structured errors, recovery ownership and expected outcomes.
  - Verify exact diagnostics, full-DDD clean controls, negative TypeScript
    contracts, wire roundtrips, error identity, executed logging and failure channels.
  - Document caller migration, intentional QA failures, syntax-detector limitations,
    `catchAll` versus `tapError`, and the opt-in type-aware configuration boundary.
  - Include the skill, references and examples in the npm package; document separate
    skill installation through `npx skills add opsydyn/oxlint-effect --skill oxlint-effect`.

  Existing lint rules and preset behaviour are unchanged. Fixture checks validate
  the companion examples, not the correctness of every agent-generated repair.

## 1.1.0

### Minor Changes

- f714fcb: Add an opt-in `typeAware` configuration preset for Oxlint's TypeScript-aware
  linting engine. The preset preserves the existing recommended Effect rules,
  does not enable compiler diagnostics, and leaves `oxlint-tsgolint` installation
  to consumers.

## 1.0.0

### Major Changes

- abc2f3b: Complete the actionable Effect Flow, Pure Transformation, Error Modeling, and Resource Lifetime roadmap rules for the v1 release.

## 0.10.0

### Minor Changes

- 4f898d9: Add Error Modeling Slice 3 with rules for boundary-owned recovery, expected domain states, and typed exception handling inside Effect workflows.

## 0.9.0

### Minor Changes

- ae96b9b: Add Error Modeling Slice 1 with public Effect error-channel rules for generic `Error`, `unknown`, and mixed primitive error shapes. Expose the `errorModeling` preset and include it in `ddd`.
- ed0ef2f: Add Error Modeling Slice 2 with rules that preserve structured failures through `Effect.fail`, `catchAll`, and error logging handlers.

## 0.8.0

### Minor Changes

- fd6dea9: Add concurrency-safety diagnostics for unbounded local Deferred coordination
  and resource acquisition inside concurrent Effect work without scoped release
  ownership.
- 444f694: Add Resource Lifetime diagnostics for manual resource cleanup, unbound scopes,
  and live resources escaping through `Effect.succeed`, plus a focused
  `resourceLifetime` preset.

## 0.7.0

### Minor Changes

- f744e21: Add strict concurrency-safety diagnostics for suspension inside semaphore permits, effectful SynchronizedRef modifiers, and unscoped daemon fibers. The rules use conservative direct-call syntax detection and keep custom abstractions outside their analysis scope.

## 0.6.0

### Minor Changes

- Add platform and boundary hygiene, testing and observability rule groups, and
  strict Effect test-shape diagnostics. The package now also checks that every
  exported rule has README documentation, an annotated QA example, and explicit
  roadmap or legacy ownership.

## 0.5.0

### Minor Changes

- f37a6b0: Complete the Service and Layer Architecture roadmap.

  Adds rules for modern Effect service shape, dependency declaration, service import/export hygiene, request-handler layer boundaries, Effect-returning service methods, layer pipeline style, infrastructure merge grouping, inline program provisioning, and scattered layer composition.

## 0.4.0

### Minor Changes

- 25553e7: Add grouped rule presets for consumer configuration.

  This release exports config-shaped presets and rule-only maps for every
  documented rule group, including the `ddd` alias for the domain-modeling rules,
  so consumers can opt into focused groups without manually copying rule names.

## 0.3.0

### Minor Changes

- beba76f: Add the remaining concurrency-safety rules.

  This release adds diagnostics for blocking sync calls inside Effect logic,
  Promise concurrency APIs inside Effect logic, shared mutable state across
  forked or parallel work, and timeout boundaries around noninterruptible Promise
  interop.

## 0.2.0

### Minor Changes

- 36b89f2: Add correctness-core lint rules for Effect execution semantics, error escapes, Promise and imperative escape hatches, and public generic error contracts.

## 0.1.1

### Patch Changes

- Add a complete domain-modeling lint rule family.

  This release adds rules for branded domain IDs, primitive-heavy domain APIs,
  boolean behavior flags, magic domain strings, raw time fields, overloaded
  options objects, embedded domain conditionals, implicit boolean state machines,
  ad hoc domain errors, and context meaning encoded only in helper names.

  The README now groups every rule by concern and gives a lightweight explanation
  for each diagnostic.

## 0.1.0

### Minor Changes

- 8efe871: Initial public release of the linteffect Oxlint plugin with upstream Effect rule parity.

### Patch Changes

- bcb28dc: Add publish quality tooling with tsdown, publint, Typedoc checks, and size-limit.
