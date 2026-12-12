import { spawnSync } from "node:child_process";
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { assertCommandSuccess, assertDiagnosticCounts, assertDiagnosticCountsByFile, diagnosticCounts, diagnosticCountsByFile, qualificationSelection } from "./effect-version-consumer.ts";
import { assertQualificationCoverage, resolveQualificationPath, validateQualificationCases } from "./effect-version-qualification.ts";
import { assertEffectGroupReleaseReady, assertEffectVersionReleaseReady } from "./effect-version-release.ts";
import plugin, { ruleGroups } from "../src/index.ts";

const { majors, requireComplete } = qualificationSelection(process.argv.slice(2));
const repoRoot = resolve(import.meta.dir, "..");
const inventory = await Bun.file(join(repoRoot, "docs/effect-version-inventory.json")).json();
if (requireComplete) {
  assertEffectVersionReleaseReady(Object.keys(plugin.rules), inventory, "2.0.0");
  assertEffectGroupReleaseReady(await Bun.file(join(repoRoot, "docs/effect-version-groups.json")).json(), Object.keys(ruleGroups));
}
const workspace = await mkdtemp(join(tmpdir(), "oxlint-effect-versions-"));

function run(command: string, args: string[], cwd: string, timeout?: number) {
  const result = spawnSync(command, args, {
    cwd, encoding: "utf8", timeout,
    env: { ...process.env, npm_config_cache: join(workspace, "npm-cache"), npm_config_ignore_scripts: "true" },
  });
  if (result.error) throw new Error(`Could not execute ${command}: ${result.error.message}`);
  return { status: result.status, output: `${result.stdout}${result.stderr}`, stdout: result.stdout };
}

async function installedVersions(root: string): Promise<Record<string, string>> {
  const versions: Record<string, string> = {};
  async function scan(modules: string) {
    const entries = await readdir(modules, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const path = join(modules, entry.name);
      if (entry.name.startsWith("@")) { await scan(path); continue; }
      const file = Bun.file(join(path, "package.json"));
      if (await file.exists()) versions[path.slice(root.length + 1)] = (await file.json()).version;
      await scan(join(path, "node_modules"));
    }
  }
  await scan(join(root, "node_modules"));
  return versions;
}

function verifyLint(root: string, config: string, files: string[], expected: unknown, status: number, expectedByFile?: Record<string, Record<string, number>>) {
  const result = run(join(root, "node_modules/.bin/oxlint"), ["--format", "json", "--config", config, ...files], root);
  if (result.status !== status) throw new Error(`Lint expected exit ${status}, received ${result.status}:\n${result.output}`);
  try {
    assertDiagnosticCounts(diagnosticCounts(result.stdout), expected);
    if (expectedByFile) assertDiagnosticCountsByFile(diagnosticCountsByFile(result.stdout), expectedByFile);
  }
  catch (error) { throw new Error(`Lint diagnostic gate failed:\n${result.output}`, { cause: error }); }
}

