# ADR 0012: Boundary Validation

Keep the existing import-based JSON policy unchanged. Complement it in
`dddStrict` with direct checks on how parsed data is used. An unrelated
decoder in the same module cannot establish validation. Permit explicit
unknown staging and avoid duplicating the brand assertion check.

Use the same domain folder, importer and boundary gates as Pure Decisions.
Resolve decoder imports lexically. A decoder factory is not an application,
and an intentional recovery boundary is not an unhandled defect. Do not
infer validation through arbitrary helpers or branch-sensitive narrowing.
Native type-aware unsafe assertion checks remain complementary. No autofix:
selecting a schema and mapping failures are application decisions.

Both majors have six annotated sites and compiler and runtime controls.
Effect.flip tests distinguish recoverable failures from thrown defects for
malformed JSON and invalid fields. See [usage](../../README.md#boundary-validation).

The single measured Brotli entry grew from 36,690 to 37,217 bytes. Raise
the cap from 37 to 38 kB without excluding code or adding dependencies.
