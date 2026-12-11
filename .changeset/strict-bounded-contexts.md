---
"@opsydyn/oxlint-effect": minor
---

Add `no-cross-context-internal-import`, `no-infrastructure-in-domain` and
`no-transport-model-in-domain` to `dddStrict` and `allRules` for Effect 4 and
legacy Effect 3. Configure custom layouts and module names with `contextRoots`,
`infrastructurePaths` and `transportPaths`. The existing `ddd`, `recommended`
and `typeAware` presets are unchanged.