try {
  const pack = run("npm", ["pack", "--json", "--pack-destination", workspace], repoRoot);
  assertCommandSuccess(pack, "npm pack");
  const packed: unknown = JSON.parse(pack.stdout);
  if (!Array.isArray(packed) || packed.length !== 1 || typeof packed[0]?.filename !== "string" || basename(packed[0].filename) !== packed[0].filename) throw new Error("npm pack returned an invalid tarball filename");
  const tarball = join(workspace, packed[0].filename);
  const rootPackage = await Bun.file(join(repoRoot, "package.json")).json();
  for (const major of majors) {
    const root = join(workspace, `effect${major}`);
    await cp(join(repoRoot, `examples/effect${major}-consumer`), root, { recursive: true, filter: (path) => !path.split(/[\\/]/).includes("node_modules") });
    const originalLock = await readFile(join(root, "bun.lock"), "utf8");
    assertCommandSuccess(run("bun", ["install", "--frozen-lockfile", "--ignore-scripts"], root), "frozen consumer install");
    const before = await installedVersions(root);
    assertCommandSuccess(run("npm", ["install", "--no-save", "--package-lock=false", "--ignore-scripts", tarball], root), "packed plugin install");
    const after = await installedVersions(root);
    for (const [path, version] of Object.entries(before)) {
      if (after[path] !== version) throw new Error(`Packed install changed locked dependency ${path}: ${version} -> ${after[path]}`);
    }
    if (originalLock !== await readFile(join(root, "bun.lock"), "utf8")) throw new Error("Packed install changed the consumer lockfile");
    const manifest = await Bun.file(join(root, "package.json")).json();
    for (const [name, version] of Object.entries(manifest.devDependencies)) {
      const installed = await Bun.file(join(root, "node_modules", name, "package.json")).json();
      if (installed.version !== version) throw new Error(`Expected ${name}@${version}, installed ${installed.version}`);
    }
    const installedPlugin = await Bun.file(join(root, "node_modules/@opsydyn/oxlint-effect/package.json")).json();
    if (installedPlugin.version !== rootPackage.version || installedPlugin.name !== rootPackage.name) throw new Error("Consumer did not install the packed plugin version");
    const packedSkill = join(root, "node_modules/@opsydyn/oxlint-effect/skills/oxlint-effect/assets", ...(major === 4 ? ["effect4"] : []));
    await cp(packedSkill, join(root, "src/skill-assets"), { recursive: true, filter: path => major === 4 || basename(path) !== "effect4" });
    await cp(join(repoRoot, "examples/shared/boolean-blindness"), join(root, "src/boolean-blindness"), { recursive: true });
    await cp(join(repoRoot, "examples/shared/ddd-foundations"), join(root, "src/ddd-foundations"), { recursive: true });
    assertCommandSuccess(run("bun", ["run", "typecheck"], root), `Effect ${major} typecheck`);
    // UI has its own locked typecheck against Effect 4.1; only lint these sources here.
    if (major === 4) await cp(join(repoRoot, "examples/effect-ui-consumer/src"), join(root, "src/effect-ui"), { recursive: true });
    if (major === 3) assertCommandSuccess(run("bun", ["run", "test:security"], root), "Effect 3 cookie security regression");
    assertCommandSuccess(run("bun", ["-e", 'await import("./src/composition.contracts.ts"); console.log("Packed composition completed")'], root), `Effect ${major} group composition`, "Packed composition completed");
    const policy = major === 3 ? (await import("../src/index.ts")).effect3 : await import("../src/index.ts");
    const foundations = "src/ddd-foundations";
    const domain = `${foundations}/domain`;
    const domainConfig = "oxlint.domain.generated.json";
    const domainRules = Object.keys(policy.domainModelingRules);
    const configureDomain = (rules: object) => writeFile(join(root, domainConfig), JSON.stringify({
      categories: { correctness: "off" }, jsPlugins: [...policy.jsPlugins], rules,
    }));
    await configureDomain(Object.fromEntries(domainRules.map(name => [name, ["error", { domainPaths: ["**/domain/**"] }]])));
    verifyLint(root, domainConfig, [`${domain}/orders.bad.ts`], Object.fromEntries(domainRules.map(name => [name, 1])), 1);
    verifyLint(root, domainConfig, [`${domain}/orders.good.ts`, `${foundations}/transport/orders.good.ts`], {}, 0);
    await configureDomain({ ...policy.dddRules, "linteffect/no-positional-boolean-literal": "error" });
    verifyLint(root, domainConfig, [`${domain}/bindings.bad.ts`], {
      "linteffect/no-adhoc-domain-error": 3, "linteffect/no-expected-state-as-error": 1,
      "linteffect/no-effect-fail-error-message": 1, "linteffect/no-error-as-public-effect-error": 1,
      "linteffect/no-unknown-public-error-channel": 1, "linteffect/no-mixed-effect-error-shapes": 1,
    }, 1);
    verifyLint(root, domainConfig, [`${domain}/vocabulary.bad.ts`], {
      "linteffect/no-magic-domain-string": 2, "linteffect/no-positional-boolean-literal": 2,
    }, 1);
    verifyLint(root, domainConfig, [`${domain}/orders.bad.ts`, `${domain}/bindings.good.ts`,
      `${domain}/vocabulary.good.ts`, "src/skill-assets/domain-decisions.good.ts"], {}, 0);
    const strict = "src/qualification/dddStrict";
    const pairs = [
      "integrity", "states", "aggregates", "contexts/orders/domain/submit",
      "domain/approval", "domain/lookup", "domain/messages", "domain/validation",
    ];
    const failures = pairs.map(pair => `${strict}/${pair}.bad.ts`);
    await configureDomain(policy.dddRules);
    verifyLint(root, domainConfig, failures, {}, 0);
    await configureDomain(policy.dddStrictRules);
    verifyLint(root, domainConfig, failures, {
      "linteffect/no-domain-brand-assertion": 2,
      "linteffect/no-raw-schema-domain-id": 3,
      "linteffect/no-primitive-domain-return": 4,
      "linteffect/no-optional-state-payload": 5,
      "linteffect/no-state-boolean-cluster": 3,
      "linteffect/require-exhaustive-domain-match": 3,
      "linteffect/no-direct-aggregate-mutation": 6,
      "linteffect/no-aggregate-state-overlay": 4,
      "linteffect/no-public-aggregate-setter": 2,
      "linteffect/no-cross-context-internal-import": 2,
      "linteffect/no-infrastructure-in-domain": 2,
      "linteffect/no-transport-model-in-domain": 2,
      "linteffect/no-domain-ambient-io": 3,
      "linteffect/no-domain-nondeterminism": 3,
      "linteffect/no-runtime-in-domain": 3,
      "linteffect/no-untyped-service-error-channel": 3,
      "linteffect/no-generic-error-union-member": 2,
      "linteffect/no-domain-defect-for-expected-failure": 2,
      "linteffect/no-command-boolean-mode": 2,
      "linteffect/no-unstructured-domain-event": 2,
      "linteffect/no-write-in-query": 2,
      "linteffect/no-unvalidated-domain-input": 2,
      "linteffect/no-throwing-decoder-in-effect": 2,
      "linteffect/no-schema-import-as-validation": 2,
    }, 1);
    verifyLint(root, domainConfig, [
      ...pairs.map(pair => `${strict}/${pair}.good.ts`), `${strict}/main.ts`,
      `${strict}/contexts/billing/public.ts`, `${strict}/contexts/orders/handler.ts`,
    ], {}, 0);
    const policyConfig = "oxlint.policy.generated.json";
    await writeFile(join(root, policyConfig), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [...policy.jsPlugins], rules: policy.recommendedRules }));
    verifyLint(root, policyConfig, ["src/policy-contracts.good.ts"], {}, 0);
    verifyLint(root, policyConfig, ["src/policy-contracts.bad.ts"], { "linteffect/no-throw-in-effect-logic": 1 }, 1);
    assertCommandSuccess(run("bun", ["src/policy-contracts.ts"], root), `Effect ${major} traced service contracts`);
    verifyLint(root, policyConfig, ["src/skill-assets/service-provision.good.ts", "src/skill-assets/service-provision.review.ts"], {}, 0);
    const provisionMarker = "Service provision contracts completed";
    const provisionCommand = `await import("./src/skill-assets/service-provision.contracts.ts"); console.log(${JSON.stringify(provisionMarker)});`;
    assertCommandSuccess(run("bun", ["-e", provisionCommand], root), `Effect ${major} service provision`, provisionMarker);
    const accuracyConfig = "oxlint.concurrency-accuracy.generated.json";
    await writeFile(join(root, accuracyConfig), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [...policy.jsPlugins], rules: Object.fromEntries(["no-race-without-cleanup", "no-shared-mutable-state-across-fibers", "no-global-mutable-concurrency-state"].map(name => [`linteffect/${name}`, ["error", { effectVersion: major }]])) }));
    verifyLint(root, accuracyConfig, ["src/concurrency-accuracy.bad.ts"], {
      "linteffect/no-race-without-cleanup": 2,
      "linteffect/no-shared-mutable-state-across-fibers": 3,
      "linteffect/no-global-mutable-concurrency-state": 3,
    }, 1);
    verifyLint(root, accuracyConfig, ["src/concurrency-accuracy.good.ts"], {}, 0);
    assertCommandSuccess(run("bun", ["src/concurrency-accuracy.contracts.ts"], root), `Effect ${major} concurrency accuracy`, "Concurrency accuracy contracts completed");
    const skillConfig = "oxlint.skill.generated.json";
    await writeFile(join(root, skillConfig), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: major === 3 ? (await import("../src/index.ts")).effect3.dddRules : (await import("../src/index.ts")).dddRules }));
    const skillPairs = ["domain", "domain-shapes", "domain-decisions", "domain-context", "public-errors", "error-preservation", "expected-state"];
    verifyLint(root, domainConfig, skillPairs.map(pair => `src/skill-assets/${pair}.good.ts`), {}, 0);
    for (const pair of skillPairs) {
      const bad = `src/skill-assets/${pair}.bad.ts`;
      const expected: Record<string, number> = {};
      for (const match of (await Bun.file(join(root, bad)).text()).matchAll(/EXPECT: (linteffect\/[a-z0-9-]+)/g)) expected[match[1]!] = (expected[match[1]!] ?? 0) + 1;
      if (!Object.keys(expected).length) throw new Error(`Missing skill annotations: ${pair}`);
      verifyLint(root, skillConfig, [bad], expected, 1, { [bad]: expected });
      verifyLint(root, skillConfig, [`src/skill-assets/${pair}.good.ts`], {}, 0);
    }
    assertCommandSuccess(run("bun", ["-e", 'await import("./src/skill-assets/contracts.ts"); console.log("Packed skill repairs completed")'], root), `Effect ${major} skill runtime`, "Packed skill repairs completed");
    for (const [version, count] of [[undefined, major === 4 ? 7 : 0], [3, major === 3 ? 5 : 0], [4, major === 4 ? 7 : 0]] as const) {
      const config = "oxlint.manual.generated.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-wrapgraphql-catchall": version === undefined ? "error" : ["error", { effectVersion: version }] } }));
      const file = "src/qualification/atomStateAndPlatformBoundaries/no-wrapgraphql-catchall.bad.ts";
      verifyLint(root, config, [file], count ? { "linteffect/no-wrapgraphql-catchall": count } : {}, count ? 1 : 0, count ? { [file]: { "linteffect/no-wrapgraphql-catchall": count } } : undefined);
    }
    const cases = validateQualificationCases(await Bun.file(join(root, "qualification-cases.json")).json(), major, Object.keys(plugin.rules));
    assertQualificationCoverage(cases, inventory, major);
    const runtimeChecks = new Set<string>();
    for (const entry of cases) {
      for (const path of [...entry.bad, ...entry.good, ...(entry.runtime ? [entry.runtime] : [])]) await resolveQualificationPath(root, path);
      const config = "oxlint.qualification.generated.json";
      await writeFile(join(root, config), JSON.stringify({
        categories: { correctness: "off" },
        jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }],
        rules: { [`linteffect/${entry.rule}`]: inventory[entry.rule].sensitive ? ["error", { effectVersion: major }] : "error" },
      }));
      const expected: Record<string, number> = {};
      for (const counts of Object.values(entry.expectedByFile)) {
        for (const [id, count] of Object.entries(counts)) expected[id] = (expected[id] ?? 0) + count;
      }
      verifyLint(root, config, entry.bad, expected, 1, entry.expectedByFile);
      verifyLint(root, config, entry.good, {}, 0);
      if (entry.runtime) runtimeChecks.add(entry.runtime);
    }
    for (const path of runtimeChecks) {
      const marker = `Runtime contract completed: ${path}`;
      const script = `await import(${JSON.stringify(pathToFileURL(join(root, path)).href)}); console.log(${JSON.stringify(marker)});`;
      assertCommandSuccess(run("bun", ["-e", script], root, 60_000), `Effect ${major} runtime contract ${path}`, marker);
    }
    // Common syntax stays active; foreign generator/recovery/fork forms do not.
    for (const [rule, count] of [["no-blocking-call-in-effect", 3], ["no-promise-concurrency-in-effect", 5], ["no-shared-mutable-state-across-fibers", 3], ["no-timeout-with-noninterruptible-promise", 3], ["no-uninterruptible-concurrent-region", 4], ["no-unbounded-queue-or-pubsub", 2]] as const) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      const path = `src/qualification/concurrencySafety/${rule}.bad.ts`;
      verifyLint(root, config, [path], { [`linteffect/${rule}`]: count }, 1, { [path]: { [`linteffect/${rule}`]: count } });
    }
    for (const [rule, count] of [["no-global-mutable-concurrency-state", 5], ["no-manual-deferred-coordination", major === 3 ? 2 : 3], ["no-yield-with-held-semaphore-permit", major === 3 ? 3 : 8]] as const) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      const path = `src/qualification/concurrencySafety/${rule}.bad.ts`;
      verifyLint(root, config, [path], { [`linteffect/${rule}`]: count }, 1, { [path]: { [`linteffect/${rule}`]: count } });
    }
    for (const [rule, count] of [["no-yield-with-held-mutable-ref", major === 3 ? 6 : 7], ["no-acquire-without-scoped-release", 6], ["no-unscoped-background-fiber", 0]] as const) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      const path = `src/qualification/concurrencySafety/${rule}.bad.ts`;
      verifyLint(root, config, [path], count ? { [`linteffect/${rule}`]: count } : {}, count ? 1 : 0, count ? { [path]: { [`linteffect/${rule}`]: count } } : undefined);
    }
    for (const [rule, count] of [["no-manual-resource-close", major === 3 ? 6 : 5], ["no-unbound-scope", 4], ["no-resource-succeed-escape", 6]] as const) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      const path = `src/qualification/resourceLifetime/${rule}.bad.ts`;
      verifyLint(root, config, [path], { [`linteffect/${rule}`]: count }, 1, { [path]: { [`linteffect/${rule}`]: count } });
      const boundaryConfig = "oxlint.qualification.boundary.json";
      await writeFile(join(root, boundaryConfig), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major, boundaryPaths: ["**/qualification/resourceLifetime/**"] }] } }));
      verifyLint(root, boundaryConfig, [path], {}, 0);
      await writeFile(join(root, boundaryConfig), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major, boundaryPaths: [] }] } }));
      const boundary = "src/qualification/resourceLifetime/main.ts";
      verifyLint(root, boundaryConfig, [boundary], { [`linteffect/${rule}`]: 1 }, 1, { [boundary]: { [`linteffect/${rule}`]: 1 } });
    }
    for (const [rule, count] of [["no-resource-without-acquire-release", 8], ["no-request-scoped-long-lived-resource", major === 3 ? 8 : 4], ["no-global-resource-singleton", 5]] as const) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      const path = `src/qualification/resourceLifetime/${rule}.bad.ts`;
      verifyLint(root, config, [path], { [`linteffect/${rule}`]: count }, 1, { [path]: { [`linteffect/${rule}`]: count } });
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major, boundaryPaths: ["**/resourceLifetime/**"] }] } }));
      verifyLint(root, config, [path], {}, 0);
      const boundary = "src/qualification/resourceLifetime/acquisition-main.ts";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major, boundaryPaths: ["**/acquisition-main.ts"] }] } }));
      verifyLint(root, config, [boundary], {}, 0);
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major, boundaryPaths: [] }] } }));
      verifyLint(root, config, [boundary], { [`linteffect/${rule}`]: 1 }, 1, { [boundary]: { [`linteffect/${rule}`]: 1 } });
    }
    for (const [rule, count] of [["no-nested-acquire-release", major === 3 ? 2 : 3], ["no-missing-layer-provision-at-run", 8], ["no-run-with-open-resource", 10]] as const) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      const path = `src/qualification/resourceLifetime/${rule}.bad.ts`;
      verifyLint(root, config, [path], { [`linteffect/${rule}`]: count }, 1, { [path]: { [`linteffect/${rule}`]: count } });
    }
    for (const [rule, count, file] of [
      ["no-hidden-effect-execution", 6, "no-hidden-effect-execution.bad.ts"],
      ["no-boundary-try-catch-without-effect-map", 1, "server/no-boundary-try-catch-without-effect-map.good.ts"],
    ] as const) {
      const config = "oxlint.qualification.opposite.json";
      const path = `src/qualification/platformAndBoundaryHygiene/${file}`;
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, [path], { [`linteffect/${rule}`]: count }, 1, { [path]: { [`linteffect/${rule}`]: count } });
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major, boundaryPaths: [] }] } }));
      const boundary = "src/qualification/platformAndBoundaryHygiene/server/no-hidden-effect-execution.good.ts";
      verifyLint(root, config, [boundary], rule === "no-hidden-effect-execution" ? { [`linteffect/${rule}`]: 1 } : {}, rule === "no-hidden-effect-execution" ? 1 : 0);
      const shared = "src/qualification/platformAndBoundaryHygiene/boundary-shared.good.ts";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major, boundaryPaths: ["**/boundary-shared.good.ts"] }] } }));
      verifyLint(root, config, [shared], rule === "no-boundary-try-catch-without-effect-map" ? { [`linteffect/${rule}`]: 1 } : {}, rule === "no-boundary-try-catch-without-effect-map" ? 1 : 0);
      verifyLint(root, config, [path], rule === "no-hidden-effect-execution" ? { [`linteffect/${rule}`]: major === 3 ? 6 : 12 } : {}, rule === "no-hidden-effect-execution" ? 1 : 0);
    }
    for (const [rule, count] of [["no-json-parse-without-schema", 4], ["no-date-now-in-effect", major === 3 ? 9 : 8]] as const) {
      const config = "oxlint.qualification.opposite.json";
      const path = `src/qualification/platformAndBoundaryHygiene/${rule}.bad.ts`;
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, [path], { [`linteffect/${rule}`]: count }, 1, { [path]: { [`linteffect/${rule}`]: count } });
    }
    {
      const rule = "no-node-platform-in-shared-code";
      const config = "oxlint.qualification.boundary.json";
      const boundary = "src/qualification/platformAndBoundaryHygiene/server/platform.good.ts";
      const shared = "src/qualification/platformAndBoundaryHygiene/no-node-platform-in-shared-code.bad.ts";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { boundaryPaths: [] }] } }));
      verifyLint(root, config, [boundary], { [`linteffect/${rule}`]: 1 }, 1);
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { boundaryPaths: ["**/no-node-platform-in-shared-code.bad.ts"] }] } }));
      verifyLint(root, config, [shared], {}, 0);
      verifyLint(root, config, [boundary], { [`linteffect/${rule}`]: 1 }, 1);
    }
    {
      const rule = "no-process-env-direct-read";
      const config = "oxlint.qualification.paths.json";
      const paths = ["src/qualification/platformAndBoundaryHygiene/config/env.good.ts", "src/qualification/platformAndBoundaryHygiene/server/env.good.ts"];
      const bad = "src/qualification/platformAndBoundaryHygiene/no-process-env-direct-read.bad.ts";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { boundaryPaths: [], configPaths: [] }] } }));
      verifyLint(root, config, paths, { [`linteffect/${rule}`]: 2 }, 1, Object.fromEntries(paths.map(path => [path, { [`linteffect/${rule}`]: 1 }])));
      for (const option of ["boundaryPaths", "configPaths"]) {
        await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { boundaryPaths: [], configPaths: [], [option]: ["**/no-process-env-direct-read.bad.ts"] }] } }));
        verifyLint(root, config, [bad], {}, 0);
        verifyLint(root, config, paths, { [`linteffect/${rule}`]: 2 }, 1);
      }
    }
    for (const [rule, count] of [["no-console-in-effect-flow", 9], ["no-effect-log-without-structured-context", major === 3 ? 3 : 2], ["require-span-on-public-service-method", 7]] as const) {
      const config = "oxlint.qualification.opposite.json";
      const path = `src/qualification/testingObservabilityAndQa/${rule}.bad.ts`;
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, [path], { [`linteffect/${rule}`]: count }, 1, { [path]: { [`linteffect/${rule}`]: count } });
    }
    for (const rule of ["no-runpromise-in-non-async-test-body", "require-effect-flip-for-error-test", "no-test-mock-layer-when-default-available"]) {
      const count = rule === "no-test-mock-layer-when-default-available" ? 3 : 5;
      const path = `src/qualification/testingObservabilityAndQa/${rule}.bad.test.ts`;
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [`linteffect/${rule}`]: ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, [path], { [`linteffect/${rule}`]: count }, 1);
      const source = `src/qualification/testingObservabilityAndQa/${rule}.source.ts`;
      await cp(join(root, path), join(root, source));
      verifyLint(root, config, [source], {}, 0);
    }
    if (cases.some(entry => entry.rule === "no-react-state")) {
      const config = "oxlint.qualification.opposite.json";
      const forkPath = major === 3 ? "src/qualification/reactAndRuntimeBoundaries/no-runtime-runfork.bad.ts" : "src/qualification/reactAndRuntimeBoundaries/foreign-runtime.good.ts";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-runtime-runfork": ["error", { effectVersion: 4 }] } }));
      verifyLint(root, config, [forkPath], {}, 0);
      if (major === 4) {
        await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-runtime-runfork": ["error", { effectVersion: 3 }], "linteffect/no-or-die-outside-boundary": ["error", { effectVersion: 3 }] } }));
        verifyLint(root, config, [forkPath], { "linteffect/no-runtime-runfork": 1, "linteffect/no-or-die-outside-boundary": 1 }, 1);
      }
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-or-die-outside-boundary": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/reactAndRuntimeBoundaries/no-or-die-outside-boundary.bad.ts"], { "linteffect/no-or-die-outside-boundary": 3 }, 1);
      // This historical owner is path-unaware; explicit overrides own conversion.
      const mainPath = "src/qualification/reactAndRuntimeBoundaries/main.ts";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-or-die-outside-boundary": ["error", { effectVersion: major }] }, overrides: [{ files: [mainPath], rules: { "linteffect/no-or-die-outside-boundary": "off" } }] }));
      verifyLint(root, config, [mainPath], {}, 0);
    }
    if (cases.some(entry => entry.rule === "no-branch-in-object")) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-branch-in-object": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/branchingAndLocalControlFlow/no-branch-in-object.bad.ts"], { "linteffect/no-branch-in-object": 10 }, 1);
    }
    if (cases.some(entry => entry.rule === "no-return-in-arrow")) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-return-in-arrow": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/branchingAndLocalControlFlow/schema-callback.good.ts"], { "linteffect/no-return-in-arrow": 1 }, 1);
    }
    if (cases.some(entry => entry.rule === "no-ternary")) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-ternary": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/branchingAndLocalControlFlow/no-ternary.bad.ts"], { "linteffect/no-ternary": 5 }, 1);
    }
    if (cases.some(entry => entry.rule === "no-effect-all-step-sequencing")) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-effect-all-step-sequencing": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/pipelineShapeAndSequencing/no-effect-all-step-sequencing.bad.ts"], { "linteffect/no-effect-all-step-sequencing": 7 }, 1);
    }
    if (cases.some(entry => entry.rule === "no-effect-side-effect-wrapper")) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-effect-side-effect-wrapper": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/pipelineShapeAndSequencing/no-effect-side-effect-wrapper.bad.ts"], { "linteffect/no-effect-side-effect-wrapper": 6 }, 1);
    }
    if (cases.some(entry => entry.rule === "no-call-tower")) {
      const config = "oxlint.qualification.opposite.json";
      const path = major === 3 ? "src/qualification/pipelineShapeAndSequencing/no-effect-orElse-ladder.bad.ts" : "src/qualification/pipelineShapeAndSequencing/foreign-orElse.good.ts";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-effect-orElse-ladder": ["error", { effectVersion: 4 }] } }));
      verifyLint(root, config, [path], {}, 0);
      if (major === 4) {
        await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-effect-orElse-ladder": ["error", { effectVersion: 3 }] } }));
        verifyLint(root, config, [path], { "linteffect/no-effect-orElse-ladder": 1 }, 1);
      }
    }
    if (cases.some(entry => entry.rule === "no-flatmap-ladder")) {
      const config = "oxlint.qualification.opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-flatmap-ladder": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/pipelineShapeAndSequencing/no-flatmap-ladder.bad.ts"], { "linteffect/no-flatmap-ladder": 6 }, 1);
    }
    if (cases.some(entry => entry.rule === "no-business-logic-in-pipe")) {
      const config = "oxlint.qualification.business-opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-business-logic-in-pipe": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/effectFlow/no-business-logic-in-pipe.bad.ts"], { "linteffect/no-business-logic-in-pipe": 13 }, 1);
    }
    if (cases.some(entry => entry.rule === "prefer-gen-for-workflow")) {
      const config = "oxlint.qualification.workflow-opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/prefer-gen-for-workflow": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/effectFlow/prefer-gen-for-workflow.bad.ts"], { "linteffect/prefer-gen-for-workflow": 2 }, 1);
    }
    if (cases.some(entry => entry.rule === "no-fromnullable-nullish-coalesce")) {
      const config = "oxlint.qualification.nullish-opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-fromnullable-nullish-coalesce": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/optionMatchAndDataNormalization/no-fromnullable-nullish-coalesce.bad.ts"], {}, 0);
    }
    if (cases.some(entry => entry.rule === "no-model-overlay-cast")) {
      const config = "oxlint.qualification.overlay-opposite.json";
      await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { "linteffect/no-model-overlay-cast": ["error", { effectVersion: major === 3 ? 4 : 3 }] } }));
      verifyLint(root, config, ["src/qualification/optionMatchAndDataNormalization/no-model-overlay-cast.bad.ts"], { "linteffect/no-model-overlay-cast": 4 }, 1);
      verifyLint(root, config, ["src/qualification/optionMatchAndDataNormalization/no-model-overlay-cast.good.ts"], major === 4 ? { "linteffect/no-model-overlay-cast": 1 } : {}, major === 4 ? 1 : 0);
    }
    if (cases.some(entry => entry.rule === "no-new-date-in-domain-logic")) {
      const rule = "linteffect/no-new-date-in-domain-logic";
      const config = "oxlint.qualification.date-boundary.json";
      const main = "src/qualification/domainModeling/main.ts";
      for (const [boundaryPaths, count] of [[[], 1], [["**/qualification/domainModeling/**"], 0], [["**/different/**"], 1]] as const) {
        await writeFile(join(root, config), JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "linteffect", specifier: "@opsydyn/oxlint-effect" }], rules: { [rule]: ["error", { boundaryPaths }] } }));
        verifyLint(root, config, [main], count ? { [rule]: count } : {}, count ? 1 : 0);
      }
      verifyLint(root, config, ["src/qualification/domainModeling/no-new-date-in-domain-logic.bad.ts"], { [rule]: 7 }, 1);
    }
    const testFixtures = cases.filter(entry => ["no-runpromise-in-non-async-test-body", "require-effect-flip-for-error-test", "no-test-mock-layer-when-default-available"].includes(entry.rule)).flatMap(entry => [...entry.bad, ...entry.good]);
    if (testFixtures.length) assertCommandSuccess(run("bun", ["test", ...[...new Set(testFixtures)].map(path => `./${path}`)], root, 60_000), `Effect ${major} actual test fixtures`);
    verifyLint(root, "oxlint.fork-opposite.config.ts", ["src/qualification/concurrencySafety/no-fire-and-forget-fork.bad.ts", "src/qualification/concurrencySafety/no-fork-in-loop.bad.ts"], {}, 0);
    const oppositeRaceCount = major === 4 ? 5 : 2;
    verifyLint(root, "oxlint.fork-opposite.config.ts", ["src/qualification/concurrencySafety/no-race-without-cleanup.bad.ts", "src/qualification/concurrencySafety/no-unobserved-fiber.bad.ts"], { "linteffect/no-race-without-cleanup": oppositeRaceCount }, 1, {
      "src/qualification/concurrencySafety/no-race-without-cleanup.bad.ts": { "linteffect/no-race-without-cleanup": oppositeRaceCount },
      "src/qualification/concurrencySafety/no-unobserved-fiber.bad.ts": {},
    });
    if (major === 4) {
      verifyLint(root, "oxlint.legacy-accessors.config.ts", ["src/qualification/serviceAndLayerArchitecture/legacy-accessors-exclusion.ts"], {}, 0);
      verifyLint(root, "oxlint.legacy-dependencies.config.ts", ["src/qualification/serviceAndLayerArchitecture/legacy-dependencies-exclusion.ts"], {}, 0);
    }
    const expected: unknown = await Bun.file(join(root, "expected-diagnostics.json")).json();
    verifyLint(root, "oxlint.config.ts", ["src/failures.ts"], expected, 1);
    verifyLint(root, "oxlint.config.ts", ["src/valid.ts", "src/config-contract.ts"], {}, 0);
    const batchExpected = await Bun.file(join(root, "expected-diagnostics.recovery-runtime.json")).json() as Record<string, Record<string, number>>;
    for (const file of ["rethrow", "fallback", "runners"]) {
      const path = `src/recovery-runtime/${file}.ts`;
      verifyLint(root, "oxlint.recovery-runtime.config.ts", [path], batchExpected[path], 1, { [path]: batchExpected[path] });
    }
    verifyLint(root, "oxlint.recovery-runtime.config.ts", ["src/recovery-runtime/valid.ts", "src/recovery-runtime/main.ts", "src/recovery-runtime/custom-entry.ts", "src/recovery-runtime/mixed-other.ts", "src/recovery-runtime/contracts.ts"], {}, 0);
    verifyLint(root, "oxlint.recovery-runtime.config.ts", ["src/recovery-runtime"], {
      "linteffect/no-catchall-generic-rethrow": major === 3 ? 4 : 5,
      "linteffect/no-early-catchall-null": major === 3 ? 6 : 7,
      "linteffect/no-run-effect-outside-boundary": major === 3 ? 6 : 12,
    }, 1, batchExpected);
    verifyLint(root, "oxlint.recovery-runtime.config.ts", ["src/recovery-runtime/mixed-matching.ts", "src/recovery-runtime/mixed-other.ts"], batchExpected["src/recovery-runtime/mixed-matching.ts"], 1, {
      "src/recovery-runtime/mixed-matching.ts": batchExpected["src/recovery-runtime/mixed-matching.ts"],
    });
    verifyLint(root, "oxlint.recovery-runtime.custom.config.ts", ["src/recovery-runtime/main.ts", "src/recovery-runtime/custom-entry.ts"], {
      "linteffect/no-early-catchall-null": 1, "linteffect/no-run-effect-outside-boundary": 1,
    }, 1, {
      "src/recovery-runtime/main.ts": { "linteffect/no-early-catchall-null": 1, "linteffect/no-run-effect-outside-boundary": 1 },
    });
    assertCommandSuccess(run("bun", ["src/recovery-runtime/contracts.ts"], root), `Effect ${major} recovery runtime contracts`);
    verifyLint(root, "oxlint.mixed.config.ts", ["src/mixed"], { "linteffect/no-hidden-effect-execution": 4 }, 1, {
      "src/mixed/effect3.ts": { "linteffect/no-hidden-effect-execution": 1 },
      "src/mixed/effect4.ts": { "linteffect/no-hidden-effect-execution": 1 },
      "src/mixed/effect3/modern-entry.ts": { "linteffect/no-hidden-effect-execution": 1 },
      "src/mixed/effect4/legacy-entry.ts": { "linteffect/no-hidden-effect-execution": 1 },
    });
    const invalid = run(join(root, "node_modules/.bin/oxlint"), ["--config", "oxlint.invalid.config.json", "src/valid.ts"], root);
    if (invalid.status === 0 || !invalid.output.includes("effectVersion")) throw new Error(`Invalid version unexpectedly accepted:\n${invalid.output}`);
    console.log(`Effect ${major}: packed declarations, recovery/runtime counts and contracts, clean controls, mixed-major paths and invalid options passed`);
  }
} finally { await rm(workspace, { recursive: true, force: true }); }
