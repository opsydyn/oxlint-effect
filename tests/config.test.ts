import { describe, expect, it } from "bun:test";
import { currentOnlyRules, legacyOnlyRules, versionSensitiveRules } from "../src/effect-version";
import type { EffectRuleEntry } from "../src/index";
import plugin, {
  allRules,
  atomStateAndPlatformBoundaries,
  atomStateAndPlatformBoundariesRules,
  behaviorDecoration,
  behaviorDecorationRules,
  branchingAndLocalControlFlow,
  branchingAndLocalControlFlowRules,
  concurrencySafety,
  concurrencySafetyRules,
  ddd,
  dddRules,
  dddStrict,
  dddStrictRules,
  functionalStrict,
  functionalStrictRules,
  domainModeling,
  domainModelingRules,
  errorModeling,
  errorModelingRules,
  effectFlow,
  effectFlowRules,
  effect3,
  effectComposition,
  effectCompositionRules,
  optionMatchAndDataNormalization,
  optionMatchAndDataNormalizationRules,
  pipelineShapeAndSequencing,
  pipelineShapeAndSequencingRules,
  pureTransformation,
  pureTransformationRules,
  platformAndBoundaryHygiene,
  platformAndBoundaryHygieneRules,
  presets,
  reactAndRuntimeBoundaries,
  reactAndRuntimeBoundariesRules,
  recommended,
  recommendedRules,
  resourceLifetime,
  resourceLifetimeRules,
  ruleGroups,
  serviceAndLayerArchitecture,
  serviceAndLayerArchitectureRules,
  styleSeparation,
  styleSeparationRules,
  testingObservabilityAndQa,
  testingObservabilityAndQaRules,
  typeAware,
} from "../src/index";

const expectedJsPlugins = [
  {
    name: "linteffect",
    specifier: "@opsydyn/oxlint-effect",
  },
] as const;

type ComparableRules = Record<string, EffectRuleEntry>;

const severities = (rules: ComparableRules) => Object.fromEntries(
  Object.entries(rules).map(([id, entry]) => [id, typeof entry === "string" ? entry : entry[0]]),
);

const rulesFor = (ruleNames: string[]) => Object.fromEntries(
  ruleNames.filter((name) => !(legacyOnlyRules as readonly string[]).includes(name))
    .map((ruleName) => [`linteffect/${ruleName}`, (versionSensitiveRules as readonly string[]).includes(ruleName) ? ["error", { effectVersion: 4 }] : "error"]),
) as ComparableRules;

