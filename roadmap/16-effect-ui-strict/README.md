# 16 Effect UI Strict

Goal: pure UI projections describe work. Explicit Commands, Subscriptions,
Mounts, Queries and Layers own work; the host entrypoint owns startup.

| Status | Rule | Scope |
| --- | --- | --- |
| [x] | `linteffect/no-effect-ui-io-in-pure-callbacks` | Effect 4 opt-in; only recognised component callbacks and direct global I/O |
| [x] | `linteffect/no-effect-ui-runtime-escape` | Recognised direct, context-bound and piped runners in the same callbacks; retain Command issuance and host bootstrap |
| [x] | `linteffect/no-effect-ui-eager-boundary-io` | Eager host work and runtimes in recognised constructor arguments, without entering deferred callbacks |

All three rules use [locked fixtures](../../examples/effect-ui-consumer/README.md)
for Effect UI 85b64f6 and Effect 4.1.6. They support real value-import aliases
and stable local definitions, and deliberately leave opaque callbacks,
helpers, stored runners and transitive I/O review-only. No autofix, default
preset change, or claim of proving Elm-style whole-program purity.

See [ADR 0005](../../docs/adr/0005-effect-ui-strict-boundaries.md) for preset
selection, the pinned-preview boundary, and the measured budget decision.

Qualification checks five pure callback sites, five runtime escapes, six
eager arguments, and zero diagnostics on the shared clean control. The locked
UI typecheck and full packed-consumer suites are separate from hosted CI and
publication.
