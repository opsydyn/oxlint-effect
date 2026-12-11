# ADR 0010: Bounded Contexts

## Decision

Extend `dddStrict` and `allRules` on both majors. Keep the existing import
gate, per-rule `domainPaths` replacement and `boundaryPaths` exclusions from
[ADR 0007](0007-strict-domain-integrity.md). Classify module edges, not
identifier names. A type-only import still couples contracts.

- Compare the importer and target by the segment immediately following
  a known context root. The default is `contexts`. Only a different named
  context's direct `internal` tree is private. Configured roots can represent
  both local folders and package scopes. Contexts with the same name are
  considered the same owner.
- Without explicit importer paths, restrict infrastructure and transport
  checks to Effect files under `domain/`. Check relative paths entering
  `infrastructure/` or `transport/`, not unrelated packages or a common
  ancestor of the importer and target. Teams should configure dedicated
  module paths if those directory names mean something else.
- Normalize relative targets lexically using Node's POSIX path utilities
  after converting separators. Explicit layer patterns match the joined
  path or bare specifier. There is no filesystem lookup, project dependency
  graph, tsconfig resolution or inference from a DTO suffix.

A general import denylist works for a fixed module ban. The context check
must also know the importer to allow access by the owner. The existing
Node platform rule concerns built-ins in shared code, not which context owns
an adapter. Leave transitive barrels, computed paths and CommonJS for review.
No autofix can define another context's public API or decide a wire conversion.

## Verification and Budget

Each consumer has two findings per rule. The repair depends on Billing's
public operation and an injected save function. Type checks reject the wire
record and its raw ID; runtime checks cover successful translation and invalid
input. The 22-rule baseline remains clean. CLI tests cover aliases, custom
layouts, normalized paths, same-context imports and excluded boundaries.

The single Brotli-measured entry grew from 34,811 to 35,286 bytes. Set the
cap to 36,000 bytes. No npm dependency or type service is added.