const groupExpectations = {
  reactAndRuntimeBoundaries: [
    "no-react-state",
    "no-runtime-runfork",
    "no-run-effect-outside-boundary",
    "no-or-die-outside-boundary",
    "prevent-dynamic-imports",
    "no-render-side-effects",
    "no-inline-runtime-provide",
  ],
  effectComposition: [
    "no-effect-as",
    "no-effect-do",
    "no-effect-bind",
    "no-effect-async",
    "no-effect-ignore",
    "no-effect-never",
    "no-effect-fn-generator",
    "no-nested-effect-gen",
    "no-yield-without-star-in-effect-gen",
    "no-async-effect-combinator-callback",
    "no-throw-in-effect-logic",
    "no-try-catch-in-effect-logic",
    "no-promise-api-in-effect-logic",
    "no-swallowed-catch-all",
    "no-manual-effect-channels",
    "no-effect-type-alias",
    "no-public-generic-effect-error",
  ],
  concurrencySafety: [
    "no-unbounded-effect-all",
    "no-fire-and-forget-fork",
    "no-fork-in-loop",
    "no-race-without-cleanup",
    "no-unobserved-fiber",
    "no-unbounded-concurrent-retry",
    "no-blocking-call-in-effect",
    "no-promise-concurrency-in-effect",
    "no-shared-mutable-state-across-fibers",
    "no-timeout-with-noninterruptible-promise",
    "no-uninterruptible-concurrent-region",
    "no-unbounded-queue-or-pubsub",
    "no-global-mutable-concurrency-state",
    "no-yield-with-held-semaphore-permit",
    "no-yield-with-held-mutable-ref",
    "no-unscoped-background-fiber",
    "no-manual-deferred-coordination",
    "no-acquire-without-scoped-release",
  ],
  resourceLifetime: [
    "no-manual-resource-close",
    "no-unbound-scope",
    "no-resource-succeed-escape",
    "no-resource-without-acquire-release",
    "no-request-scoped-long-lived-resource",
    "no-global-resource-singleton",
    "no-nested-acquire-release",
    "no-missing-layer-provision-at-run",
    "no-run-with-open-resource",
  ],
  pipelineShapeAndSequencing: [
    "no-nested-effect-call",
    "no-effect-ladder",
    "no-flatmap-ladder",
    "no-pipe-ladder",
    "no-call-tower",
    "no-effect-orElse-ladder",
    "no-effect-wrapper-alias",
    "warn-effect-sync-wrapper",
    "no-effect-side-effect-wrapper",
    "no-effect-all-step-sequencing",
    "no-effect-succeed-variable",
  ],
  branchingAndLocalControlFlow: [
    "no-if-statement",
    "no-switch-statement",
    "no-ternary",
    "no-try-catch",
    "no-arrow-ladder",
    "no-iife-wrapper",
    "no-return-in-arrow",
    "no-return-in-callback",
    "no-return-null",
    "no-branch-in-object",
  ],
  optionMatchAndDataNormalization: [
    "no-option-as",
    "no-match-void-branch",
    "no-match-effect-branch",
    "no-model-overlay-cast",
    "no-unknown-boolean-coercion-helper",
    "no-fromnullable-nullish-coalesce",
    "no-option-boolean-normalization",
    "no-string-sentinel-return",
    "no-string-sentinel-const",
  ],
  atomStateAndPlatformBoundaries: [
    "no-effect-sync-console",
    "no-atom-registry-effect-sync",
    "no-family-collection-read",
    "no-naked-object-state-update",
    "no-wrapgraphql-catchall",
  ],
  domainModeling: [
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
  ],
  errorModeling: [
    "no-error-cause-loss",
    "no-error-as-public-effect-error",
    "no-unknown-public-error-channel",
    "no-mixed-effect-error-shapes",
    "no-expected-state-as-error",
    "no-early-catchall-null",
    "no-exception-domain-error",
    "no-empty-error-tag",
    "no-effect-fail-error-message",
    "no-catchall-generic-rethrow",
    "no-log-only-error-handling",
  ],
  effectFlow: [
    "no-piped-yield-in-gen",
    "no-gen-for-mapping",
    "prefer-gen-for-workflow",
    "no-business-logic-in-pipe",
  ],
  pureTransformation: [
    "no-large-anonymous-flow",
    "no-effect-in-flow",
    "prefer-named-flow",
    "prefer-flow-for-pure-pipeline",
  ],
  behaviorDecoration: [
    "prefer-pipe-for-behavior",
    "prefer-decorated-effect-before-gen",
    "no-workflow-in-behavior-pipe",
  ],
  styleSeparation: [
    "no-mixed-pillar-function",
    "no-clever-effect-expression",
    "prefer-extracted-concept",
  ],
  serviceAndLayerArchitecture: [
    "prefer-effect-service",
    "no-layer-provide-in-service-definition",
    "require-service-accessors",
    "require-service-dependencies",
    "no-namespace-effect-import",
    "no-manual-service-object-export",
    "no-layer-merge-in-request-handler",
    "no-service-method-returning-promise",
    "prefer-layer-pipe",
    "no-inline-layer-provide-in-program",
    "prefer-layer-mergeall-for-infrastructure",
    "no-service-layer-scatter",
  ],
  platformAndBoundaryHygiene: [
    "no-hidden-effect-execution",
    "no-boundary-try-catch-without-effect-map",
    "no-node-fs-in-effect-code",
    "no-json-parse-without-schema",
    "no-date-now-in-effect",
    "no-node-platform-in-shared-code",
    "no-process-env-direct-read",
  ],
  testingObservabilityAndQa: [
    "no-console-in-effect-flow",
    "no-effect-log-without-structured-context",
    "require-span-on-public-service-method",
    "no-runpromise-in-non-async-test-body",
    "require-effect-flip-for-error-test",
    "no-test-mock-layer-when-default-available",
  ],
} as const;

