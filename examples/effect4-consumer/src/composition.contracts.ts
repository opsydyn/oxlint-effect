import { defineConfig } from "oxlint";
import * as current from "@opsydyn/oxlint-effect";
import { customConfig } from "./config-contract";
const policy = current;
const domainPaths = ["modules/*/model/**"];
export const contextConfig = defineConfig({
  jsPlugins: [...policy.dddStrict.jsPlugins],
  rules: {
    ...policy.dddStrict.rules,
    "linteffect/no-cross-context-internal-import": ["error", {
      domainPaths, contextRoots: ["modules", "@shop"],
    }],
    "linteffect/no-infrastructure-in-domain": ["error", {
      domainPaths, infrastructurePaths: ["modules/*/adapters/**", "@company/sql"],
    }],
    "linteffect/no-transport-model-in-domain": ["error", {
      domainPaths, transportPaths: ["@api/messages/**"],
    }],
  },
});
const groupNames = [
  "reactAndRuntimeBoundaries",
  "effectComposition",
  "concurrencySafety",
  "resourceLifetime",
  "pipelineShapeAndSequencing",
  "branchingAndLocalControlFlow",
  "optionMatchAndDataNormalization",
  "atomStateAndPlatformBoundaries",
  "domainModeling",
  "errorModeling",
  "ddd",
  "dddStrict",
  "functionalStrict",
  "effectFlow",
  "pureTransformation",
  "behaviorDecoration",
  "styleSeparation",
  "serviceAndLayerArchitecture",
  "platformAndBoundaryHygiene",
  "testingObservabilityAndQa"
] as const;
const expectedDdd = [
  "no-error-cause-loss",
  "no-raw-domain-id-alias",
  "no-boolean-domain-flag",
  "no-magic-domain-string",
  "no-raw-domain-primitive-params",
  "no-raw-time-domain-field",
  "no-overloaded-options-object",
  "no-domain-logic-in-conditional",
  "no-implicit-state-machine-object",
  "no-adhoc-domain-error",
  "no-domain-meaning-by-folder-only",
  "no-new-date-in-domain-logic",
  "no-error-as-public-effect-error",
  "no-unknown-public-error-channel",
  "no-mixed-effect-error-shapes",
  "no-expected-state-as-error",
  "no-early-catchall-null",
  "no-empty-error-tag",
  "no-exception-domain-error",
  "no-effect-fail-error-message",
  "no-catchall-generic-rethrow",
  "no-log-only-error-handling"
].map(id => `linteffect/${id}`).sort();
const integrity = ["no-domain-brand-assertion", "no-raw-schema-domain-id", "no-primitive-domain-return"];
const states = ["no-optional-state-payload", "no-state-boolean-cluster", "require-exhaustive-domain-match"];
const aggregates = ["no-direct-aggregate-mutation", "no-aggregate-state-overlay", "no-public-aggregate-setter"];
const contexts = ["no-cross-context-internal-import", "no-infrastructure-in-domain", "no-transport-model-in-domain"];
const decisions = ["no-domain-ambient-io", "no-domain-nondeterminism", "no-runtime-in-domain"];
const contracts = ["no-untyped-service-error-channel", "no-generic-error-union-member", "no-domain-defect-for-expected-failure"];
const messages = ["no-command-boolean-mode", "no-unstructured-domain-event", "no-write-in-query"];
const validation = ["no-unvalidated-domain-input", "no-throwing-decoder-in-effect", "no-schema-import-as-validation"];
const excluded = [
  "no-imperative-control-flow", "no-reassignment", "no-mutable-collections", "require-deep-readonly",
  ...integrity,
  ...states,
  ...aggregates,
  ...contexts,
  ...decisions,
  ...contracts,
  ...messages,
  ...validation,
  "no-positional-boolean-literal",
  "no-error-cause-loss",
  "no-effect-ui-io-in-pure-callbacks",
  "no-effect-ui-runtime-escape",
  "no-effect-ui-eager-boundary-io",
  "no-effect-fn-generator",
  "no-manual-effect-channels",
  "no-effect-type-alias",
  "no-runpromise-in-non-async-test-body",
  "require-effect-flip-for-error-test",
  "no-test-mock-layer-when-default-available",
  "no-business-logic-in-pipe",
  "prefer-flow-for-pure-pipeline",
  "no-early-catchall-null",
  "no-empty-error-tag",
  "no-expected-state-as-error",
  "no-error-as-public-effect-error",
  "no-unknown-public-error-channel",
  "no-mixed-effect-error-shapes",
  "no-manual-deferred-coordination",
  "no-resource-succeed-escape",
  "no-request-scoped-long-lived-resource",
  "no-global-resource-singleton",
  "no-nested-acquire-release",
  "no-missing-layer-provision-at-run",
  "no-yield-with-held-semaphore-permit",
  "no-yield-with-held-mutable-ref",
  "no-unscoped-background-fiber"
].map(id => `linteffect/${id}`);
const legacyOnly = ["require-service-accessors", "require-service-dependencies", "no-effect-async", "no-effect-orElse-ladder", "no-runtime-runfork"];
const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
const keys = (value: object) => Object.keys(value).sort();
export const groupConfigs = groupNames.map(name => {
  const preset = policy[name]; const companion = policy[`${name}Rules`];
  if (!same(preset.rules, companion) || !same(preset.rules, policy.ruleGroups[name])) throw new Error(`Group companion mismatch: ${name}`);
  return defineConfig({ jsPlugins: [...preset.jsPlugins], rules: companion });
});
export const presetConfigs = Object.entries(policy.presets).map(([name, preset]) => {
  if (name === "typeAware") return defineConfig({ options: policy.typeAware.options, jsPlugins: [...preset.jsPlugins], rules: preset.rules });
  return defineConfig({ jsPlugins: [...preset.jsPlugins], rules: preset.rules });
});
export const allConfig = defineConfig({ jsPlugins: [...policy.jsPlugins], rules: policy.allRules });
export const recommendedOnly = defineConfig({ jsPlugins: [...policy.jsPlugins], rules: policy.recommendedRules });
const uiRule = "linteffect/no-effect-ui-io-in-pure-callbacks";
const uiRuntimeRule = "linteffect/no-effect-ui-runtime-escape";
const uiEagerRule = "linteffect/no-effect-ui-eager-boundary-io";
export const strictUi = defineConfig({ jsPlugins: [...current.effectUiStrict.jsPlugins], rules: current.effectUiStrictRules });
if (!same(strictUi.rules, {
      [uiRule]: ["error", { effectVersion: 4 }],
      [uiRuntimeRule]: ["error", { effectVersion: 4 }],
      [uiEagerRule]: ["error", { effectVersion: 4 }]
    }) ||
    !same(strictUi.rules, current.effectUiStrict.rules) ||
    [uiRule, uiRuntimeRule, uiEagerRule].some(id => Object.hasOwn(current.effect3.allRules, id))) throw new Error("Effect UI strict selection changed");
