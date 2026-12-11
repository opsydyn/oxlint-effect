import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { domainModelingRules } from "../src/index.ts";

const repoRoot = path.resolve(import.meta.dir, "..");
const fixtureRoot = path.join(repoRoot, "tests", "fixtures", "oxlint");
const examplesConfig = "../../../examples/oxlint.config.ts";
const foundations = "../../../examples/shared/ddd-foundations";
const oxlintBin = path.join(repoRoot, "node_modules", ".bin", "oxlint");

function runOxlint(fileName: string, configFileName = "oxlint.config.ts") {
  const result = spawnSync(
    oxlintBin,
    [
      "--config",
      path.join(fixtureRoot, configFileName),
      path.join(fixtureRoot, fileName),
    ],
    {
      cwd: repoRoot,
      encoding: "utf8",
    },
  );

  return {
    status: result.status ?? 1,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
  };
}

describe("linteffect oxlint integration", () => {
  it("scopes all domain modeling checks to configured paths without requiring imports", () => {
    const bad = runOxlint(`${foundations}/domain/orders.bad.ts`, examplesConfig);
    expect(bad.status).toBe(1);
    expect([...bad.output.matchAll(/linteffect\(([^)]+)\)/g)].map(match => `linteffect/${match[1]}`).sort())
      .toEqual(Object.keys(domainModelingRules).sort());
    expect(runOxlint(`${foundations}/transport/orders.good.ts`, examplesConfig).status).toBe(0);
    expect(runOxlint(`${foundations}/domain/orders.good.ts`, examplesConfig).status).toBe(0);
    expect(runOxlint(`${foundations}/domain/orders.bad.ts`).status).toBe(0);
  });

  it("follows imported Effect calls and public types, excluding shadowed names", () => {
    const bad = runOxlint(`${foundations}/domain/bindings.bad.ts`, examplesConfig);
    expect(bad.status).toBe(1);
    expect([...bad.output.matchAll(/linteffect\(([^)]+)\)/g)].map(match => match[1]).sort()).toEqual([
      "no-adhoc-domain-error", "no-adhoc-domain-error", "no-adhoc-domain-error",
      "no-effect-fail-error-message", "no-error-as-public-effect-error", "no-expected-state-as-error",
      "no-mixed-effect-error-shapes", "no-unknown-public-error-channel",
    ]);
    expect(runOxlint(`${foundations}/domain/bindings.good.ts`, examplesConfig).status).toBe(0);
  });

  it("keeps real Schema literals, discriminants and typeof guards clean without exempting lookalikes", () => {
    const bad = runOxlint(`${foundations}/domain/vocabulary.bad.ts`, examplesConfig);
    expect(bad.status).toBe(1);
    expect([...bad.output.matchAll(/linteffect\(([^)]+)\)/g)].map(match => match[1]).sort()).toEqual([
      "no-magic-domain-string", "no-magic-domain-string",
      "no-positional-boolean-literal", "no-positional-boolean-literal",
    ]);
    expect(runOxlint(`${foundations}/domain/vocabulary.good.ts`, examplesConfig).status).toBe(0);
  });

  it("reports bare boolean arguments without requiring an Effect import", () => {
    const config = "oxlint.boolean-blindness.config.ts";
    const directory = "../../../examples/shared/boolean-blindness";
    const bad = runOxlint(`${directory}/positional.bad.ts`, config);
    expect(bad.status).toBe(1);
    expect(bad.output.match(/linteffect\(no-positional-boolean-literal\)/g)).toHaveLength(4);
    const good = runOxlint(`${directory}/positional.good.ts`, config);
    expect(good.status).toBe(0);
    expect(good.output).not.toContain("linteffect(no-positional-boolean-literal)");
  });

  it("checks configured lifecycle flag pairs in Effect schemas", () => {
    const result = runOxlint("schema-state-flags.ts", "oxlint.schema-state-flags.config.ts");
    expect(result.status).toBe(1);
    expect([...result.output.matchAll(/linteffect\(([^)]+)\)/g)].map(match => match[1])).toEqual([
      "no-implicit-state-machine-object",
      "no-implicit-state-machine-object",
    ]);
    expect(result.output).toContain("lifecycle flags open and asking");
    expect(result.output).toContain("lifecycle flags pending and complete");
    expect(runOxlint("schema-state-flags.ts").output).not.toContain(
      "linteffect(no-implicit-state-machine-object)",
    );
  });

  it("retains exact explicitly opted-in style diagnostics", () => {
    const result = runOxlint("policy-recalibration.ts", "oxlint.policy-style.config.ts");
    expect(result.status).toBe(1);
    expect([...result.output.matchAll(/linteffect\(([^)]+)\)/g)].map(match => match[1]).sort()).toEqual([
      "no-effect-fn-generator", "no-effect-type-alias",
      "no-manual-effect-channels", "no-manual-effect-channels", "no-manual-effect-channels",
    ]);
  });
  it("reports explicit unbounded budgets but not sequential or opaque controls", () => {
    const result = runOxlint("concurrency-policy.ts", "oxlint.concurrency-policy.config.ts");
    expect(result.status).toBe(1);
    expect([...result.output.matchAll(/linteffect\(([^)]+)\)/g)].map(match => match[1]).sort()).toEqual([
      "no-unbounded-concurrent-retry", "no-unbounded-effect-all", "no-unbounded-effect-all",
    ]);
  });
  it("accepts traced generator functions and explicit service contracts under recommended", () => {
    const result = runOxlint("policy-recalibration.ts", "oxlint.policy-recalibration.config.ts");
    expect(result.output).not.toContain("linteffect(");
    expect(result.status).toBe(0);
  });
  it("reports exactly the Resource Lifetime Slice 1 diagnostics", () => {
    const result = runOxlint(
      "resource-lifetime-slice-1.ts",
      "oxlint.resource-lifetime-slice-1.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-manual-resource-close",
      "no-resource-succeed-escape",
      "no-unbound-scope",
    ]);
  });

  it("reports exactly the Slice 7 concurrency safety diagnostics", () => {
    const result = runOxlint(
      "concurrency-safety-slice-7.ts",
      "oxlint.concurrency-slice-7.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-acquire-without-scoped-release",
      "no-acquire-without-scoped-release",
      "no-manual-deferred-coordination",
    ]);
  });

  it("reports exactly the Error Modeling Slice 1 diagnostics", () => {
    const result = runOxlint(
      "error-modeling-slice-1.ts",
      "oxlint.error-modeling-slice-1.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-error-as-public-effect-error",
      "no-mixed-effect-error-shapes",
      "no-unknown-public-error-channel",
    ]);
  });

  it("reports exactly the Error Modeling Slice 2 diagnostics", () => {
    const result = runOxlint(
      "error-modeling-slice-2.ts",
      "oxlint.error-modeling-slice-2.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-catchall-generic-rethrow",
      "no-effect-fail-error-message",
      "no-effect-fail-error-message",
      "no-log-only-error-handling",
      "no-log-only-error-handling",
    ]);
  });

  it("reports exactly the Error Modeling Slice 3 diagnostics", () => {
    const result = runOxlint(
      "error-modeling-slice-3.ts",
      "oxlint.error-modeling-slice-3.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-early-catchall-null",
      "no-early-catchall-null",
      "no-early-catchall-null",
      "no-exception-domain-error",
      "no-expected-state-as-error",
      "no-expected-state-as-error",
    ]);
  });

  it("reports exactly the Error Modeling Slice 4 diagnostics", () => {
    const result = runOxlint(
      "error-modeling-slice-4.ts",
      "oxlint.error-modeling-slice-4.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-empty-error-tag",
      "no-empty-error-tag",
      "no-empty-error-tag",
    ]);
  });

  it("reports exactly the Effect Flow Slice 2 diagnostics", () => {
    const result = runOxlint(
      "effect-flow-slice-2.ts",
      "oxlint.effect-flow-slice-2.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual(["no-business-logic-in-pipe"]);
  });

  it("reports exactly the Pure Transformation Slice 2 diagnostics", () => {
    const result = runOxlint(
      "pure-transformation-slice-2.ts",
      "oxlint.pure-transformation-slice-2.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual(["prefer-flow-for-pure-pipeline"]);
  });

  it("reports exactly the Resource Lifetime Slice 2 diagnostics", () => {
    const result = runOxlint(
      "resource-lifetime-slice-2.ts",
      "oxlint.resource-lifetime-slice-2.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-nested-acquire-release",
      "no-resource-without-acquire-release",
    ]);
  });

  it("reports exactly the Resource Lifetime Slice 3 diagnostics", () => {
    const result = runOxlint(
      "resource-lifetime-slice-3.ts",
      "oxlint.resource-lifetime-slice-3.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-global-resource-singleton",
      "no-request-scoped-long-lived-resource",
      "no-run-with-open-resource",
    ]);
  });

  it("reports exactly the Resource Lifetime Slice 4 diagnostics", () => {
    const result = runOxlint(
      "resource-lifetime-slice-4.ts",
      "oxlint.resource-lifetime-slice-4.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual(["no-missing-layer-provision-at-run"]);
  });

  it("reports exactly the Slice 6 concurrency safety diagnostics", () => {
    const result = runOxlint(
      "concurrency-safety-slice-6.ts",
      "oxlint.concurrency-slice-6.config.ts",
    );
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-unscoped-background-fiber",
      "no-yield-with-held-mutable-ref",
      "no-yield-with-held-semaphore-permit",
      "no-yield-with-held-semaphore-permit",
    ]);
  });

  it("reports linteffect diagnostics through the oxlint CLI", () => {
    const result = runOxlint("invalid.ts");

    expect(result.status).toBe(1);
    expect(result.output).toContain("linteffect(no-react-state)");
    expect(result.output).toContain("linteffect(no-effect-as)");
    expect(result.output).toContain("linteffect(no-effect-bind)");
    expect(result.output).toContain("linteffect(no-runtime-runfork)");
    expect(result.output).toContain("linteffect(no-effect-async)");
    expect(result.output).toContain("linteffect(prevent-dynamic-imports)");
    expect(result.output).toContain("linteffect(no-nested-effect-call)");
    expect(result.output).toContain("linteffect(no-effect-ladder)");
    expect(result.output).toContain("linteffect(no-flatmap-ladder)");
    expect(result.output).toContain("linteffect(no-pipe-ladder)");
    expect(result.output).toContain("linteffect(no-call-tower)");
    expect(result.output).toContain("linteffect(no-effect-orElse-ladder)");
    expect(result.output).toContain("linteffect(no-ternary)");
    expect(result.output).toContain("linteffect(no-return-null)");
    expect(result.output).toContain("linteffect(no-option-as)");
    expect(result.output).toContain("linteffect(no-effect-never)");
    expect(result.output).toContain("linteffect(no-arrow-ladder)");
    expect(result.output).toContain("linteffect(no-branch-in-object)");
    expect(result.output).toContain("linteffect(no-iife-wrapper)");
    expect(result.output).toContain("linteffect(no-return-in-arrow)");
    expect(result.output).toContain("linteffect(no-return-in-callback)");
    expect(result.output).toContain("linteffect(no-effect-fn-generator)");
    expect(result.output).toContain("linteffect(no-effect-sync-console)");
    expect(result.output).toContain("linteffect(no-nested-effect-gen)");
    expect(result.output).toContain("linteffect(no-match-void-branch)");
    expect(result.output).toContain("linteffect(no-match-effect-branch)");
    expect(result.output).toContain("linteffect(warn-effect-sync-wrapper)");
    expect(result.output).toContain("linteffect(no-effect-side-effect-wrapper)");
    expect(result.output).toContain("linteffect(no-effect-all-step-sequencing)");
    expect(result.output).toContain("linteffect(no-try-catch)");
    expect(result.output).toContain("linteffect(no-effect-wrapper-alias)");
    expect(result.output).toContain("linteffect(no-manual-effect-channels)");
    expect(result.output).toContain("linteffect(no-wrapgraphql-catchall)");
    expect(result.output).toContain("linteffect(no-render-side-effects)");
    expect(result.output).toContain("linteffect(no-atom-registry-effect-sync)");
    expect(result.output).toContain("linteffect(no-family-collection-read)");
    expect(result.output).toContain("linteffect(no-inline-runtime-provide)");
    expect(result.output).toContain("linteffect(no-naked-object-state-update)");
    expect(result.output).toContain("linteffect(no-effect-succeed-variable)");
    expect(result.output).toContain("linteffect(no-effect-type-alias)");
    expect(result.output).toContain("linteffect(no-model-overlay-cast)");
    expect(result.output).toContain("linteffect(no-unknown-boolean-coercion-helper)");
    expect(result.output).toContain("linteffect(no-fromnullable-nullish-coalesce)");
    expect(result.output).toContain("linteffect(no-option-boolean-normalization)");
    expect(result.output).toContain("linteffect(no-string-sentinel-return)");
    expect(result.output).toContain("linteffect(no-string-sentinel-const)");
    expect(result.output).toContain("linteffect(no-raw-domain-id-alias)");
    expect(result.output).toContain("linteffect(no-boolean-domain-flag)");
    expect(result.output).toContain("linteffect(no-magic-domain-string)");
    expect(result.output).toContain("linteffect(no-raw-domain-primitive-params)");
    expect(result.output).toContain("linteffect(no-raw-time-domain-field)");
    expect(result.output).toContain("linteffect(no-overloaded-options-object)");
    expect(result.output).toContain("linteffect(no-domain-logic-in-conditional)");
    expect(result.output).toContain("linteffect(no-implicit-state-machine-object)");
    expect(result.output).toContain("linteffect(no-adhoc-domain-error)");
    expect(result.output).toContain("linteffect(no-domain-meaning-by-folder-only)");
    expect(result.output).toContain("linteffect(no-yield-without-star-in-effect-gen)");
    expect(result.output).toContain("linteffect(no-async-effect-combinator-callback)");
    expect(result.output).toContain("linteffect(no-run-effect-outside-boundary)");
    expect(result.output).toContain("linteffect(no-throw-in-effect-logic)");
    expect(result.output).toContain("linteffect(no-or-die-outside-boundary)");
    expect(result.output).toContain("linteffect(no-swallowed-catch-all)");
    expect(result.output).toContain("linteffect(no-effect-ignore)");
    expect(result.output).toContain("linteffect(no-try-catch-in-effect-logic)");
    expect(result.output).toContain("linteffect(no-promise-api-in-effect-logic)");
    expect(result.output).toContain("linteffect(no-public-generic-effect-error)");
    expect(result.output).toContain("linteffect(no-unbounded-effect-all)");
    expect(result.output).toContain("linteffect(no-fire-and-forget-fork)");
    expect(result.output).toContain("linteffect(no-fork-in-loop)");
    expect(result.output).toContain("linteffect(no-race-without-cleanup)");
    expect(result.output).toContain("linteffect(no-unobserved-fiber)");
    expect(result.output).toContain("linteffect(no-unbounded-concurrent-retry)");
    expect(result.output).toContain("linteffect(no-blocking-call-in-effect)");
    expect(result.output).toContain("linteffect(no-promise-concurrency-in-effect)");
    expect(result.output).toContain("linteffect(no-shared-mutable-state-across-fibers)");
    expect(result.output).toContain("linteffect(no-timeout-with-noninterruptible-promise)");
    expect(result.output).toContain("linteffect(no-uninterruptible-concurrent-region)");
    expect(result.output).toContain("linteffect(no-unbounded-queue-or-pubsub)");
    expect(result.output).toContain("linteffect(no-global-mutable-concurrency-state)");
    expect(result.output).toContain("linteffect(no-piped-yield-in-gen)");
    expect(result.output).toContain("linteffect(no-gen-for-mapping)");
    expect(result.output).toContain("linteffect(prefer-gen-for-workflow)");
    expect(result.output).toContain("linteffect(no-large-anonymous-flow)");
    expect(result.output).toContain("linteffect(no-effect-in-flow)");
    expect(result.output).toContain("linteffect(prefer-named-flow)");
    expect(result.output).toContain("linteffect(prefer-pipe-for-behavior)");
    expect(result.output).toContain("linteffect(prefer-decorated-effect-before-gen)");
    expect(result.output).toContain("linteffect(no-workflow-in-behavior-pipe)");
    expect(result.output).toContain("linteffect(no-mixed-pillar-function)");
    expect(result.output).toContain("linteffect(no-clever-effect-expression)");
    expect(result.output).toContain("linteffect(prefer-extracted-concept)");
    expect(result.output).toContain("linteffect(prefer-effect-service)");
    expect(result.output).toContain("linteffect(no-layer-provide-in-service-definition)");
    expect(result.output).toContain("linteffect(require-service-accessors)");
    expect(result.output).toContain("linteffect(require-service-dependencies)");
    expect(result.output).toContain("linteffect(no-namespace-effect-import)");
    expect(result.output).toContain("linteffect(no-manual-service-object-export)");
    expect(result.output).toContain("linteffect(no-layer-merge-in-request-handler)");
    expect(result.output).toContain("linteffect(no-service-method-returning-promise)");
    expect(result.output).toContain("linteffect(prefer-layer-pipe)");
    expect(result.output).toContain("linteffect(no-inline-layer-provide-in-program)");
    expect(result.output).toContain("linteffect(prefer-layer-mergeall-for-infrastructure)");
    expect(result.output).toContain("linteffect(no-service-layer-scatter)");
    expect(result.output).toContain("linteffect(no-node-fs-in-effect-code)");
    expect(result.output).toContain("linteffect(no-json-parse-without-schema)");
    expect(result.output).toContain("linteffect(no-date-now-in-effect)");
  });

  it("allows a clean Effect-style fixture", () => {
    const result = runOxlint("valid.ts");

    expect(result.status).toBe(0);
    expect(result.output).not.toContain("linteffect(");
  });

  it("reports every supported Node fs module form through the CLI", () => {
    const result = runOxlint("platform-boundary-node-fs.ts");
    const diagnostics = result.output.match(/linteffect\(no-node-fs-in-effect-code\)/g);

    expect(result.status).toBe(1);
    expect(diagnostics).toHaveLength(4);
    expect(result.output).toContain("fs/promises");
    expect(result.output).toContain("node:fs/promises");
  });

  it("reports all platform boundary diagnostics, including terminal process.env, in shared code", () => {
    const result = runOxlint("platform-boundary-shared.ts");
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(result.output).toContain("linteffect(no-node-platform-in-shared-code)");
    expect(result.output).toContain("linteffect(no-process-env-direct-read)");
    expect(result.output).toContain("linteffect(no-hidden-effect-execution)");
    expect(ruleIds).toEqual([
      "no-hidden-effect-execution",
      "no-node-platform-in-shared-code",
      "no-process-env-direct-read",
    ]);
  });

  it("allows platform boundary APIs in the default server path", () => {
    const result = runOxlint("server/platform-boundary-allowed.ts");

    expect(result.status).toBe(0);
    expect(result.output).not.toContain("linteffect(no-node-platform-in-shared-code)");
    expect(result.output).not.toContain("linteffect(no-process-env-direct-read)");
    expect(result.output).not.toContain("linteffect(no-hidden-effect-execution)");
  });

  it("allows platform boundary APIs in configured custom paths", () => {
    const result = runOxlint(
      "custom-boundary/platform-boundary-allowed.ts",
      "oxlint.custom-boundary.config.ts",
    );

    expect(result.status).toBe(0);
    expect(result.output).not.toContain("linteffect(no-node-platform-in-shared-code)");
    expect(result.output).not.toContain("linteffect(no-process-env-direct-read)");
    expect(result.output).not.toContain("linteffect(no-hidden-effect-execution)");
  });

  it("reports only domain Date construction in shared Effect code", () => {
    const result = runOxlint("platform-time-invalid.ts", "oxlint.platform-slice-3.config.ts");
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual(["no-new-date-in-domain-logic"]);
  });

  it("reports only unmapped try/catch blocks at boundaries", () => {
    const result = runOxlint("server/platform-catch-invalid.ts", "oxlint.platform-slice-3.config.ts");
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual(["no-boundary-try-catch-without-effect-map"]);
  });

  it("allows Date construction and mapped catches at boundaries", () => {
    const result = runOxlint(
      "server/platform-time-and-catch-allowed.ts",
      "oxlint.platform-slice-3.config.ts",
    );

    expect(result.status).toBe(0);
    expect(result.output).not.toContain("linteffect(");
  });

  it("reports exactly the testing observability diagnostics through the CLI", () => {
    const result = runOxlint("observability-invalid.ts", "oxlint.observability.config.ts");
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-console-in-effect-flow",
      "no-effect-log-without-structured-context",
      "require-span-on-public-service-method",
    ]);
  });

  it("allows observability-safe Effect code through the CLI", () => {
    const result = runOxlint("observability-valid.ts", "oxlint.observability.config.ts");

    expect(result.status).toBe(0);
    expect(result.output).not.toContain("linteffect(");
  });

  it("reports exactly the strict test-shape diagnostics through the CLI", () => {
    const result = runOxlint("test-shape-invalid.test.ts", "oxlint.test-shape.config.ts");
    const ruleIds = [...result.output.matchAll(/linteffect\(([^)]+)\)/g)]
      .map((match) => match[1])
      .sort();

    expect(result.status).toBe(1);
    expect(ruleIds).toEqual([
      "no-runpromise-in-non-async-test-body",
      "no-test-mock-layer-when-default-available",
      "require-effect-flip-for-error-test",
    ]);
  });

  it("allows strict test-shape-safe Effect tests through the CLI", () => {
    const result = runOxlint("test-shape-valid.test.ts", "oxlint.test-shape.config.ts");

    expect(result.status).toBe(0);
    expect(result.output).not.toContain("linteffect(");
  });

  it("allows imperative branching outside Effect files", () => {
    const result = runOxlint("plain-branching.ts");

    expect(result.status).toBe(0);
    expect(result.output).not.toContain("linteffect(no-if-statement)");
    expect(result.output).not.toContain("linteffect(no-switch-statement)");
  });

  it("reports imperative branching in Effect files", () => {
    const result = runOxlint("effect-branching.ts");

    expect(result.status).toBe(1);
    expect(result.output).toContain("linteffect(no-if-statement)");
    expect(result.output).toContain("linteffect(no-switch-statement)");
  });
});
