---
"@opsydyn/oxlint-effect": minor
---

Allow `linteffect/no-implicit-state-machine-object` to check explicitly configured boolean flag pairs in Effect `Schema.Struct` declarations. For example, `schemaFlagPairs: [["open", "asking"]]` reports a dialog model whose flags can represent an impossible state. Projects opt in by setting the option on the existing rule.
