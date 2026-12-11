import { defineConfig } from "oxlint";
import { effect3 } from "@opsydyn/oxlint-effect";
const { recommended, ddd, dddRules, domainModeling, typeAware } = effect3;
import type { EffectRuleEntry, EffectRuleOptions } from "@opsydyn/oxlint-effect";

export const recommendedConfig = defineConfig({ jsPlugins: [...recommended.jsPlugins], rules: recommended.rules });
export const domainConfig = defineConfig({ jsPlugins: [...ddd.jsPlugins], rules: ddd.rules });
const domainPaths = ["**/domain/**", "packages/orders/model/**"];
export const scopedDomainConfig = defineConfig({
  jsPlugins: [...domainModeling.jsPlugins],
  rules: Object.fromEntries(Object.keys(domainModeling.rules).map(name =>
    [name, ["error", { domainPaths }] satisfies EffectRuleEntry],
  )),
});
export const customConfig = defineConfig({
  jsPlugins: [...ddd.jsPlugins],
  rules: {
    ...dddRules,
    "linteffect/no-early-catchall-null": ["warn", { effectVersion: 3, boundaryPaths: ["src/http/**"] }],
  },
});
export const typedConfig = defineConfig({ options: typeAware.options, jsPlugins: [...typeAware.jsPlugins], rules: typeAware.rules });
// EXPECT-TYPE-ERROR: unsupported Effect major is not a configuration option.
// @ts-expect-error effectVersion must be 3 or 4
export const invalidVersion: EffectRuleOptions = { effectVersion: 5 };
// EXPECT-TYPE-ERROR: string versions must not silently select legacy policy.
// @ts-expect-error effectVersion must be numeric
export const stringVersion: EffectRuleOptions = { effectVersion: "3" };
