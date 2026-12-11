import { defineConfig } from "oxlint";
import { effect3, type EffectRuleEntry } from "../src/index.ts";

export default defineConfig({
  plugins: ["typescript"],
  jsPlugins: [
    {
      name: "linteffect",
      specifier: "../src/index.ts",
    },
  ],
  rules: {
    ...effect3.allRules,
    "linteffect/no-boundary-try-catch-without-effect-map": [
      "error",
      { effectVersion: 3, boundaryPaths: ["examples/backend/platform-boundary-hygiene-anti-patterns.ts"] },
    ],
  },
  overrides: [{
    files: ["**/shared/ddd-foundations/**/*.ts"],
    rules: {
      ...Object.fromEntries(Object.keys(effect3.allRules).map(name => [name, "off" as const])),
      ...effect3.dddRules,
      ...Object.fromEntries(Object.keys(effect3.domainModelingRules).map(name =>
        [name, ["error", { domainPaths: ["**/domain/**"] }] satisfies EffectRuleEntry],
      )),
      "linteffect/no-positional-boolean-literal": "error",
    },
  }],
});
