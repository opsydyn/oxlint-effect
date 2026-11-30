# ADR 0005: Opt-In Effect UI Pure Callback Boundaries

## Status

Accepted for the first Effect UI slice, 2026-11-30.

## Context

Effect UI uses pure projections for its component lifecycle and gives managed
effects explicit owners. The existing render rule detects a Match expression
shape, not an Effect UI binding or host I/O. A blanket ban based on callback
names, filenames or the presence of `Effect` would flag descriptors and
would not prove that I/O runs in the correct scope.

## Decision

Expose `effectUiStrict` and `effectUiStrictRules` as standalone Effect 4-only
exports. Keep the existing shared Effect 3/4 group catalogue and default
presets unchanged. Current `allRules` includes the new applicable rule; legacy
maps exclude it, and manual Effect 3 selection is a no-op.

Detect visible host I/O in identified pure callbacks using import and lexical
bindings. Do not interpret unrelated functions, automatically run an effect,
or prescribe a specific boundary when ownership is unknown. Unknown or
indirect calls remain review-only. The caller owns whether a host operation
belongs to a Command, Subscription, Mount, Query, Layer, or entrypoint.

Qualify syntax against the packed plugin and separately typecheck locked
Effect UI preview fixtures. Keep the snapshot dependency out of the plugin,
the legacy and ordinary Effect 4 consumers, and the mandatory install path.

The 2.3.0 runtime measured 30,650 Brotli bytes with a 31,000-byte cap.
The first slice exceeds that cap. Raise the same single measured artifact's
cap to 32,000 bytes rather than excluding the new rule from measurement or
changing unrelated rules to reclaim space. No runtime dependency is added.

## Alternatives And Review Gate

- Replacing the React render heuristic would change existing recipients and
  still conflate framework-specific callback ownership.
- Adding the rule to recommended would turn an explicit UI policy into a
  default for existing apps pinned to an evolving preview API.
- Cross-file purity and generic runtime ownership are not proved by a
  syntax-local rule. Keep them separate until supported evidence exists.

The runtime-escape follow-up reuses that callback ownership check. It
recognises executed runners from real Effect imports, including direct
applications of context-bound runners and statically known pipeline steps.
Creating a runner is not itself execution. Keep Command issuance, owned
descriptors and standalone host startup clean. Do not infer ownership
through runtime objects, stored runners or helpers. The existing 32,000-byte
cap still applies.

The eager-argument follow-up checks statically identified constructor
arguments, including nested expressions and verified local Command/Query
service Layers. Callback bodies and class bodies stop the argument walk;
callers can still construct another boundary inside them. This is independent
of whether the site is in a pure projection. Intentional overlap there
preserves both standalone rule contracts. No dataflow across variables or
imports is inferred. Effect Layer constructors are checked only in files
with Effect UI value imports.

The eager rule takes the measured bundle from 31,909 to 32,574 Brotli bytes.
Raise the full artifact cap from 32,000 to 33,000 bytes, with no packaging
exclusions or runtime dependencies. Rolling back the feature removes the
standalone preset, its rules, and the corresponding measured budget revisions.
