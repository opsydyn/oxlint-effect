# ADR 0008: Representable States

## Decision

Extend the opt-in strict DDD preset from 25 to 28 checks on both Effect
majors. Preserve baseline preset membership, import and path handling from
[ADR 0007](0007-strict-domain-integrity.md). Keep the same single measured
runtime entry and Brotli compression. No dependency or type service is added.

The existing lifecycle rule finds boolean conditions and explicitly
configured Schema pairs. The new declaration rules instead check finite
discriminators with optional state-specific payloads and a bounded set of
conflicting lifecycle booleans. Neither identifies the intended business
states with certainty. Avoid autofixes and review legitimate independent
facts. Keep unknown spreads, computed keys and open discriminators out of
the corresponding checks.

For matching, require an imported Effect matcher, a locally known closed
input, direct literal or tag cases and a final fallback. Do not use the cases
alone to infer closure. Unknown variants, imported types without a local
definition, predicates and open strings remain review-only. TypeScript
checks coverage once the author switches to exhaustive matching.

## Verification and Budget

Each consumer has eleven annotated diagnostics, clean alternatives, compiler
checks for contradictory or incomplete states and a missing branch, and
runtime checks for decoding and decision outcomes. The original 22-rule
`ddd` preset remains clean on these examples.

The prior artifact used 32,963 of 33,000 bytes. The initial state checks
measured 33,918 bytes; the final build including both pipe forms measured
33,917 bytes. Raise the measured cap to 34,000 bytes for this slice. Do not
split the module out of measurement or relax the diagnostic gates.
