---
"@opsydyn/oxlint-effect": minor
---

Add the opt-in Effect 4 `effectUiStrict` preset and rules-only companion.
Detect direct host I/O in recognised Effect UI pure callbacks while preserving
Command issuance, managed descriptors, Query reads, and host bootstrap. Existing
recommended presets and legacy rule maps are unchanged. Add pinned fixtures and
packed lint qualification, with no new runtime dependencies. Raise the measured
runtime cap from 31 kB to 32 kB for this rule.
