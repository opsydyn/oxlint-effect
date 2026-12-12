# ADR 0011: Error Contracts

Keep the existing public function rules. Extend strict domain coverage to
structural service contracts and explicit failure unions. Use imported API
bindings and local declarations, not service or error naming conventions.
Deduplicate findings by member identity within a file and rule when several
services share a shape. Check the failure position, not causes or requirements.

A local Data.TaggedError passed directly to die or failed then immediately
escalated with orDie warrants review. A defect may be intentional: no autofix.
Imported classes, inferred channels and opaque programs remain review-only.
See [examples and limits](../../README.md#error-contracts).

Both consumer suites exercise seven diagnostics, clean contracts, type
rejections and recovery of the original key. The same single Brotli-measured
entry grew from 35,696 to 36,054 bytes. Increase the cap from 36 to 37 kB
without excluding runtime code or adding dependencies.