if (expectedDdd.length !== 22 || !same(keys(policy.dddRules), expectedDdd) || !same(keys(policy.dddRules), keys({ ...policy.domainModelingRules, ...policy.errorModelingRules }))) throw new Error("DDD must be the exact 22-member union");
const strict = [...expectedDdd, ...[
  ...integrity, ...states, ...aggregates, ...contexts, ...decisions, ...contracts, ...messages, ...validation,
].map(id => `linteffect/${id}`)].sort();
if (!same(keys(policy.dddStrictRules), strict) || !same(policy.presets.dddStrict.rules, policy.dddStrictRules)) throw new Error("Strict DDD membership changed");
for (const [id, entry] of Object.entries(policy.allRules)) {
  if (Array.isArray(entry) && entry[1].effectVersion !== 4) throw new Error(`Wrong major in ${id}`);
  if (excluded.includes(id) === Object.hasOwn(policy.recommendedRules, id)) throw new Error(`Recommended exclusion mismatch: ${id}`);
}
for (const id of legacyOnly) {
  if (Object.hasOwn(current.allRules, `linteffect/${id}`) || !Object.hasOwn(current.effect3.allRules, `linteffect/${id}`) || !Object.hasOwn(current.default.rules, id)) throw new Error(`Legacy-only registration mismatch: ${id}`);
}
if (!same(policy.typeAware.rules, policy.recommendedRules) || policy.typeAware.options.typeAware !== true || "options" in policy.recommended) throw new Error("Type-aware opt-in changed");
const custom = customConfig.rules?.["linteffect/no-early-catchall-null"];
if (!same(custom, ["warn", { effectVersion: 4, boundaryPaths: ["src/http/**"] }])) throw new Error("Boundary/version override lost");
export const retained = defineConfig({ jsPlugins: [...policy.jsPlugins], rules: { ...policy.platformAndBoundaryHygieneRules, "linteffect/no-process-env-direct-read": ["warn", { effectVersion: 4, boundaryPaths: ["src/http/**"], configPaths: ["src/settings/**"] }] } });
if (!same(retained.rules?.["linteffect/no-process-env-direct-read"], ["warn", { effectVersion: 4, boundaryPaths: ["src/http/**"], configPaths: ["src/settings/**"] }])) throw new Error("Custom path options lost");
// Both maps coexist in this process; policy selection is local, not global mutable state.
if (!same(current.recommendedRules["linteffect/no-wrapgraphql-catchall"], ["error", { effectVersion: 4 }]) || !same(current.effect3.recommendedRules["linteffect/no-wrapgraphql-catchall"], ["error", { effectVersion: 3 }])) throw new Error("Mixed-major composition leaked");
