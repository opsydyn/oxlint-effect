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

## Next: Strict Opt-In

- [ ] Introduce `dddStrict` and `dddStrictRules` with the first validated
  integrity slice. Keep `ddd`, `recommended` and `typeAware` membership stable.
  Document both majors, file scope, and composition with native Oxlint checks.
  Do not infer business intent from names alone.

## 1. Domain Integrity

- [ ] `no-domain-brand-assertion`: bypassing a known branded constructor with a cast.
- [ ] `no-raw-schema-domain-id`: primitive ID fields in a domain schema, not a wire codec.
- [ ] `no-primitive-domain-return`: leaking a primitive instead of a declared domain value.

## 2. Representable States

- [ ] `no-optional-state-payload`: state-specific data made optional across all variants.
- [ ] `no-state-boolean-cluster`: incompatible flags beyond the existing explicit pairs.
- [ ] `require-exhaustive-domain-match`: a closed decision silently handled by fallback.

## 3. Aggregate Integrity

- [ ] `no-direct-aggregate-mutation`: write to known aggregate state outside its owner.
- [ ] `no-aggregate-state-overlay`: bypassing transitions through an unchecked overlay.
- [ ] `no-public-aggregate-setter`: exposing unrestricted writes to protected state.

## 4. Bounded Contexts

- [ ] `no-cross-context-internal-import`: consume another context through its public API.
- [ ] `no-infrastructure-in-domain`: prevent configured adapter dependencies in the model.
- [ ] `no-transport-model-in-domain`: translate external types before domain use.

## 5. Pure Decisions

- [ ] `no-domain-ambient-io`: explicit I/O boundaries for otherwise pure decisions.
- [ ] `no-domain-nondeterminism`: supply time, randomness and identity explicitly.
- [ ] `no-runtime-in-domain`: keep Effect execution at the application boundary.

## 6. Error Contracts

- [ ] `no-untyped-service-error-channel`: extend public error checks to service contracts.
- [ ] `no-generic-error-union-member`: generic errors hidden among tagged members.
- [ ] `no-domain-defect-for-expected-failure`: preserve expected failures as recoverable data.

## 7. Commands and Events

- [ ] `no-command-boolean-mode`: distinguish behavior switches from independent facts.
- [ ] `no-unstructured-domain-event`: require an identifiable event contract.
- [ ] `no-write-in-query`: detect known write operations in explicit query contexts.

## 8. Boundary Validation

- [ ] `no-unvalidated-domain-input`: validate unknown data before entering the model.
- [ ] `no-throwing-decoder-in-effect`: keep decoding failures in the typed channel.
- [ ] `no-schema-import-as-validation`: an unused Schema import is not validation.

## Acceptance per Slice

Check overlap with existing rules and native `no-unsafe-type-assertion`,
`no-unsafe-return` and restricted imports first. Require a deterministic
trigger, a typed anti-pattern with exact diagnostics, a clean repair and an
intentional exception. Use packed consumers, CLI tests, docs and size checks.
Where evidence needs project-wide analysis or domain knowledge, keep the item
review-only instead of shipping a name heuristic.
