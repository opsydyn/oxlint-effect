# ADR 0007: Strict Domain Integrity

## Status

Accepted, 2026-12-11.

## Decision

Export `dddStrict` and `dddStrictRules` from the current and legacy
configurations. The new group adds three rules to the existing 22-rule
`ddd` preset. Keep the original group, recommended and type-aware configs
unchanged. Both majors' `allRules` maps include every applicable rule.

Follow [ADR 0006](0006-domain-modeling-scope.md) for modeling scope and
lexical import identity. All three new checks accept `domainPaths` and
`boundaryPaths`. Boundaries win over matches. Use Oxlint overrides when
the entire preset belongs only in domain files; a standalone schema does
not reveal whether it describes a domain object or a transport payload.

## Evidence and Limits

- A local Effect brand declaration provides evidence for a prohibited
  assertion. An ID-like type name does not. Branding and runtime validation
  are distinct: a cast does neither validation nor construction.
- A primitive ID field must be visible in an actual Effect schema call.
  Do not guess the types of imported schemas or expand object spreads.
- Only report primitive return annotations with a direct branded return
  witness, including an explicit Effect success channel. Do not infer
  business intent from operation names, display formatting or private helpers.

Native unsafe assertion and return checks are complementary. Widening a
brand to its underlying primitive is legal TypeScript. This policy does not
require a type service, and does not claim to resolve cross-file contracts.
No autofixes: validation and public API changes require a domain decision.

## Verification

Use exact CLI diagnostics, both packed consumer matrices, swapped-ID
compiler controls, runtime identity and validation checks, and all existing
DDD repair examples. The first build measured 33,469 Brotli bytes. Sharing
DDD rule visitors and shortening diagnostics brought it to 32,963 bytes
without changing the single 33,000-byte runtime limit or adding dependencies.
