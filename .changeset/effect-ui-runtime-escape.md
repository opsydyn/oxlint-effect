---
"@opsydyn/oxlint-effect": minor
---

Add `no-effect-ui-runtime-escape` to the opt-in Effect 4 `effectUiStrict`
preset. Detect direct, context-bound and supported piped Effect runners
inside recognised pure UI callbacks while preserving `$.run(Command)`,
managed descriptors and host bootstrap. The recommended presets and
Effect 3 policy are unchanged.
