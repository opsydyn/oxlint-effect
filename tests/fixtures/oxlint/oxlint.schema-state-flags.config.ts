import { defineConfig } from "oxlint";

export default defineConfig({
  categories: { correctness: "off" },
  jsPlugins: [{ name: "linteffect", specifier: "../../../src/index.ts" }],
  rules: {
    "linteffect/no-implicit-state-machine-object": [
      "error",
      { schemaFlagPairs: [["open", "asking"], ["pending", "complete"]] },
    ],
  },
});