const exportedRuleGroups = {
  reactAndRuntimeBoundaries: reactAndRuntimeBoundariesRules,
  effectComposition: effectCompositionRules,
  concurrencySafety: concurrencySafetyRules,
  resourceLifetime: resourceLifetimeRules,
  pipelineShapeAndSequencing: pipelineShapeAndSequencingRules,
  branchingAndLocalControlFlow: branchingAndLocalControlFlowRules,
  optionMatchAndDataNormalization: optionMatchAndDataNormalizationRules,
  atomStateAndPlatformBoundaries: atomStateAndPlatformBoundariesRules,
  domainModeling: domainModelingRules,
  errorModeling: errorModelingRules,
  effectFlow: effectFlowRules,
  pureTransformation: pureTransformationRules,
  behaviorDecoration: behaviorDecorationRules,
  styleSeparation: styleSeparationRules,
  serviceAndLayerArchitecture: serviceAndLayerArchitectureRules,
  platformAndBoundaryHygiene: platformAndBoundaryHygieneRules,
  testingObservabilityAndQa: testingObservabilityAndQaRules,
} as const;

const exportedPresets = {
  reactAndRuntimeBoundaries,
  effectComposition,
  concurrencySafety,
  resourceLifetime,
  pipelineShapeAndSequencing,
  branchingAndLocalControlFlow,
  optionMatchAndDataNormalization,
  atomStateAndPlatformBoundaries,
  domainModeling,
  errorModeling,
  effectFlow,
  pureTransformation,
  behaviorDecoration,
  styleSeparation,
  serviceAndLayerArchitecture,
  platformAndBoundaryHygiene,
  testingObservabilityAndQa,
} as const;

