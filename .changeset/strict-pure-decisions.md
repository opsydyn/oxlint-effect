---
"@opsydyn/oxlint-effect": minor
---

Add `no-domain-ambient-io`, `no-domain-nondeterminism` and `no-runtime-in-domain`
to `dddStrict` and `allRules` on both Effect majors. These checks default to
Effect files under `domain/` and support `domainPaths` and `boundaryPaths`.
The existing `ddd`, `recommended` and `typeAware` presets are unchanged.
