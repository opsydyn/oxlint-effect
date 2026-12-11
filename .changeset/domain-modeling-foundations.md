---
"@opsydyn/oxlint-effect": minor
---

Scope the 11 domain modeling rules with optional `domainPaths` globs, including
plain TypeScript models. Without this option the rules still require an Effect
ecosystem import, now anywhere in the file. Existing users may see new findings
before imports and on aliased Effect failures and public error channels.

Ignore shadowed constructors, unrelated Effect lookalikes, real
`Schema.Literal(boolean)` calls, and `typeof` and `_tag` guards where appropriate.
No preset membership changes. Applies to Effect 4 and legacy Effect 3.
