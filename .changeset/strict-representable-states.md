---
"@opsydyn/oxlint-effect": minor
---

Add `no-optional-state-payload`, `no-state-boolean-cluster` and
`require-exhaustive-domain-match` to `dddStrict` and `allRules` for Effect 4
and legacy Effect 3. The 28-rule strict preset checks state-specific fields,
mutually exclusive flags and fallback matches over closed unions. Existing
`ddd`, `recommended` and `typeAware` presets are unchanged.
