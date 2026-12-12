# 17 DDD Enforcement

Each group is a three-item slice. Unchecked names are proposals, not
configuration keys. Start with Effect 4 and qualify legacy Effect 3 separately.

## Foundations

- [x] Scope all 11 modeling rules with optional `domainPaths`; preserve the
  default import gate independently of declaration order and retain date boundaries.
- [x] Resolve direct failures, public return channels and Schema members by
  lexical binding. Cover aliases, namespace/subpath imports and shadowing.
- [x] Separate Schema boolean data and `typeof`/static `_tag` narrowing from
  positional behavior flags and raw string comparisons.

See [ADR 0006](../../docs/adr/0006-domain-modeling-scope.md), the
[configuration](../../README.md#domain-modeling), and the
[shared failure/control pairs](../../examples/shared/ddd-foundations).

## Strict Opt-In

- [x] Introduce `dddStrict` and `dddStrictRules` with the first validated
  integrity slice. Keep `ddd`, `recommended` and `typeAware` membership stable.
  Document both majors, file scope, and composition with native Oxlint checks.
  Do not infer business intent from names alone.

## 1. Domain Integrity

| Status | Rule | Enforced scope |
| --- | --- | --- |
| [x] | `linteffect/no-domain-brand-assertion` | Assertions targeting a locally evidenced Effect Schema or Brand type. |
| [x] | `linteffect/no-raw-schema-domain-id` | Direct primitive ID fields in Effect Struct and TaggedStruct models. |
| [x] | `linteffect/no-primitive-domain-return` | Public primitive return or success types erasing a directly returned brand. |

The first strict slice added these three checks to `ddd` on both majors
([ADR 0007](../../docs/adr/0007-strict-domain-integrity.md)).
See [configuration and limits](../../README.md#strict-ddd),
[Effect 4 examples](../../examples/effect4-consumer/src/qualification/dddStrict)
and [Effect 3 examples](../../examples/effect3-consumer/src/qualification/dddStrict).
Use file overrides for transport models. Cross-file brand inference, opaque
helpers and inferred contracts remain outside these syntax-based checks.

## 2. Representable States

| Status | Rule | Enforced scope |
| --- | --- | --- |
| [x] | `linteffect/no-optional-state-payload` | Optional variant-specific fields next to a finite string discriminator. |
| [x] | `linteffect/no-state-boolean-cluster` | Conflicting lifecycle flags on a TypeScript or Effect Schema record. |
| [x] | `linteffect/require-exhaustive-domain-match` | Direct tag or literal cases with a fallback over a locally closed union. |

See [trigger boundaries](../../README.md#representable-states),
[ADR 0008](../../docs/adr/0008-representable-states.md), and annotated
[Effect 4](../../examples/effect4-consumer/src/qualification/dddStrict/states.bad.ts)
and [Effect 3](../../examples/effect3-consumer/src/qualification/dddStrict/states.bad.ts)
cases. Intentional metadata, independent flags and open inputs are controls.

## 3. Aggregate Integrity

| Status | Rule | Enforced scope |
| --- | --- | --- |
| [x] | `linteffect/no-direct-aggregate-mutation` | External field and collection writes on a known aggregate. |
| [x] | `linteffect/no-aggregate-state-overlay` | Overriding visible aggregate fields or applying a later opaque patch. |
| [x] | `linteffect/no-public-aggregate-setter` | Public setters forwarding an input directly into aggregate state. |

The aggregate checks use [explicit ownership](../../README.md#aggregate-integrity):
mark local declarations with `@aggregate` or configure `aggregateTypes`.
See [ADR 0009](../../docs/adr/0009-aggregate-integrity.md) and the
[Effect 4](../../examples/effect4-consumer/src/qualification/dddStrict/aggregates.bad.ts)
and [Effect 3](../../examples/effect3-consumer/src/qualification/dddStrict/aggregates.bad.ts)
cases. Verify clean projections, editable drafts and repeat approval rejection.

## 4. Bounded Contexts

| Status | Rule | Enforced scope |
| --- | --- | --- |
| [x] | `linteffect/no-cross-context-internal-import` | Imports and re-exports from the internal tree of a different known context. |
| [x] | `linteffect/no-infrastructure-in-domain` | Dependencies from a domain model to infrastructure modules. |
| [x] | `linteffect/no-transport-model-in-domain` | Wire contract dependencies, including type-only imports and inline import types. |

The preset supports [configured context roots and layer paths](../../README.md#bounded-contexts).
See [ADR 0010](../../docs/adr/0010-bounded-contexts.md), the
[Effect 4](../../examples/effect4-consumer/src/qualification/dddStrict/contexts)
and [Effect 3](../../examples/effect3-consumer/src/qualification/dddStrict/contexts)
examples. Public imports, same-context access, injected persistence and
boundary translation are clean controls. Transitive imports remain review-only.

## 5. Pure Decisions

| Status | Rule | Enforced scope |
| --- | --- | --- |
| [x] | `linteffect/no-domain-ambient-io` | Direct ambient I/O and environment access in decisions. |
| [x] | `linteffect/no-domain-nondeterminism` | Global time, randomness and identity calls. |
| [x] | `linteffect/no-runtime-in-domain` | Imported Effect runners and applied context or runtime factories. |

See [scope and limits](../../README.md#pure-decisions), [Effect 4](../../examples/effect4-consumer/src/qualification/dddStrict/domain)
and [Effect 3](../../examples/effect3-consumer/src/qualification/dddStrict/domain) examples.
The strict preset leaves supplied facts and deferred runners clean.

## 6. Error Contracts

| Status | Rule | Enforced scope |
| --- | --- | --- |
| [x] | `linteffect/no-untyped-service-error-channel` | Broad failure types on explicit Effect service members. |
| [x] | `linteffect/no-generic-error-union-member` | Error, unknown or any inside an Effect failure union. |
| [x] | `linteffect/no-domain-defect-for-expected-failure` | Direct escalation of locally declared Data.TaggedError instances. |

See [scope](../../README.md#error-contracts), [Effect 4](../../examples/effect4-consumer/src/qualification/dddStrict/domain/lookup.bad.ts)
and [Effect 3](../../examples/effect3-consumer/src/qualification/dddStrict/domain/lookup.bad.ts).

## 7. Commands and Events

| Status | Rule | Enforced scope |
| --- | --- | --- |
| [x] | `linteffect/no-command-boolean-mode` | Selected boolean mode fields on explicit command records. |
| [x] | `linteffect/no-unstructured-domain-event` | Explicit event records without a required literal discriminator. |
| [x] | `linteffect/no-write-in-query` | Applied Ref writes and local command calls inside marked queries. |

See [markers and limits](../../README.md#commands-and-events),
[Effect 4](../../examples/effect4-consumer/src/qualification/dddStrict/domain/messages.bad.ts)
and [Effect 3](../../examples/effect3-consumer/src/qualification/dddStrict/domain/messages.bad.ts).

## 8. Boundary Validation

| Status | Rule | Enforced scope |
| --- | --- | --- |
| [x] | `linteffect/no-unvalidated-domain-input` | Direct assertions from unknown or any bindings to model types. |
| [x] | `linteffect/no-throwing-decoder-in-effect` | Applied synchronous decoders in supported Effect logic. |
| [x] | `linteffect/no-schema-import-as-validation` | Direct use of raw parsed JSON even with a Schema import. |

See [scope and limits](../../README.md#boundary-validation), [Effect 4](../../examples/effect4-consumer/src/qualification/dddStrict/domain/validation.bad.ts)
and [Effect 3](../../examples/effect3-consumer/src/qualification/dddStrict/domain/validation.bad.ts).
All eight groups are complete: 24 opt-in additions to the 22-rule baseline.

## Acceptance per Slice

Check overlap with existing rules and native `no-unsafe-type-assertion`,
`no-unsafe-return` and restricted imports first. Require a deterministic
trigger, a typed anti-pattern with exact diagnostics, a clean repair and an
intentional exception. Use packed consumers, CLI tests, docs and size checks.
Where evidence needs project-wide analysis or domain knowledge, keep the item
review-only instead of shipping a name heuristic.
