---
"@opsydyn/oxlint-effect": minor
---

Add `no-command-boolean-mode`, `no-unstructured-domain-event` and
`no-write-in-query` to `dddStrict` and `allRules` for both Effect majors.
Use `@command`, `@domainEvent` and `@query` to mark declarations. The
`ddd`, `recommended` and `typeAware` presets are unchanged.
