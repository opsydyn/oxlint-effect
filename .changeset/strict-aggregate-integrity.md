---
"@opsydyn/oxlint-effect": minor
---

Add `no-direct-aggregate-mutation`, `no-aggregate-state-overlay` and
`no-public-aggregate-setter` to `dddStrict` and `allRules` for Effect 4 and
legacy Effect 3. Mark local classes, interfaces and types with `@aggregate`
or configure `aggregateTypes` per rule. The existing `ddd`, `recommended`
and `typeAware` presets are unchanged.
