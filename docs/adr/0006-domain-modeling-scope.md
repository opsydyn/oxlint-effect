# ADR 0006: Separate Domain Scope From API Identity

## Status

Accepted for the DDD foundations slice, 2026-12-11.

## Context

Pure TypeScript models can have no imports. Wire DTOs can import Effect.
The old declaration-order gate missed models declared before imports and
could not express which files owned the domain. Spelling alone confused
local objects with Effect and missed aliased imports.

## Decision

All 11 domain modeling rules accept an optional `domainPaths` list using the
existing path matcher. Supplying the list replaces the module import gate;
an empty list selects nothing. Without it, inspect all top-level imports
before visiting declarations. Date boundary exclusions still take precedence.
No folder names are assumed and no presets gain rules.

File scope is not proof of a particular API. Resolve direct Effect failures,
public Effect return annotations and Schema members through lexical imports.
Accept type-only imports only in type positions. Ignore shadowed globals for
Date construction and thrown Error checks. Preserve narrowing by `typeof`
and static `_tag`, and distinguish Schema literals from behavior arguments.

## Consequences

Late imports and aliases can now expose missed findings. A pure path does
not make a locally defined `Effect` the library. Indirect references,
inferred contracts and domain vocabulary remain review concerns. Do not
add the path option to the separate error group or silently expand `ddd`.
Check both packed majors, including import-free, out-of-scope and shadowed
controls, before adding stricter opt-in rules. Keep the 33 kB runtime cap.
