# 16 Effect UI Strict

Goal: pure UI projections describe work. Explicit Commands, Subscriptions,
Mounts, Queries and Layers own work; the host entrypoint owns startup.

| Status | Rule | Scope |
| --- | --- | --- |
| [x] | `linteffect/no-effect-ui-io-in-pure-callbacks` | Effect 4 opt-in; only recognised component callbacks and direct global I/O |
| [ ] | `linteffect/no-effect-ui-runtime-escape` | Distinguish command issuance from direct runner calls; retain explicit bootstrap |
| [ ] | `linteffect/no-effect-ui-eager-boundary-io` | Detect eager work evaluated before a managed boundary is constructed |

The first slice uses a [locked fixture](../../examples/effect-ui-consumer/README.md)
for Effect UI 85b64f6 and Effect 4.1.6. It supports real value-import aliases
and stable local definitions, and deliberately leaves opaque callbacks,
helpers and transitive I/O review-only. No autofix, default preset change,
or claim of proving Elm-style whole-program purity.

See [ADR 0005](../../docs/adr/0005-effect-ui-strict-boundaries.md) for preset
selection, the pinned-preview boundary, and the measured budget decision.

Verified locally: 639 tests, the locked UI typecheck, and both complete packed
consumers. The UI fixture reports five exact sites and zero on its clean
control. The bundle is 31,611 / 32,000 Brotli bytes. Hosted CI and publication
are separate gates.
