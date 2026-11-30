import { defineConfig } from "oxlint";

export default defineConfig({
  categories: { correctness: "off" },
  jsPlugins: [{ name: "linteffect", specifier: "../../../src/index.ts" }],
  rules: { "linteffect/no-positional-boolean-literal": "error" },
});
