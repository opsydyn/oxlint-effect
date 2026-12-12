---
"@opsydyn/oxlint-effect": minor
---

**Strict DDD for Effect 4 and legacy Effect 3.** Opt in with `dddStrict` or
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
