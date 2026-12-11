---
"@opsydyn/oxlint-effect": minor
---

Add opt-in `dddStrict` and `dddStrictRules` for Effect 4 and legacy Effect 3.
The preset extends `ddd` with `no-domain-brand-assertion`,
`no-raw-schema-domain-id` and `no-primitive-domain-return`. The three rules
support `domainPaths` and `boundaryPaths` and are included in `allRules`.
Existing `ddd`, `recommended` and `typeAware` membership stays unchanged.
