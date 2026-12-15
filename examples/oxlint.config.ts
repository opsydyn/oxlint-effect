import { defineConfig } from "oxlint";
import { functionalStrictRules, dddStrictRules, effect3, type EffectRuleEntry } from "../src/index.ts";

const disableDefaults = Object.fromEntries(Object.keys(effect3.allRules).map(name => [name, "off" as const]));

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
    files: ["**/effect3-consumer/src/qualification/functionalStrict/**/*.ts"],
    rules: { ...disableDefaults, ...effect3.functionalStrictRules },
  }, {
    files: ["**/effect4-consumer/src/qualification/functionalStrict/**/*.ts"],
    rules: { ...disableDefaults, ...functionalStrictRules },
  }, {
    files: ["**/shared/ddd-foundations/**/*.ts"],
    rules: {
      ...disableDefaults,
      ...effect3.dddRules,
      ...Object.fromEntries(Object.keys(effect3.domainModelingRules).map(name =>
        [name, ["error", { domainPaths: ["**/domain/**"] }] satisfies EffectRuleEntry],
      )),
      "linteffect/no-positional-boolean-literal": "error",
    },
  }, {
    files: ["**/effect3-consumer/src/qualification/dddStrict/**/*.ts"],
    rules: { ...disableDefaults, ...effect3.dddStrictRules },
  }, {
    files: ["**/effect4-consumer/src/qualification/dddStrict/**/*.ts"],
    rules: { ...disableDefaults, ...dddStrictRules },
  }],
});