describe("linteffect config exports", () => {
  it("keeps positional boolean checks standalone in both majors", () => {
    const id = "linteffect/no-positional-boolean-literal";
    for (const rules of [allRules, effect3.allRules]) {
      expect(rules).toHaveProperty(id, "error");
    }
    for (const config of [recommended, typeAware, ddd, styleSeparation,
      effect3.recommended, effect3.typeAware, effect3.ddd, effect3.styleSeparation]) {
      expect(config.rules).not.toHaveProperty(id);
    }
  });

  it("keeps inference-only style restrictions opt in for both supported majors", () => {
    for (const config of [recommended, effect3.recommended]) {
      for (const name of ["no-effect-fn-generator", "no-manual-effect-channels", "no-effect-type-alias"]) {
        expect(config.rules).not.toHaveProperty(`linteffect/${name}`);
      }
    }
    for (const config of [effectComposition, effect3.effectComposition]) {
      for (const name of ["no-effect-fn-generator", "no-manual-effect-channels", "no-effect-type-alias"]) {
        expect(config.rules).toHaveProperty(`linteffect/${name}`);
        expect(plugin.rules).toHaveProperty(name);
      }
    }
  });
  it("default maps select four and legacy maps select three", () => {
    expect(recommended.rules["linteffect/no-catchall-generic-rethrow"]).toEqual(["error", { effectVersion: 4 }]);
    expect(effect3.recommended.rules["linteffect/no-catchall-generic-rethrow"]).toEqual(["error", { effectVersion: 3 }]);
    expect(recommended.rules["linteffect/no-effect-fail-error-message"]).toBe("error");
    expect(effect3.recommended.rules["linteffect/no-effect-fail-error-message"]).toBe("error");
  });
  it("legacy namespace exposes every companion and preserves baseline membership", () => {
    expect(Object.keys(effect3.ruleGroups).sort()).toEqual(Object.keys(ruleGroups).sort());
    expect(Object.keys(effect3.presets).sort()).toEqual(Object.keys(presets).sort());
    for (const [name, names] of Object.entries(groupExpectations)) {
      const legacy = effect3 as unknown as Record<string, any>;
      expect(Object.keys(legacy[`${name}Rules`]).sort()).toEqual(names.map((id) => `linteffect/${id}`).sort());
      expect(legacy[name].rules).toEqual(legacy[`${name}Rules`]);
      expect(legacy[name].jsPlugins).toBe(effect3.jsPlugins);
    }
    expect(Object.keys(effect3.allRules).sort()).toEqual(Object.keys(plugin.rules)
      .filter(id => !(currentOnlyRules as readonly string[]).includes(id)).map(id => `linteffect/${id}`).sort());
    expect(effect3.ddd.rules).toEqual({ ...effect3.domainModelingRules, ...effect3.errorModelingRules });
  });
  it("allRules excludes v4-inapplicable rules without removing registration", () => {
    expect(allRules["linteffect/no-fromnullable-nullish-coalesce"]).toEqual(["error", { effectVersion: 4 }]);
    for (const name of ["require-service-accessors", "require-service-dependencies", "no-effect-async", "no-effect-orElse-ladder", "no-runtime-runfork"]) {
      expect(allRules).not.toHaveProperty(`linteffect/${name}`);
      expect(effect3.allRules).toHaveProperty(`linteffect/${name}`);
      expect(plugin.rules).toHaveProperty(name);
    }
  });
  it("strict exclusions survive both majors and typeAware remains opt in", () => {
    for (const config of [recommended, effect3.recommended]) {
      expect(config).not.toHaveProperty("options");
      expect(config.rules).not.toHaveProperty("linteffect/no-early-catchall-null");
      expect(config.rules).not.toHaveProperty("linteffect/no-unscoped-background-fiber");
    }
    expect(effect3.typeAware.options).toEqual({ typeAware: true });
    expect(effect3.typeAware.rules).toEqual(effect3.recommendedRules);
    expect(effect3.jsPlugins).toBe(recommended.jsPlugins);
  });
  it("exports a recommended config with plugin loading and enabled rules", () => {
    expect(recommended.jsPlugins as unknown).toEqual(expectedJsPlugins);
    expect(recommended.rules).toEqual(recommendedRules);

    for (const ruleName of [
      "no-manual-deferred-coordination",
      "no-yield-with-held-semaphore-permit",
      "no-yield-with-held-mutable-ref",
      "no-unscoped-background-fiber",
      "no-early-catchall-null",
      "no-empty-error-tag",
      "no-business-logic-in-pipe",
      "prefer-flow-for-pure-pipeline",
      "no-request-scoped-long-lived-resource",
      "no-global-resource-singleton",
      "no-nested-acquire-release",
      "no-missing-layer-provision-at-run",
    ]) {
      expect(recommended.rules).not.toHaveProperty(`linteffect/${ruleName}`);
    }

    expect(recommended.rules).toHaveProperty("linteffect/no-exception-domain-error", ["error", { effectVersion: 4 }]);
    expect(recommended.rules).not.toHaveProperty("linteffect/no-expected-state-as-error");
    expect(recommended.rules).toHaveProperty("linteffect/no-manual-resource-close", ["error", { effectVersion: 4 }]);
    expect(recommended.rules).toHaveProperty("linteffect/no-unbound-scope", ["error", { effectVersion: 4 }]);
    expect(recommended.rules).toHaveProperty("linteffect/no-resource-without-acquire-release", ["error", { effectVersion: 4 }]);
    expect(recommended.rules).toHaveProperty("linteffect/no-run-with-open-resource", ["error", { effectVersion: 4 }]);
    expect(recommended.rules).not.toHaveProperty("linteffect/no-resource-succeed-escape");

    expect(severities(effect3.recommended.rules)).toEqual({
      "linteffect/no-react-state": "error",
      "linteffect/no-if-statement": "error",
      "linteffect/no-switch-statement": "error",
      "linteffect/no-effect-as": "error",
      "linteffect/no-effect-do": "error",
      "linteffect/no-effect-bind": "error",
      "linteffect/no-runtime-runfork": "error",
      "linteffect/no-effect-async": "error",
      "linteffect/prevent-dynamic-imports": "error",
      "linteffect/no-nested-effect-call": "error",
      "linteffect/no-effect-ladder": "error",
      "linteffect/no-flatmap-ladder": "error",
      "linteffect/no-pipe-ladder": "error",
      "linteffect/no-call-tower": "error",
      "linteffect/no-effect-orElse-ladder": "error",
      "linteffect/no-ternary": "error",
      "linteffect/no-return-null": "error",
      "linteffect/no-option-as": "error",
      "linteffect/no-effect-never": "error",
      "linteffect/no-arrow-ladder": "error",
      "linteffect/no-branch-in-object": "error",
      "linteffect/no-iife-wrapper": "error",
      "linteffect/no-return-in-arrow": "error",
      "linteffect/no-return-in-callback": "error",
      "linteffect/no-effect-sync-console": "error",
      "linteffect/no-console-in-effect-flow": "error",
      "linteffect/no-effect-log-without-structured-context": "error",
      "linteffect/require-span-on-public-service-method": "error",
      "linteffect/no-nested-effect-gen": "error",
      "linteffect/no-match-void-branch": "error",
      "linteffect/no-match-effect-branch": "error",
      "linteffect/warn-effect-sync-wrapper": "error",
      "linteffect/no-effect-side-effect-wrapper": "error",
      "linteffect/no-effect-all-step-sequencing": "error",
      "linteffect/no-try-catch": "error",
      "linteffect/no-effect-wrapper-alias": "error",
      "linteffect/no-exception-domain-error": "error",
      "linteffect/no-effect-fail-error-message": "error",
      "linteffect/no-catchall-generic-rethrow": "error",
      "linteffect/no-log-only-error-handling": "error",
      "linteffect/no-wrapgraphql-catchall": "error",
      "linteffect/no-render-side-effects": "error",
      "linteffect/no-atom-registry-effect-sync": "error",
      "linteffect/no-family-collection-read": "error",
      "linteffect/no-inline-runtime-provide": "error",
      "linteffect/no-naked-object-state-update": "error",
      "linteffect/no-effect-succeed-variable": "error",
      "linteffect/no-model-overlay-cast": "error",
      "linteffect/no-unknown-boolean-coercion-helper": "error",
      "linteffect/no-fromnullable-nullish-coalesce": "error",
      "linteffect/no-option-boolean-normalization": "error",
      "linteffect/no-string-sentinel-return": "error",
      "linteffect/no-string-sentinel-const": "error",
      "linteffect/no-raw-domain-id-alias": "error",
      "linteffect/no-boolean-domain-flag": "error",
      "linteffect/no-magic-domain-string": "error",
      "linteffect/no-raw-domain-primitive-params": "error",
      "linteffect/no-raw-time-domain-field": "error",
      "linteffect/no-overloaded-options-object": "error",
      "linteffect/no-domain-logic-in-conditional": "error",
      "linteffect/no-implicit-state-machine-object": "error",
      "linteffect/no-adhoc-domain-error": "error",
      "linteffect/no-domain-meaning-by-folder-only": "error",
      "linteffect/no-new-date-in-domain-logic": "error",
      "linteffect/no-yield-without-star-in-effect-gen": "error",
      "linteffect/no-async-effect-combinator-callback": "error",
      "linteffect/no-run-effect-outside-boundary": "error",
      "linteffect/no-throw-in-effect-logic": "error",
      "linteffect/no-or-die-outside-boundary": "error",
      "linteffect/no-swallowed-catch-all": "error",
      "linteffect/no-effect-ignore": "error",
      "linteffect/no-try-catch-in-effect-logic": "error",
      "linteffect/no-promise-api-in-effect-logic": "error",
      "linteffect/no-public-generic-effect-error": "error",
      "linteffect/no-unbounded-effect-all": "error",
      "linteffect/no-fire-and-forget-fork": "error",
      "linteffect/no-fork-in-loop": "error",
      "linteffect/no-race-without-cleanup": "error",
      "linteffect/no-unobserved-fiber": "error",
      "linteffect/no-unbounded-concurrent-retry": "error",
      "linteffect/no-blocking-call-in-effect": "error",
      "linteffect/no-promise-concurrency-in-effect": "error",
      "linteffect/no-shared-mutable-state-across-fibers": "error",
      "linteffect/no-timeout-with-noninterruptible-promise": "error",
      "linteffect/no-uninterruptible-concurrent-region": "error",
      "linteffect/no-unbounded-queue-or-pubsub": "error",
      "linteffect/no-global-mutable-concurrency-state": "error",
      "linteffect/no-acquire-without-scoped-release": "error",
      "linteffect/no-manual-resource-close": "error",
      "linteffect/no-unbound-scope": "error",
      "linteffect/no-resource-without-acquire-release": "error",
      "linteffect/no-run-with-open-resource": "error",
      "linteffect/no-piped-yield-in-gen": "error",
      "linteffect/no-gen-for-mapping": "error",
      "linteffect/prefer-gen-for-workflow": "error",
      "linteffect/no-large-anonymous-flow": "error",
      "linteffect/no-effect-in-flow": "error",
      "linteffect/prefer-named-flow": "error",
      "linteffect/prefer-pipe-for-behavior": "error",
      "linteffect/prefer-decorated-effect-before-gen": "error",
      "linteffect/no-workflow-in-behavior-pipe": "error",
      "linteffect/no-mixed-pillar-function": "error",
      "linteffect/no-clever-effect-expression": "error",
      "linteffect/prefer-extracted-concept": "error",
      "linteffect/prefer-effect-service": "error",
      "linteffect/no-layer-provide-in-service-definition": "error",
      "linteffect/require-service-accessors": "error",
      "linteffect/require-service-dependencies": "error",
      "linteffect/no-namespace-effect-import": "error",
      "linteffect/no-manual-service-object-export": "error",
      "linteffect/no-layer-merge-in-request-handler": "error",
      "linteffect/no-service-method-returning-promise": "error",
      "linteffect/prefer-layer-pipe": "error",
      "linteffect/no-inline-layer-provide-in-program": "error",
      "linteffect/prefer-layer-mergeall-for-infrastructure": "error",
      "linteffect/no-service-layer-scatter": "error",
      "linteffect/no-hidden-effect-execution": "error",
      "linteffect/no-boundary-try-catch-without-effect-map": "error",
      "linteffect/no-node-fs-in-effect-code": "error",
      "linteffect/no-json-parse-without-schema": "error",
      "linteffect/no-date-now-in-effect": "error",
      "linteffect/no-node-platform-in-shared-code": "error",
      "linteffect/no-process-env-direct-read": "error",
    });
  });

  it("exports an opt-in type-aware config without compiler diagnostics", () => {
    expect(typeAware.options).toEqual({ typeAware: true });
    expect(typeAware.options).not.toHaveProperty("typeCheck");
    expect(typeAware.jsPlugins as unknown).toEqual(expectedJsPlugins);
    expect(typeAware.rules).toEqual(recommendedRules);
  });

  it("keeps the allRules export aligned with plugin rules", () => {
    expect(Object.keys(allRules).sort()).toEqual(
      Object.keys(plugin.rules)
        .filter((name) => !(legacyOnlyRules as readonly string[]).includes(name))
        .map((ruleName) => `linteffect/${ruleName}`)
        .sort(),
    );
    expect(Object.values(severities(allRules)).every((severity) => severity === "error")).toBe(true);
  });

  it("exports named rule groups for every documented README group", () => {
    for (const [groupName, ruleNames] of Object.entries(groupExpectations)) {
      expect(exportedRuleGroups[groupName as keyof typeof exportedRuleGroups] as ComparableRules).toEqual(
        rulesFor([...ruleNames]),
      );
    }

    expect(ruleGroups).toEqual({
      ...exportedRuleGroups,
      ddd: dddRules,
      dddStrict: dddStrictRules,
      functionalStrict: functionalStrictRules,
    });
  });

  it("exports config-shaped presets for every rule group", () => {
    for (const [groupName, groupPreset] of Object.entries(exportedPresets)) {
      expect(groupPreset.jsPlugins as unknown).toEqual(expectedJsPlugins);
      expect(groupPreset.rules as ComparableRules).toEqual(
        exportedRuleGroups[groupName as keyof typeof exportedRuleGroups] as ComparableRules,
      );
    }

    expect(ddd).not.toBe(domainModeling);
    expect(ddd.rules as ComparableRules).toEqual({
      ...domainModelingRules,
      ...errorModelingRules,
    });
    expect(presets).toEqual({
      recommended,
      typeAware,
      ...exportedPresets,
      ddd,
      dddStrict,
      functionalStrict,
    });
  });
});
