# ADR 0009: Aggregate Integrity

## Decision

Add three checks to the opt-in `dddStrict` and full `allRules` selections on
both majors. Keep the domain and boundary gates from
[ADR 0007](0007-strict-domain-integrity.md). A type name or a field like
`state` does not establish aggregate ownership. Require a declaration-level
JSDoc `@aggregate` or a configured module binding in `aggregateTypes`.
Imported types require local configuration; a shadowing declaration does
not inherit the marker.

Existing concurrency rules protect shared state in concurrent work. These
checks ask a different question: who can change the aggregate, even in
sequential code? TypeScript readonly properties prevent some writes, but
not replacement by spread or a public setter on an otherwise private field.

- Detect external writes on directly typed bindings and direct constructor
  initializers. Allow the owning class to manage its state. Member collection
  methods are recognized by name, not by their resolved runtime semantics.
- Check visible replacement keys and later opaque patches. Keep plain
  copies and additive fields clean. Inspect local record and schema shapes;
  do not invent the fields of an imported type.
- Check public setters and setX members that just copy input to an instance
  field. Guards and transformations require business knowledge to review.

Aliasing, call graphs and invariant correctness are not inferred. No new
dependency, type service or autofix is required.

## Verification and Budget

Each packed major exercises six external writes, four overlays and two
setters. The 22-rule baseline stays clean. The repair checks that approval
retains identity, preserves the original state and rejects a second approval.
Compiler controls prevent external construction and direct mutation.

Keep the same single Brotli-measured runtime entry. The prior build used
33,917 bytes. The final build, including constructor defaults, additive
projections and single reporting for nested copies, measures 34,811 bytes.
Raise the cap from 34,000 to 35,000 bytes.
