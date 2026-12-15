# @opsydyn/oxlint-effect

Oxlint plugin rules for Effect TypeScript code-shape constraints.

**New in 2.7.0:** [Strict DDD](#strict-ddd) adds 24 opt-in checks to the
22-rule `ddd` baseline. Use `dddStrict` for Effect 4 or `effect3.dddStrict`
for legacy projects. Existing preset membership is unchanged except for
`allRules`, which includes the new checks. Review [domain scope](#domain-modeling)
when upgrading: aliases and declarations before imports can now produce findings.

## Quick Start

Requires Node.js 22 or newer. Version 2.x targets **Effect 4** by default.

```bash
bun add -d oxlint @opsydyn/oxlint-effect
```

With npm, use `npm install -D oxlint @opsydyn/oxlint-effect` instead.

Create `oxlint.config.ts` at your project root:

```ts
import { defineConfig } from "oxlint";
import { recommended } from "@opsydyn/oxlint-effect";

export default defineConfig({
  plugins: ["typescript"],
  jsPlugins: [...recommended.jsPlugins],
  rules: recommended.rules,
});
```

Run against your source directory:

```bash
bunx oxlint --config oxlint.config.ts src
```

With npm, use `npx oxlint --config oxlint.config.ts src`.
`recommended.jsPlugins` is readonly; spreading it produces the mutable array
Oxlint expects. When adopting this in an existing config, preserve its plugins,
rules, ignores and overrides, and register `linteffect` only once.

Start with `recommended` for broad policy, or choose a focused group such as
`ddd` below. The [published 2.0.0 example](examples/npm-effect4-consumer/README.md)
installs from npm and checks annotated failures alongside clean repairs.

- [Effect 3 migration](#configure-legacy-effect-3)
- [Individual groups and composition](#configure-one-rule-group)
- [Strict functional programming](#strict-functional-programming)
- [Strict DDD: models, contexts, decisions, errors, commands, events and validation](#strict-ddd)
- [Type-aware opt-in](#configure-type-aware-linting)
- [Effect UI strict opt-in](#effect-ui-strict-opt-in)
- [Agent skill](#agent-skill)
- [Editor setup and missing diagnostics](#editor-setup-and-missing-diagnostics)
- [Rule catalogue](#rule-groups)

## Effect Versions

### Traced Functions And Explicit Contracts

**Version scope:** these changes apply to plugin **2.1.0 and later**. Version
**2.0.x** retains the previous recommended bans and option-presence concurrency
checks.

`recommended` and `effect3.recommended` allow generator-based `Effect.fn`,
explicit `Effect.Effect`/`Layer.Layer` annotations and named Effect type aliases.
Named `Effect.fn` supplies tracing and stack-frame context; public service
contracts may deliberately specify success, error and requirement channels.
Prefer inference within implementations without erasing meaningful interfaces.
See [Effect.fn](https://effect.website/docs/v4/api/effect/Effect#fn) and the
[official service guide](https://effect.website/docs/v4/requirements-management/services).

The registered `no-effect-fn-generator`, `no-manual-effect-channels` and
`no-effect-type-alias` rules are now **opt-in style restrictions**, excluded from
both recommended maps and their `typeAware` companions. `effectComposition` and
`allRules` deliberately retain them; disable those three entries when composing
that full group and allowing these patterns. No rule ID was removed. Other
opinionated defaults are unchanged by this bounded recalibration.

Both packed consumers include annotated
[current failures](examples/effect4-consumer/src/policy-contracts.bad.ts) and
[valid traced service contracts](examples/effect4-consumer/src/policy-contracts.good.ts),
plus matching legacy files. Their runtime checks verify service values and the
automatic span name. Throwing inside Effect.fn remains a typed-failure warning;
supporting the function form does not permit unsafe bodies.

Published `2.0.0` makes default exports Effect 4 policy and adds `effect3` for
legacy projects. Version `2.7.0` has 175 registered rules and 19 groups:
170 applicable Effect 4 rules and 172 applicable Effect 3 rules, with five
legacy-only and three current-only policies.
Published 1.x packages retain their original Effect 3 behaviour and do not
provide the new namespace. See the [compatibility roadmap](roadmap/14-effect4-compatibility/README.md)
and [per-rule audit](docs/effect-version-inventory.json) for detection scope.
The [2.0.0 release](https://github.com/opsydyn/oxlint-effect/releases/tag/v2.0.0)
includes migration notes. Older 1.x packages do not export `effect3`; upgrade
the plugin to 2.x to use the explicit legacy presets without upgrading Effect.

`bun run test:effect-versions` verifies pinned packed Effect 3.22.1 and 4.0.0
consumers, with exact warning counts, clean controls and config typechecks.
All Q01-Q52 now have behavioural evidence in the matching packed consumers.
The 2.7.0 runtime budget is 38 kB Brotli for the full entry point; see
[ADR 0012](docs/adr/0012-boundary-validation.md). For the earlier cause-loss
addition, 2.3.0 used an explicitly reviewed 31 KB cap
([ADR 0004](docs/adr/0004-opt-in-cause-loss-policy.md)). Accepting a version
option alone is not proof of adaptation.

Additional group-by-group evidence is tracked in the
[wider qualification report](docs/superpowers/reports/2026-10-01-effect4-complete-qualification.md)
and both consumers' `qualification-cases.json`. Each case requires annotated bad
sources, passing clean controls and literal per-file diagnostic counts. Run
`bun scripts/verify-effect-version-consumers.ts --require-complete` after a build
to reject any unqualified applicable rule or group; it passes this qualified checkout.

The [Effect 4 qualification index](examples/effect4-consumer/src/qualification/README.md)
is the primary QA corpus. The [legacy index](examples/effect3-consumer/src/qualification/README.md)
and original reference app remain explicitly Effect 3. The packaged skill has
current [versioned guidance](skills/oxlint-effect/references/versioned-rules.md)
and paired Effect 4 assets, with legacy assets retained. This is lint/type/runtime
contract QA, not a launched application or browser/React adapter acceptance.

### Configure Legacy Effect 3

Every group and its rules-only companion is available under `effect3` in the
published 2.x configuration. Default `ddd` targets Effect 4; legacy projects use:

```ts
import { defineConfig } from "oxlint";
import { effect3 } from "@opsydyn/oxlint-effect";

export default defineConfig({
  jsPlugins: [...effect3.ddd.jsPlugins],
  rules: effect3.ddd.rules,
});
```

For rules-only composition, use `effect3.domainModelingRules` and
`effect3.errorModelingRules`. The namespace also includes `recommended`,
`recommendedRules`, `allRules`, `ruleGroups`, `presets`, `typeAware` and `jsPlugins`.
No second plugin registration is needed. `effect3.typeAware` remains opt-in.

Version-sensitive rule entries are tuples with `effectVersion: 3 | 4`.
Manually enabling a sensitive rule without options selects 4. When customising
severity or paths, specify the major explicitly rather than discarding it:

```ts
export default defineConfig({
  jsPlugins: [...effect3.jsPlugins],
  rules: {
    ...effect3.dddRules,
    "linteffect/no-early-catchall-null": [
      "warn",
      { effectVersion: 3, boundaryPaths: ["src/http/**", "test/**"] },
    ],
  },
});
```

For Effect 4 manual policy, use `["error", { effectVersion: 4 }]`. Ordinary Oxlint
override/merge rules apply; there is no process-wide version detection.
Version-neutral rules keep severity-only entries and existing options.
`allRules` includes all rules applicable to the selected major, not every
registered rule. The five currently identified v3-only rules remain registered
and available in `effect3`: `require-service-accessors`,
`require-service-dependencies`, `no-effect-async`, `no-effect-orElse-ladder` and
`no-runtime-runfork` (current Runtime has no runFork export).
`no-fromnullable-nullish-coalesce` applies to both majors: it recognises current
`Option.fromNullishOr` and legacy `Option.fromNullable` under the same stable ID.
The audit may identify further restrictions.

### Recovery And Runtime Across Majors

In 2.x, the plain-recovery rules recognise `Effect.catch`
for Effect 4 and `Effect.catchAll` under `effectVersion: 3`. IDs retain `catchall`
for configuration stability. Both direct and piped operators, expression
callbacks and block returns are covered. Original structured errors and explicit
tagged mappings remain clean; Cause, defect, filtered and reason handlers are
not treated as plain recovery. A legacy spelling under v4 is not a migration
warning.

`no-run-effect-outside-boundary` covers `runCallback`, `runFork`, `runPromise`,
`runPromiseExit`, `runSync` and `runSyncExit`. Effect 4 additionally covers their
six `With` forms at execution: `Effect.runPromiseWith(context)(program)`.
`Effect.runPromiseWith(context)` alone creates a runner and does not warn.
Stored runner aliases, renamed imports and computed properties are not covered.

The runner rule now honours `boundaryPaths` for both majors, correcting its old
behaviour of warning even at boundaries. It shares these conservative defaults
with early fallback recovery: `bin/**`, `scripts/**`, `cli/**`, `**/main.ts`,
`app/api/**/route.ts`, `server/**`, `*.test.ts`, `*.spec.ts`. Custom paths **replace**
defaults; `[]` exempts nothing. Keep `effectVersion` in custom option tuples:

```ts
"linteffect/no-run-effect-outside-boundary": [
  "warn",
  { effectVersion: 3, boundaryPaths: ["src/http/**", "test/**"] },
],
```

Return an Effect from domain logic, preserve structured failures, and execute or
recover at your configured boundary. A context-supplied runner is not evidence
of missing Layer provision; syntax cannot prove context completeness.
See annotated [Effect 4 failures](examples/effect4-consumer/src/recovery-runtime/runners.ts),
[legacy recovery failures](examples/effect3-consumer/src/recovery-runtime/rethrow.ts)
and the [qualification report](docs/superpowers/reports/2026-10-01-effect4-recovery-runtime-qualification.md).

### Editor Setup And Missing Diagnostics

Use the official Oxc extension (`oxc.oxc-vscode`) in VS Code and install Oxlint
locally in the workspace. See the [official editor setup](https://oxc.rs/docs/guide/usage/linter/editors).

If a warning is missing, first run the CLI against the same file with an explicit
config path. Check the selected group, rule overrides, ignores and configured
boundary paths. Custom Effect rules are syntax-only; an unrecognised import or
alias is not proof that the code is safe. If the CLI warns but the editor does
not, check the extension's workspace/config resolution and restart its language
server after dependency changes. Intentional `EXPECT`/`QA` examples must retain
their warnings; use the example's `qa` command rather than fixing the failures.

### Configure Type-Aware Linting

`typeAware` is an opt-in configuration bridge to [Oxc's type-aware
linting](https://oxc.rs/docs/guide/usage/linter/type-aware.html). It preserves
the package's recommended syntax-only `linteffect/*` rules and enables Oxc's
type-aware engine, but it does not select any `typescript/*` rules or enable
`typeCheck` compiler diagnostics.

Install the standard `tsgolint` backend in the consuming project:

```bash
bun add -d oxlint oxlint-tsgolint @opsydyn/oxlint-effect
```

The current `oxlint-tsgolint` releases use TypeScript 7. Keep `oxlint`, `oxlint-tsgolint`,
TypeScript, and the consumer's project configuration compatible. In a
monorepo, build dependent packages so their declarations can be resolved
before type-aware linting runs.

```ts
import { defineConfig } from "oxlint";
import { typeAware } from "@opsydyn/oxlint-effect";

export default defineConfig({
  options: typeAware.options,
  jsPlugins: [...typeAware.jsPlugins],
  plugins: ["typescript", "unicorn", "oxc"],
  rules: {
    ...typeAware.rules,
    "typescript/no-floating-promises": "error",
    "typescript/no-misused-promises": "error",
  },
});
```

`options.typeAware` must be at the root of the resolved Oxlint configuration;
do not place it in an override or nested configuration object. The package
uses only that option. The two `typescript/*` entries above are selected by the
consumer; `typeAware.rules` itself does not include them. Consumers may also
separately opt into compiler diagnostics:

```bash
oxlint --type-aware
```

```ts
export default defineConfig({
  options: {
    typeAware: true,
    typeCheck: true,
  },
});
```

The CLI enables the same type-aware engine without this package preset. The
second configuration is consumer-owned and is not part of `typeAware`.

The package's custom Effect rules remain syntax-only. Oxc's [JavaScript plugin
API](https://oxc.rs/docs/guide/usage/linter/js-plugins.html) does not support
custom type-aware rules, so semantic Effect rules remain deferred until Oxc
provides supported typed-plugin access.

#### Optional tsrs Backend

[Oxlint 1.92.0 or newer](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.92.0)
can discover `tsrs-lint` as an [alternative backend](https://oxc.rs/blog/2026-11-17-faster-type-aware-linting-with-tsrs)
for its built-in type-aware rules.
In a consumer that already uses the plugin, install the pinned preview pair:

```bash
bun add -d -E oxlint@1.94.0 tsrs@0.25.0-ts7.1.0-beta
bunx --no-install oxlint --type-aware src
```

Keep the same `typeAware` preset (or `effect3.typeAware` for Effect 3), rule
options, and standalone typecheck. There is no new preset or plugin dependency.
Oxlint prefers the discoverable `tsrs-lint` launcher, even when
`oxlint-tsgolint` is also installed locally. To roll back, run `bun remove tsrs`
and retain or restore a compatible `oxlint-tsgolint`; check for a remaining
`tsrs-lint` on `PATH` or an explicit `OXLINT_TSGOLINT_PATH` override.

Use this preview for linting, not to replace a whole-project compiler check.
The macOS arm64 trial matched Effect 3 and 4 lint diagnostics, but the two
backends did not report identical compiler diagnostics with `--type-check`.
Linux and editor integration have not been verified by this project.
See the [optional packed-consumer check](examples/type-aware-consumer/README.md#optional-tsrs-verification).

### Boolean Blindness Opt-In

| Rule | Catches | Prefer |
| --- | --- | --- |
| `linteffect/no-positional-boolean-literal` | Bare `true` or `false` passed directly to a function, optional call, or constructor. | A named option such as `submit(order, { notify: true })`, a named value, or separate operations for distinct behaviors. |

Enable it with `"linteffect/no-positional-boolean-literal": "warn"` in
your Oxlint `rules` after registering the plugin. It works in JavaScript and
TypeScript without an Effect import. It is included in both majors'
`allRules`, but not in `recommended`, `typeAware`, or `ddd`. From 2.7.0, direct
Effect `Schema.Literal(true)` and `Schema.Literal(false)` calls are exempt:
they describe data, not a behavior switch. The exemption follows imports,
including aliases, but not a local function named `Literal`. The rule does not resolve
variables, assertions, spread arguments, or other expressions. There is no
autofix. See the [annotated example](examples/shared/boolean-blindness/positional.bad.ts)
and [clean alternatives](examples/shared/boolean-blindness/positional.good.ts).

### Effect UI Strict Opt-In

Version 2.5.0 added the Effect 4-only `effectUiStrict` preset for
[`@effect/ui`](https://github.com/Effect-TS/ui). It is not available in 2.4.0.
It does not change `recommended`, `typeAware`, or the shared group presets.
Current `allRules` also includes these rules; `effect3.allRules` does not.

```ts
import { defineConfig } from "oxlint";
import { effectUiStrict } from "@opsydyn/oxlint-effect";

export default defineConfig({
  jsPlugins: [...effectUiStrict.jsPlugins],
  rules: effectUiStrict.rules,
});
```

When composing with an existing config, spread `effectUiStrictRules` into
`rules` and register `linteffect` only once. No Effect UI dependency or
type-aware backend is required by the plugin. The rules are scoped by
Effect UI imports in each file, not by project dependencies or filenames.

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-effect-ui-io-in-pure-callbacks` | Direct global fetch, timers, listeners, network constructors, and document/storage member access in verified Effect UI projections. | Keep state transitions and rendering replayable; move host work into an owned Command, Subscription, Mount, Query, or Layer. |
| `linteffect/no-effect-ui-runtime-escape` | Direct Effect runners, invoked context-bound runners, and supported runner pipeline steps in those projections. | Keep the UI runtime in charge of starting work; issue a Command with `$.run(...)` instead of starting a separate Effect runtime. |
| `linteffect/no-effect-ui-eager-boundary-io` | Direct host I/O or Effect runners evaluated while constructing recognised Command, Subscription, Mount, Query, or Layer boundaries. | Work passed to a boundary has already started unless you defer it in the managed callback or a lazy Effect. |

The two callback rules resolve real value imports of `Component` and `Html`, including
aliases and namespace imports from `@effect/ui` and `@effect/ui/html`. They
check direct or const-bound definitions, inline `make` projections
(`init`, `update`, `view`, `subscriptions`, `head`), split `update`,
`view`, and `fragment` functions, and inline HTML `.on` message mappers
rooted at the view's builder argument. Command issuance, descriptor
construction, Query result reads, event options and standalone host bootstrap
remain valid.

The runtime rule resolves value imports from `effect` and `effect/Effect`.
It checks `runSync`, `runSyncExit`, `runPromise`, `runPromiseExit`, `runFork`,
and `runCallback`, including their `*With(context)` forms only when applied.
For example, `Effect.runPromise(task)` and `pipe(task, Effect.runFork)`
violate the rule inside an update. `Effect.runPromiseWith(context)` on its
own just builds a runner. Method pipelines are checked only on direct
`Effect.succeed`, `fail`, `sync`, `gen`, `promise`, `tryPromise`, or
`suspend` calls.

The eager-boundary rule checks arguments even outside UI projections. It
recognises imported `Command.make`, `Mount.make/makeStream`,
`Subscription.make/direct`, Command and Query service factory applications,
local service `toLayer` calls, and core `Layer` constructors in files that
value-import Effect UI. It checks nested argument expressions without entering
function bodies. For example, `Layer.effect(Tag, Effect.succeed(fetch(url)))`
starts the request before the Layer builds. Pass
`Layer.effect(Tag, Effect.promise(() => fetch(url)))` when the service should
be the response rather than an already-started promise. The service type must
match that change.

These are syntax-local checks, not a proof of purity. Imported helpers,
unknown callbacks, aliased globals, spread options, stored runner aliases,
arbitrary runtime objects, and imported service or issued descriptor factories
are outside their scope. An eager argument inside a verified pure callback can
trigger both a boundary and a callback rule. There is no autofix. See the
[pinned examples](examples/effect-ui-consumer/README.md) and
[Effect UI roadmap](roadmap/16-effect-ui-strict/README.md). This addition
revises the single measured runtime cap to 33 kB; see
[ADR 0005](docs/adr/0005-effect-ui-strict-boundaries.md).

### Configure One Rule Group

Every named preset in the following table is exported as a config-shaped preset
with the same shape as `recommended`; use the same mutable-array workaround
for each one. For example, the `ddd` preset combines Domain Modeling and Error
Modeling rules:

```ts
import { defineConfig } from "oxlint";
import { ddd } from "@opsydyn/oxlint-effect";

export default defineConfig({
  plugins: ["typescript"],
  jsPlugins: [...ddd.jsPlugins],
  rules: ddd.rules,
});
```

For pure TypeScript models without imports, see [scoping domain rules](#domain-modeling).

Named group presets:

| Preset | Rule Group |
| --- | --- |
| `reactAndRuntimeBoundaries` | React and Runtime Boundaries |
| `effectComposition` | Effect Composition |
| `concurrencySafety` | Concurrency Safety |
| `resourceLifetime` | Resource Lifetime |
| `pipelineShapeAndSequencing` | Pipeline Shape and Sequencing |
| `branchingAndLocalControlFlow` | Branching and Local Control Flow |
| `optionMatchAndDataNormalization` | Option, Match, and Data Normalization |
| `atomStateAndPlatformBoundaries` | Atom, State, and Platform Boundaries |
| `domainModeling` | Domain Modeling |
| `errorModeling` | Error Modeling |
| `ddd` | Domain Modeling and Error Modeling |
| `functionalStrict` | [Control flow, assignment, mutable collections and nested readonly data](#strict-functional-programming). |
| `dddStrict` | All 22 `ddd` rules plus 24 [strict domain checks](#strict-ddd). Opt-in since 2.7.0. |
| `effectFlow` | Effect Flow |
| `pureTransformation` | Pure Transformation |
| `behaviorDecoration` | Behavior Decoration |
| `styleSeparation` | Style Separation |
| `serviceAndLayerArchitecture` | Service and Layer Architecture |
| `platformAndBoundaryHygiene` | Platform and Boundary Hygiene |
| `testingObservabilityAndQa` | Testing, Observability, and QA |

Each preset also has a rule-only export with a `Rules` suffix. Use those when
you want to compose multiple groups. Compose `typeAware` with rule-only exports when a type-aware configuration needs
additional Effect policy:

```ts
import { defineConfig } from "oxlint";
import {
  typeAware,
  domainModelingRules,
  errorModelingRules,
} from "@opsydyn/oxlint-effect";

export default defineConfig({
  options: typeAware.options,
  jsPlugins: [...typeAware.jsPlugins],
  plugins: ["typescript", "unicorn", "oxc"],
  rules: {
    ...typeAware.rules,
    ...domainModelingRules,
    ...errorModelingRules,
  },
});
```

For local development inside this repository, point `jsPlugins` at the TypeScript source:

```ts
import { defineConfig } from "oxlint";
import { allRules } from "./src/index";

export default defineConfig({
  plugins: ["typescript"],
  jsPlugins: [{ name: "linteffect", specifier: "./src/index.ts" }],
  rules: allRules,
});
```

## Agent Skill

The companion `oxlint-effect` skill helps coding agents configure the npm
plugin, diagnose DDD warnings, and repair domain models when requested.

Effect 4 assets are primary; labelled Effect 3 assets are retained for legacy
consumers. The [versioned guide](./skills/oxlint-effect/references/versioned-rules.md)
selects matching APIs, failure examples and repairs for every group.

```bash
npx skills add opsydyn/oxlint-effect --skill oxlint-effect
```

Ask your agent to configure a selected group, explain a `linteffect` warning,
or repair a domain-modeling issue. The skill preserves existing configuration
and uses the installed package's APIs and rules. Type-aware linting is opt-in.
Intentional `EXPECT`/`QA` failures are retained as diagnostic controls.

Version 2.3.0 adds [cause-narrowing review guidance](./skills/oxlint-effect/references/cause-narrowing.md),
with paired current/legacy counterexamples, repairs and executable contracts.
It checks original cause identity, observer sequencing, error/environment types
and an explicit public projection. The opt-in `no-error-cause-loss` rule
diagnoses the three matched cause-erasure examples when explicitly enabled.
Other `REVIEW-ONLY` cases still document gaps rather than implemented warnings. This is agent
guidance, not a port of anti-slop's complete lint policy or an LLM judging service.

The [skill](./skills/oxlint-effect/SKILL.md), its focused references, and
paired [Effect 4 failures](./skills/oxlint-effect/assets/effect4/domain.bad.ts) and
[repairs](./skills/oxlint-effect/assets/effect4/domain.good.ts) are also included in the
npm package under `skills/oxlint-effect`. Skill installation is separate from
npm installation; installing the plugin alone does not activate agent guidance.

The initial examples cover branded IDs, explicit notification modes, and
structured transfer errors. Additional paired [domain shape failures](./skills/oxlint-effect/assets/effect4/domain-shapes.bad.ts)
and [repairs](./skills/oxlint-effect/assets/effect4/domain-shapes.good.ts) cover typed
commands, epoch-millisecond time values, and schema-backed options. Their tests
check wire roundtrips, optional fields, invalid inputs, and rejected type misuse.
Paired [domain decision failures](./skills/oxlint-effect/assets/effect4/domain-decisions.bad.ts)
and [repairs](./skills/oxlint-effect/assets/effect4/domain-decisions.good.ts) cover status
variants, business predicates, and explicit lifecycle states. Their tests check
the original decision results, legacy flag roundtrips, and valid/invalid
transitions. The [decision guide](./skills/oxlint-effect/references/domain-decisions.md)
documents the example's boundary and lifecycle policies.
Paired [domain context failures](./skills/oxlint-effect/assets/effect4/domain-context.bad.ts)
and [repairs](./skills/oxlint-effect/assets/effect4/domain-context.good.ts) cover explicit
policy requirements, modelled time inputs, and meaningful error payloads. The
[context guide](./skills/oxlint-effect/references/domain-context.md) distinguishes
typed identity from authority and time conversion from clock reads.
Paired [public error failures](./skills/oxlint-effect/assets/effect4/public-errors.bad.ts)
and [repairs](./skills/oxlint-effect/assets/effect4/public-errors.good.ts) cover generic,
unknown, and mixed public error channels. The
[public error guide](./skills/oxlint-effect/references/public-errors.md) explains
cause preservation, selective recovery, caller migration and defect ownership.
Paired [error preservation failures](./skills/oxlint-effect/assets/effect4/error-preservation.bad.ts)
and [repairs](./skills/oxlint-effect/assets/effect4/error-preservation.good.ts) cover
message-only failures, generic rethrows and log-only handlers. The
[preservation guide](./skills/oxlint-effect/references/error-preservation.md)
explains recovery ownership; use the versioned guide for current `catch` versus
legacy `catchAll` APIs. Topic guides retain labelled legacy walkthroughs.
Paired [expected-state failures](./skills/oxlint-effect/assets/effect4/expected-state.bad.ts)
and [repairs](./skills/oxlint-effect/assets/effect4/expected-state.good.ts) cover ordinary
absence, broad null recovery and thrown expected rejection. Their
[guide](./skills/oxlint-effect/references/expected-state.md) explains the required
caller changes. The corpus now covers all 22 exported DDD rules with representative
annotated failures, full-DDD clean controls and tested contracts.
CI checks referenced rules and presets, relative
links, npm inclusion, TypeScript contracts, intentional diagnostics, and clean
DDD repairs. This validates the examples and package contract, not the quality
of every agent-generated repair.

## Rule Groups

The recommended config enables the broadly applicable rules as errors. Strict
groups can add more opinionated checks where a team has adopted the associated
workflow. The rules are heuristic: they flag code shapes that tend to hide
Effect flow, domain meaning, or runtime boundaries.

### React and Runtime Boundaries

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-react-state` | Six bare/member React hook names; receiver/import ownership is not resolved. | Use externally owned props or a compatible adapter in v4; legacy advice names its Effect 3 atom-react adapter. SSR fixtures do not prove client integration. |
| `linteffect/no-runtime-runfork` | Legacy `Runtime.runFork(...)`, including factories. Excluded from current presets because the export is removed. | Return Effect from domain logic and let an explicit boundary own execution and observation. |
| `linteffect/no-run-effect-outside-boundary` | Six direct `Effect.run*` calls and, in v4, immediate curried `run*With(context)(program)` execution outside configured boundaries. | Keeps runtime ownership at recognised boundaries; context factory creation is clean. |
| `linteffect/no-or-die-outside-boundary` | `Effect.orDie` calls/pipe arguments and legacy-only `orDieWith`. This historical owner is path-unaware; use explicit boundary overrides. | Keep domain errors typed; reserve intentional defect conversion for an explicitly owned boundary. |
| `linteffect/prevent-dynamic-imports` | Dynamic `import(...)`. | Static imports keep dependency boundaries visible. |
| `linteffect/no-render-side-effects` | Import-gated `Match.value(...).pipe(...)` expression statements with branch operators, including ordinary pure statements. | Keep selection as a value and defer actual side effects to owned actions; syntax does not prove render context or purity. |
| `linteffect/no-inline-runtime-provide` | Inline `Effect.provide(...)` inside local runtime/generator chains. | Keeps dependency assembly at service or application boundaries. |

### Effect Composition

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-effect-as` | Direct `Effect.as(...)` wrappers. | Makes value flow explicit instead of discarding meaning behind a placeholder. |
| `linteffect/no-effect-do` | `Effect.Do`. | Avoids builder-style hidden sequencing. |
| `linteffect/no-effect-bind` | `Effect.bind(...)`. | Prefers direct `Effect.gen` or pipeline flow over builder state. |
| `linteffect/no-effect-async` | `Effect.async(...)`. | Manual callback bridges are easy to leak or resume incorrectly. |
| `linteffect/no-effect-ignore` | `Effect.ignore(...)` and pipe arguments such as `Effect.ignore`. | Makes ignored failures explicit at boundaries instead of burying failure ownership. |
| `linteffect/no-effect-never` | `Effect.never`. | Infinite effects should have explicit lifecycle and teardown ownership. |
| `linteffect/no-effect-fn-generator` | Opt-in style restriction on `Effect.fn(function* ...)`; v4 also covers the named factory form. | Excluded from both recommended presets. Traced generators are supported Effect APIs; full group/all-rule users must disable this ban to retain them. |
| `linteffect/no-nested-effect-gen` | `Effect.gen` nested inside another `Effect.gen`; v4 includes `{ self }` forms. | Keeps generator-based effects linear; v4 excludes separately defined nested functions. |
| `linteffect/no-yield-without-star-in-effect-gen` | Plain `yield` inside `Effect.gen`; v4 includes `{ self }` forms. | Uses `yield*` for resumed-value typing and consistent workflow style. Plain yield can execute in v4; the rule is a delegation-style policy, not an interpreter-failure claim. |
| `linteffect/no-async-effect-combinator-callback` | `async` callbacks passed to supported Effect combinators; v4 includes `mapEager`, `flatMapEager`, recovery families and handler maps. | Adapts Promise APIs with `Effect.tryPromise` in gen/flatMap; map callbacks stay pure. Some legacy overloads accept Promises; the rule still requires explicit ownership. |
| `linteffect/no-throw-in-effect-logic` | `throw` inside `Effect.gen` or supported callbacks; v4 includes eager mapping/sequencing, `{ self }` and recovery maps. | Delegates `yield* Effect.fail(taggedError)` in gen or returns it from flatMap. Returning an Effect from map or a generator succeeds with nested Effect data, not a typed failure. V4 excludes separately defined nested functions. |
| `linteffect/no-try-catch-in-effect-logic` | `try/catch` inside gen or supported callbacks; v4 includes eager mapping/sequencing, `{ self }` and recovery maps. | Adapts throwing APIs with `Effect.try` and recovers with `catch` (v4), `catchAll` (v3), or `catchTag`. |
| `linteffect/no-promise-api-in-effect-logic` | Static Promise APIs and visible chains inside Effect logic; v4 includes eager mapping/sequencing, self-bound gen and recovery maps. | Adapts Promise APIs at a boundary. V4 excludes `Effect.catch`/unrelated receivers and cannot resolve stored aliases; v3 retains broad chain-name recognition. |
| `linteffect/no-swallowed-catch-all` | Plain `catch`/`catchEager` expression/block recovery (v4), piped `catchAll` expressions (v3), returning succeed/void/ignore or visibly successful asVoid. | Retains failure or uses an explicit typed domain branch. V4 `asVoid(Effect.fail(error))` stays clean because it preserves failure; legacy asVoid policy is unchanged. |
| `linteffect/no-manual-effect-channels` | Opt-in inference-only restriction on explicit Effect/Layer annotations. | Excluded from both recommended presets; explicit service, public and polymorphic contracts are valid. |
| `linteffect/no-effect-type-alias` | Opt-in restriction on aliases around `Effect.Effect<...>`. | Excluded from both recommended presets; named public Effect contracts remain supported. |
| `linteffect/no-public-generic-effect-error` | Exported APIs returning `Effect.Effect<_, Error, _>`. | Public Effect APIs should expose tagged, recoverable domain errors instead of generic `Error`. |

### Effect Flow

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-piped-yield-in-gen` | Two or more `yield* effect.pipe(...)` steps inside one `Effect.gen`. | Keeps decorated effects named before the workflow so generator bodies read as a clear story. |
| `linteffect/no-gen-for-mapping` | Tiny `Effect.gen` blocks that yield once and return a pure transform. | Simple value mapping belongs in `Effect.map` or a named pure transformation, not workflow syntax. |
| `linteffect/prefer-gen-for-workflow` | Pipelines with three or more sequencing combinators such as `Effect.flatMap`, `Effect.andThen`, `Effect.tap`, or `Effect.zipRight`. | Long sequencing pipelines read like imperative workflow; `Effect.gen` makes the happy path explicit. |
| `linteffect/no-business-logic-in-pipe` | Strict: `.pipe(Effect.flatMap(...))` callbacks with branching, service retrieval, or multiple Effect steps. | Keeps workflow decisions in `Effect.gen` and reserves `pipe` for behavior around a completed effect. |

### Pure Transformation

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-large-anonymous-flow` | `flow(...)` expressions with five or more transformation steps. | Large pure pipelines need a domain name so the transformation is reusable and reviewable. |
| `linteffect/no-effect-in-flow` | `Effect.*`, `yield`, `await`, async callbacks, console calls, `Promise`, or runtime access inside `flow(...)`. | `flow()` should stay pure; effectful workflow, retries, logging, and dependency access belong in Effect code. |
| `linteffect/prefer-named-flow` | Non-trivial `flow(...)` expressions passed inline as callback/combinator arguments. | Naming the transformation makes DTO mapping and business calculations explicit instead of anonymous callback logic. |
| `linteffect/prefer-flow-for-pure-pipeline` | Strict: pure nested call towers three calls deep or more. | Names a reusable transformation pipeline instead of burying data flow in nested calls. |

### Behavior Decoration

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/prefer-pipe-for-behavior` | Static decorators whose first argument is a visible Effect call or pipe. V4 includes recovery families/maps and timeoutOption/timeoutOrElse/catchNoSuchElement. | Decorates with `.pipe()`; stored Effect aliases are outside the detector's syntax-local scope. V3 retains catchAll/catchSome/timeoutFail. |
| `linteffect/prefer-decorated-effect-before-gen` | Two or more decorated yields inside one `Effect.gen`; v4 includes `{ self }` and recovery decoration. | Names decorated effects before the workflow. V4 excludes separately defined nested functions; one decorated yield stays below the threshold. |
| `linteffect/no-workflow-in-behavior-pipe` | Decorated pipes with multiple workflow operators or embedded control flow; v4 includes `flatMapEager`, while `zipRight` is legacy-only. | `.pipe()` should answer how an effect behaves, not bury multi-step workflow that belongs in `Effect.gen`. |

### Style Separation

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-mixed-pillar-function` | Function bodies containing three or more pillars: workflow, `flow` transformation, behaviour decoration and Layer construction. V4 includes its recovery operators and `flatMapEager`; legacy spellings remain under `effect3`. | Extract named workflows, transformations, policies and wiring. This syntax-local scan includes nested callbacks, not inferred named references. |
| `linteffect/no-clever-effect-expression` | Expressions with at least two pillars and call depth four or an inline function wrapper. Pillar recognition follows the selected Effect major. | Extract named steps; shallow multi-pillar and deep single-pillar expressions remain clean. |
| `linteffect/prefer-extracted-concept` | Anonymous block callbacks with at least three statements passed to calls in Effect-importing files, including ordinary JS calls. | Name the transformation, policy or workflow before passing it. Named callbacks, expression bodies and two-statement blocks remain clean; this is a syntax heuristic, not Effect type inference. |

### Service and Layer Architecture

See [service-provision guidance](skills/oxlint-effect/references/service-provision.md)
for both-major examples of ambient dependencies, intentional pins, and local
overrides. Redundant re-provision remains review-only: matching a tag and
instance does not prove a later caller would use that instance, and pinning
does not extend resource lifetime.

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/prefer-effect-service` | Legacy `Context.Tag`/`GenericTag` definitions; v4 also flags removed `Effect.Service` calls. | V4 repair: use `Context.Service` keys/classes, optional `make` and explicit layers. Bare v4 keys are valid. Legacy `effect3` repair remains `Effect.Service`. The historical rule ID is retained. |
| `linteffect/no-layer-provide-in-service-definition` | V4 `Layer.provide` assembly inside inline `Context.Service` `make`, including function builders and class expressions; legacy checks `Effect.Service` class options. | Keep construction focused and move layer assembly to named app/test composition boundaries. Ordinary `Layer.provide`, including piped boundary composition, remains clean. Named builder aliases are not resolved. |
| `linteffect/require-service-accessors` | Legacy `Effect.Service` class options omitting or disabling `accessors: true`. | Legacy-only: generated accessors keep v3 service APIs consistent. Omitted from v4 presets and a no-op under explicit v4 manual policy; never add this option to `Context.Service`. |
| `linteffect/require-service-dependencies` | Legacy `Effect.Service` effect/scoped builders delegating to a `*Service` identifier without a `dependencies` option. | Legacy-only: declare dependency layers or provide them explicitly. This is an option-presence/name heuristic, not graph verification; an empty array passes the syntax check. Omitted and inactive in v4, where dependencies use explicit Layer composition. |
| `linteffect/no-namespace-effect-import` | Namespace imports from `effect` and its subpaths, plus the recognised atom-react package. | Use named imports to keep the surface explicit. Root/subpath controls compile in both majors; local namespace imports stay clean. Atom ecosystem compatibility is audited separately. |
| `linteffect/no-manual-service-object-export` | Named variable exports of `*Service` object literals containing functions or a direct `Effect.fn` builder, including pure methods. | V4 repair: `Context.Service` with explicit layers; legacy repair: `Effect.Service`. Data-only objects, other names, private objects and separately exported aliases stay clean under this syntax-local policy. |
| `linteffect/no-layer-merge-in-request-handler` | `Layer.merge*` or `Layer.provide` inside function declarations whose names end in `Handler`, `Route` or `Request`. | Extract boundary layer assembly. The name/declaration heuristic does not infer framework callback ownership or follow named builders. |
| `linteffect/no-service-method-returning-promise` | V4 Promise annotations, async methods and visible Promise returns in literal shapes constructed by inline `Context.Service.make` using functions, `gen`, generator `fn`, `sync`, `succeed` or pipes. Legacy checks retain their annotation/Promise-API traversal. | Return Effect methods. V4 Promise adapters and unused nested callbacks stay clean; named builders, stored Promise aliases and other opaque construction forms are not inferred. |
| `linteffect/prefer-layer-pipe` | `Layer.provide` towers nested in the input argument; diagnostics point to the inner provide call. | Preserve dependency order using `.pipe(Layer.provide(...), ...)`. Single calls and nesting in the provider argument remain clean under this syntax-local policy. |
| `linteffect/no-inline-layer-provide-in-program` | Direct or piped `Effect.provide` / `Layer.provide` inside `Effect.gen`; v4 also recognises self-bound generators and generator `Effect.fn`, including named forms. | Move assembly outside workflow generators, retaining provider order. V4 inspects the generator's own scope; legacy traversal includes nested callbacks. Named provision aliases are not inferred. |
| `linteffect/prefer-layer-mergeall-for-infrastructure` | A `Layer.merge` call whose argument contains another `Layer.merge`. | Group independent layers with `Layer.mergeAll`; a single binary merge stays clean. This syntax heuristic does not prove dependency independence or authorise flattening dependent providers. |
| `linteffect/no-service-layer-scatter` | The third and each later variable declaration with a `*Layer`/`*Live` name and inline `Layer.provide` or `Effect.provide`, counted per file. | Group layers by concern; two matching declarations stay clean. Names are a heuristic, not type evidence; a multi-declarator declaration counts once, at its first matching declarator. |

### Platform and Boundary Hygiene

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-node-fs-in-effect-code` | `fs`, `node:fs`, `fs/promises`, and `node:fs/promises` imports and module-scope `require()` calls in Effect modules. | Effect code should stay portable and move Node filesystem access behind a platform boundary. |
| `linteffect/no-json-parse-without-schema` | `JSON.parse(...)` in Effect modules without an explicit Effect Schema import. | External JSON must be decoded through a schema at the boundary rather than trusted as an unvalidated value. |
| `linteffect/no-date-now-in-effect` | `Date.now()` within supported Effect construction boundaries. | Time should be supplied through Effect's Clock services so workflows remain deterministic and testable. |
| `linteffect/no-new-date-in-domain-logic` | Global `new Date(...)` in domain scope outside configured runtime boundaries. | Domain code should receive time through Clock or a modeled input rather than constructing a wall-clock value directly. |
| `linteffect/no-node-platform-in-shared-code` | Node built-in imports, including `node:*` and bare built-in module names, outside configured boundary paths. | Shared modules should remain portable and obtain platform capabilities through services or explicit application boundaries. |
| `linteffect/no-process-env-direct-read` | Direct and computed `process.env` reads outside configured boundary and configuration paths. | Environment values should be decoded once in a configuration service or Layer rather than read as ambient state. |
| `linteffect/no-hidden-effect-execution` | Direct `Effect.run*` calls in Effect modules outside configured boundary paths. | Reusable code should return Effects and leave runtime execution ownership at an application boundary. |
| `linteffect/no-boundary-try-catch-without-effect-map` | `try`/`catch` blocks in configured boundaries with no direct `Effect.try`, error mapping, recovery, or `Effect.run*` call. | Boundary failure handling should stay in Effect's typed error channel rather than becoming imperative control flow. |

The [paired platform/boundary examples](examples/effect4-consumer/src/qualification/platformAndBoundaryHygiene)
cover direct and contextual runners, native filesystem forms and typed service
repairs. V4 recognises actual `run*With(context)(program)` execution, not factory
creation, and current `Effect.catch`/Cause/reason recovery. Legacy `effect3`
retains `catchAll` handling and advice. Boundary catch policy has no Effect import
gate and checks visible marker presence, not whether handling executes; unused
callbacks can suppress it. Hidden execution requires an Effect ecosystem import;
aliased runners stay opaque. Filesystem policy has no boundary exemption and
retains its function-local `require` gap. V3 filesystem repairs use
`@effect/platform/FileSystem`; v4 uses `effect/FileSystem` (or the root export).
No-op FileSystem Layers demonstrate the service seam, not native cancellation.

The same examples cover JSON codecs, Clock and platform services. Legacy codecs
use `Schema.parseJson` with `Schema.decodeUnknown`; v4 uses
`Schema.fromJsonString` with `Schema.decodeUnknownEffect`. Schema import presence
(including aliases and type-only imports) suppresses raw-parse warnings, but does
not establish that decoding occurred. Current clock policy includes
`Effect.fnUntraced` and `fnUntracedEager`; legacy selection preserves its existing
gap. Unused nested callbacks can still warn, while named callbacks and clock
aliases remain opaque. TestClock repairs demonstrate deterministic time rather
than renaming wall-clock access. Shared-platform policy needs no Effect import,
reports type-only Node imports, and does not inspect `require`; configure genuine
application boundaries or depend on typed services.

Environment examples cover direct/computed/optional reads, whole-object access,
configuration paths and typed integer providers. V3 uses `Config.integer` with
`ConfigProvider.fromMap`; v4 uses `Config.Int` with
`ConfigProvider.fromUnknown`. Both `boundaryPaths` and `configPaths` replace
defaults, and empty arrays remove exemptions. This literal-name policy needs no
Effect import: a local object named `process` and `delete` can warn, while imported
aliases, destructured process objects and compound assignments retain gaps.
Runtime controls restore their private environment keys and show that injected
configuration remains stable when ambient state changes, rejecting missing or
malformed values through Effect.

### Testing, Observability, and QA

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-console-in-effect-flow` | `console.*` in supported constructors and selected-major service implementations: legacy `Effect.Service`, current `Context.Service.make`. | Logging through Effect preserves the runtime's observability context. |
| `linteffect/no-effect-log-without-structured-context` | String-only `Effect.logError`/`logWarning` in selected-major recovery/observer callbacks and service implementations. | Failure logs need an error, structured fields, or local `Effect.annotateLogs(...)` context for correlation. |
| `linteffect/require-span-on-public-service-method` | Explicit `Effect.Effect`-returning exports and selected-major service methods with visible Effect returns lacking `Effect.withSpan(...)`. | Public operations need visible trace boundaries. |
| `linteffect/no-runpromise-in-non-async-test-body` | Discarded direct `Effect.runPromise(...)` calls in `*.test.*`, `*.spec.*`, and `__tests__` files. | Tests must await or return runtime execution so the framework observes completion. |
| `linteffect/require-effect-flip-for-error-test` | Direct `await expect(Effect.runPromise(effect)).rejects...` assertions in conventional test files. | An expected typed Effect failure is clearer when `Effect.flip` yields the error as a value for structural assertions. |
| `linteffect/no-test-mock-layer-when-default-available` | A direct `Layer.succeed(...)` or `Layer.effect(...)` sibling of `SomeService.Default` in the same `Layer.provide(...)` call. | An explicit default composition and a sibling replacement layer can hide which service contract the test exercises. |

These rules are deliberately syntax-only. They require an Effect ecosystem import;
they do not resolve aliases, infer Effect return types, or follow values through
variables. `require-span-on-public-service-method` accepts either data-first
`Effect.withSpan(program, "operation")` or a visible Effect call followed by
`.pipe(Effect.withSpan("operation"))`. A pipe on an opaque receiver can still warn.

The [paired observability examples](examples/effect4-consumer/src/qualification/testingObservabilityAndQa)
qualify current class, functional and class-expression `Context.Service.make`
forms, untraced constructors and current catch/Cause/reason handlers, including
literal handler maps. Select `effect3.testingObservabilityAndQa` to retain legacy
`Effect.Service` and `catchAll` policy. Collection remains import-order independent
and deduplicates report nodes. These are local syntax checks: unused callbacks
can warn, empty context objects satisfy logging policy, and an unexecuted
annotation can suppress it. Inferred exports and stored Effects remain opaque;
`withSpan` syntax does not prove that tracing is enabled. Runtime contracts verify
logger routing/annotations and spans ending once on value, failure and interruption.
Legacy tracing proxies object failures; public `Cause.originalError` preserves
access to the original instance. Current fixtures retain direct failure identity.

The three test-shape rules are strict opt-in checks: use
`testingObservabilityAndQa` when a repository follows this test style; they are
not in `recommended`. For an expected typed failure, the preferred pattern from
[EffectPatterns service-test guidance](https://github.com/PaulJPhilp/EffectPatterns/blob/main/docs/SERVICE_PATTERNS.md)
is to apply [`Effect.flip`](https://effect-ts.github.io/effect/effect/Effect.ts.html#flip),
execute the flipped Effect, and assert the returned error's `_tag`, message,
and structured fields. `Effect.flip` moves the expected typed failure into the
success channel, making the assertion explicit. This rule deliberately matches
only a direct `expect(Effect.runPromise(...)).rejects` shape; ordinary
JavaScript rejection assertions, aliases, helpers, and other promise chains are
out of scope.

Configure path-sensitive rules independently when a repository uses different
application and configuration boundaries:

```ts
import { defineConfig } from "oxlint";
import { platformAndBoundaryHygiene } from "@opsydyn/oxlint-effect";

export default defineConfig({
  plugins: ["typescript"],
  jsPlugins: [...platformAndBoundaryHygiene.jsPlugins],
  rules: {
    ...platformAndBoundaryHygiene.rules,
    "linteffect/no-node-platform-in-shared-code": [
      "error",
      { boundaryPaths: ["apps/**", "server/**"] },
    ],
    "linteffect/no-process-env-direct-read": [
      "error",
      {
        boundaryPaths: ["apps/**", "server/**"],
        configPaths: ["packages/config/**"],
      },
    ],
    "linteffect/no-hidden-effect-execution": [
      "error",
      { boundaryPaths: ["apps/**", "server/**"] },
    ],
    "linteffect/no-new-date-in-domain-logic": [
      "error",
      { boundaryPaths: ["apps/**", "server/**"] },
    ],
    "linteffect/no-boundary-try-catch-without-effect-map": [
      "error",
      { boundaryPaths: ["apps/**", "server/**"] },
    ],
  },
});
```

### Concurrency Safety

**Version scope:** plugin **2.2.0 and later** changes the three race/shared-state
rules below for both majors. Published 2.1.x retains the
previous policy. Rule IDs, group selection and preset membership are unchanged.
These three rules now resolve actual value imports: `Effect as Fx`, namespace
imports from `effect` / `effect/Effect`, and named subpath operations. Direct,
curried and terminal pipe forms are supported; shadowed and type-only bindings
are excluded. This does not claim alias support for every concurrency rule.

Race warnings require visible resource-shaped acquisition without a local
cleanup owner. Pure or opaque operands do not need dummy finalizers. Cleanup on
another branch does not own an acquisition. Collection mutation warnings require
an explicit literal budget above one, global `Infinity` or `"unbounded"`; omission
and `1` are sequential and clean. Later opaque spreads/computed keys, named
budgets and legacy `"inherit"` remain unknown, not proven safe. Same-file lexical
ownership excludes worker-local/shadowed bindings and unexecuted callbacks.

See paired [Effect 4 failures](examples/effect4-consumer/src/concurrency-accuracy.bad.ts)
and [clean controls](examples/effect4-consumer/src/concurrency-accuracy.good.ts), or
the [legacy failures](examples/effect3-consumer/src/concurrency-accuracy.bad.ts)
and [controls](examples/effect3-consumer/src/concurrency-accuracy.good.ts).
The packed harness checks exact diagnostics, ordered values, atomic updates,
first-success/first-completion semantics, and the existing loser-release contracts.

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-unbounded-effect-all` | Visible `"unbounded"` or `Infinity` concurrency on `Effect.all`, including stored/tuple inputs. | Omitted options are sequential and clean. Last explicit properties win; later opaque spreads/computed keys and named options are not resolved. Unknown budgets are not proof of safety. |
| `linteffect/no-fire-and-forget-fork` | V4: discarded direct/curried `forkChild` / `forkDetach` constructors, yielded handles and terminal pipe operators, including startup options. Legacy: bare `Effect.fork` statements only. | Bare construction is lazy, not a launched fiber. Retain and join/await/interrupt executed handles; children follow parent lifetime, detached fibers do not. `forkScoped` / `forkIn` are excluded; stored aliases and nonterminal pipes are not inferred. |
| `linteffect/no-fork-in-loop` | V4: `forkChild` / `forkDetach` in the own body of `for`, `for...of`, `for...in`, `while`, or `do...while`, including direct/curried/terminal-pipe startup forms. Legacy: broad nested `Effect.fork` traversal. | Retaining handles does not impose a collection budget; prefer bounded `Effect.all` / `Effect.forEach`. Scoped APIs remain excluded, which is not proof of bounded work. V4 skips nested function definitions. |
| `linteffect/no-race-without-cleanup` | Visible resource-shaped acquisition in a race branch without a local cleanup owner. Both majors support direct/curried/terminal-pipe `race`, `raceAll`, `raceFirst`; v4 adds `raceAllFirst`. | Races interrupt losers, not manually acquired resources. Pure/opaque operands stay clean. A sibling's cleanup is not ownership. Resource names and scope/finalizer wrappers are heuristics, not release proof; stored bodies and cross-file owners are not inferred. |
| `linteffect/no-unobserved-fiber` | V4: yielded `forkChild` / `forkDetach` handles without a same-binding `Fiber.join`, `await`, `interrupt`, reference pipe or direct return. Legacy: direct `Effect.fork` initializers matched by file-wide name. | V4 lexical references keep same-name/shadowed observations separate; lazy Effects and scoped APIs stay clean. Return transfers ownership, not a guarantee of later observation. Aliases/aggregate observers and arbitrary wrapped initializers are not inferred; reference presence does not prove execution. |
| `linteffect/no-unbounded-concurrent-retry` | Visible `Effect.retry` inside `Effect.all` / `Effect.forEach` arguments with an explicit unbounded budget. | Prevents visible retry fan-out; sequential and finite budgets stay clean. Retry duration/count and opaque helpers are not inferred. Bound both concurrency and retry/backoff policy. |
| `linteffect/no-blocking-call-in-effect` | Identifier calls ending in `Sync`, or literal `fs` / `crypto` / `zlib` members ending in `Sync`, inside `Effect.sync` / `gen`; v4 also recognises self-bound `gen` and direct/named generator `fn`. | Sync suffixes are a heuristic, not import/performance analysis. Use genuinely asynchronous APIs via v4 `callback` (legacy `async`) / `tryPromise`, or a worker for blocking work. A Promise wrapper does not offload it. V4 skips nested function definitions; legacy traversal is broad. |
| `linteffect/no-promise-concurrency-in-effect` | Literal `Promise.all`, `allSettled`, `race`, or `any` inside `sync` / `gen` or recognised major-specific logic callbacks; v4 adds self-bound `gen` and direct/named generator `fn`. | Prefer bounded `Effect.all` / `forEach`, legacy `either` / v4 `result` for typed outcomes, `raceFirst` for first completion and `race` for first success. Underlying operations must observe cancellation signals. Defects/interruption and `AggregateError` require explicit semantics, not a mechanical swap. V4 skips nested definitions; aliases/computed calls are not inferred. |
| `linteffect/no-shared-mutable-state-across-fibers` | Captured scalar writes and known container mutations, including const containers, in inline explicitly parallel `all` / `forEach` work or legacy `fork` / current child-detached forks. Both majors use lexical identity. | Prefer atomic `Ref.update` or immutable aggregation. Sequential/opaque collections, local/shadow bindings and unused callbacks stay clean. Stored task bodies and object-property writes are not inferred; syntax is not execution/data-race proof. |
| `linteffect/no-timeout-with-noninterruptible-promise` | V4: direct/curried/terminal-pipe `timeout`, `timeoutOption` or `timeoutOrElse` around literal `promise` / `tryPromise` adapters without callback parameters. Legacy: direct `timeout`, always flags `promise`, flags `tryPromise` without parameters. | Timeout interrupts the wrapper; the operation must honour its forwarded AbortSignal. Parameter presence is not cancellation proof, and named inputs/nonterminal pipes are not resolved. Legacy's signal-aware `promise` warning is retained despite that API supporting cooperative cancellation. Timeout failure is v4 `TimeoutError`, legacy `TimeoutException`. |
| `linteffect/no-uninterruptible-concurrent-region` | V4: direct or terminal-pipe masking around inline collection, current child/detached/scoped/in forks, success/first-completion races or `Queue.take` / `PubSub.take`; traverses recognised gen/fn and logic callbacks, not ordinary nested definitions. Legacy: broad old fork/race/collection/Queue.take traversal. | Broad masking can defer cancellation until work finishes. Keep critical sections short and restore long-running work with `uninterruptibleMask`; restore reinstates ambient status, so use `interruptible` when overriding an already-masked caller is intended. Scoping alone does not restore interruption. Lazy syntax is not execution or child-mask proof; named bodies are not resolved. |
| `linteffect/no-unbounded-queue-or-pubsub` | Explicit `Queue.unbounded` / `PubSub.unbounded`; v4 also detects `Queue.make` with omitted/undefined options or inline missing/undefined/Infinity capacity, and `PubSub.makeAtomicUnbounded`. | Use bounded suspend/backpressure constructors with an owned capacity. Named/spread options and computed capacities are not evaluated; clean syntax is not capacity validation. Dropping/sliding changes delivery semantics. V4 PubSub subscriptions use `PubSub.take`, legacy subscriptions use `Queue.take`; scope subscriptions and shut down owned buffers. |
| `linteffect/no-global-mutable-concurrency-state` | Module/global scalar and container writes from inline explicitly parallel collections or supported forks, resolved by lexical binding in both majors. | Own atomic `Ref` state per service/execution or aggregate immutable results. Function-owned state is not global. Sequential/opaque collections and shadowed bindings stay clean; property writes, stored tasks and general execution safety are not inferred. |
| `linteffect/no-yield-with-held-semaphore-permit` | V4: instance/namespace `Semaphore.withPermit` / `withPermits`, including curried/terminal pipes, around visible waits, Promise adapters or current concurrent work in recognised gen/fn bodies. Legacy: `Effect.Semaphore.withPermits` and direct/curried `TSemaphore` forms with broad traversal. | Strict-only coordination policy, not permit-leak detection. Narrow unrelated waits when semantics allow; async I/O may intentionally be permit-bound, and moving it outside changes concurrency limits. Named tasks, ordinary nested definitions in v4 and other acquisition APIs are not inferred. |
| `linteffect/no-yield-with-held-mutable-ref` | Four effectful modifier names: `modifyEffect`, `modifySomeEffect`, `updateEffect`, `updateAndGetEffect`. V4: literal `SynchronizedRef` / `SubscriptionRef` namespaces, direct/curried/terminal-pipe forms and visible waits/current concurrent work through recognised gen/fn callbacks. Legacy: namespace/instance forms with broad traversal. | Strict-only short critical-section policy. Move only independent work outside, retaining a synchronous state transition; splitting state-dependent I/O can lose atomicity. V4 skips ordinary unused helpers, named callback bodies and unrelated object methods. Other modifier names remain outside this rule. |
| `linteffect/no-unscoped-background-fiber` | V4: direct/curried/terminal-pipe `forkDetach`, including returned/joined handles and a scope inside the detached child. Empty/undefined/inline-options factories stay clean. Legacy: direct `forkDaemon` without a visible `supervised` marker in child work. | Strict-only scoped-lifetime policy: use `forkScoped` / `forkIn` or child ownership. Joining/returning observes or transfers a handle, not scoped teardown. Legacy supervision observes but does not itself interrupt; v4 removed `Effect.supervised`. Intentional detached ownership still warns; stored factory aliases/named options are not inferred. |
| `linteffect/no-manual-deferred-coordination` | V4: direct `Deferred.make` / `makeUnsafe` bindings and same-binding awaits, including captured closures. Recognises current timeout/race, interruptible/scoped and same-binding finalizer markers; supports direct/curried/terminal timeout/race forms. Legacy: function-local name matching with `make` / `unsafeMake` and old protection tables. | Strict-only completion/cancellation ownership policy. V4 distinguishes shadowed finalizer bindings and does not treat a timeout fallback callback as bounded source work. Scope, interruptibility or finalizer reference presence is not proof of execution or eventual completion; named latch aliases are not resolved. |
| `linteffect/no-acquire-without-scoped-release` | Resource-shaped acquisition names inside inline collection/fork/race work. V4 adds current child/detached/scoped/in forks, first-completion races, curried/terminal pipes and recognised gen/fn/logic/adapter/mapped callbacks; skips ordinary unused definitions. Legacy: old fork/race names and broad traversal. | Own actual release with `acquireRelease`, `acquireUseRelease` or registered finalizers. Existing scope and name-matched finalizer markers remain coarse exclusions, not cleanup proof: a bare scope does not release a raw resource. Naming is a heuristic; stored tasks, aliases and generic factory names are not resource-type inference. |

Scheduling/fork anti-patterns and repairs are typechecked in the
[Effect 4 corpus](examples/effect4-consumer/src/qualification/concurrencySafety/)
and [legacy Effect 3 corpus](examples/effect3-consumer/src/qualification/concurrencySafety/).
Their runtime contracts verify ordered values, original failure identity,
bounded scheduling/retries, parent/scoped interruption, explicit detached
cleanup and race-loser resource release. Q18 adds
[async/shared-state contracts](examples/effect4-consumer/src/qualification/concurrencySafety/async-state.contracts.ts)
for callback adapters, ordered outcomes, cooperative loser cancellation and a
deterministic lost-update counterexample repaired with `Ref.update`.
Q19's [cancellation/buffer contracts](examples/effect4-consumer/src/qualification/concurrencySafety/cancellation-buffers.contracts.ts)
advance TestClock rather than assert elapsed time, verify cooperative abort,
deferred interruption/exactly-once finalizers, and bounded FIFO/backpressure
with a live scoped PubSub subscriber. Unbounded PubSub's reported capacity is
`Number.MAX_SAFE_INTEGER`, not a memory-safety guarantee.
Q20's [ownership/coordination contracts](examples/effect4-consumer/src/qualification/concurrencySafety/ownership-coordination.contracts.ts)
prove a module-state lost update, per-execution `Ref.update` repair, Deferred
success/failure/interruption and timeout outcomes, and permit contention with
exactly-once release on success, failure and interruption. A scoped bare latch
is an explicit lint-clean limitation: external interruption still owns teardown.
Compiler-negative controls distinguish legacy `unsafeMake(FiberId)` and
`Effect.Semaphore.withPermits` from current `makeUnsafe()` and `Semaphore` APIs.
Legacy `TSemaphore` wraps Effect work, with work-first direct and semaphore-first
curried forms; it is not a current-v4 API.
Q21's [ref/lifetime/acquisition contracts](examples/effect4-consumer/src/qualification/concurrencySafety/ref-background-acquisition.contracts.ts)
verify lock contention, independent-delta repair, unchanged state on modifier
failure/interruption, detached work surviving caller completion, owned-child
teardown and resource finalization on all three exit paths. Resources are typed
stand-ins with counted release, not native filesystem/network qualification.
V4 `modifySomeEffect` returns `Effect<[result, Option<state>]>`; legacy takes a
fallback and `Option<Effect<[result, state]>>`. Both no-update branches preserve
state and result. Do not mechanically port the optional modifier's signature.
The allocated concurrency and resource-lifetime batches and cross-group
composition are locally qualified for the documented forms.
V4 fiber observation and shared-state checks use Oxlint's
lexical scope metadata, not TypeScript type inference; they do not require
`typeAware` or enable compiler diagnostics.
Qualification uses completion markers and a 60-second deadlock watchdog, not
timing-based behavioural assertions. Qualification remains scoped to the
documented calling forms and pinned package versions.

### Resource Lifetime

These rules use a central syntax-only resource vocabulary (`client`, `connection`,
`conn`, `pool`, `db`, `database`, `file`, `socket`, `stream`, `server`,
`subscription`, and `handle`). They require an Effect ecosystem import and
support the same `boundaryPaths` option as the other lifecycle rules.

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-manual-resource-close` | Resource-like `.close()`, `.destroy()`, `.dispose()`, or `.cleanup()` outside release/finalizer arguments. V4 includes effect-valued `Scope.addFinalizer`. | Encourages owned cleanup; callback presence is not execution proof. |
| `linteffect/no-unbound-scope` | `Scope.make()` without a same-function, same-binding `Scope.close`, or a matching acquire/release callback. Legacy policy also accepts `Effect.scoped`/`Layer.scoped` markers. | Exposes unowned manual scopes. V4 scoping alone does not close a separately created scope. |
| `linteffect/no-resource-succeed-escape` | `Effect.succeed(resourceLike)` for client, connection, pool, file, socket, stream, server, subscription, or handle-shaped values. | Keeps live resource lifetimes inside scoped Effect ownership; this heuristic is focused-only rather than recommended. |
| `linteffect/no-resource-without-acquire-release` | Runtime: resource-like `open` / `connect` / `create` / `start` / `listen` / `subscribe` / `acquire` calls without a release owner. | Makes resource ownership explicit across failure, interruption, and shutdown. |
| `linteffect/no-request-scoped-long-lived-resource` | Strict: resource acquisition/construction in named handlers; v4 follows inline gen/fn, mapping and sync/suspend/Promise callbacks. | Keeps long-lived pools in application Layers; intentionally request-owned resources can still warn. |
| `linteffect/no-global-resource-singleton` | Strict: resource-shaped module constructors, including blocks/static fields. | Keeps shutdown owned by Layers; v4 advice uses Context.Service, legacy advice retains Effect.Service. |
| `linteffect/no-run-with-open-resource` | Runtime: `Effect.run*` alongside an unowned resource creation in the same lexical function. | Flags possible unmanaged lifetime; does not prove execution order or whether a handle remains open. |
| `linteffect/no-nested-acquire-release` | Strict: three acquisition calls within one acquisition tree, including siblings. | Encourages named owners and manageable release boundaries; not a leak detector. |
| `linteffect/no-missing-layer-provision-at-run` | Strict: a visible Service-shaped yield without a visible `Effect.provide` or `Layer.provide`. | Encourages visible Layer ownership; not compiler-proven dependency completeness. |

Q22's cleanup, scope and success-value examples use pinned Effect 3.21.4/4.0.0
consumers. Behavioural qualification is recorded in the
[campaign report](docs/superpowers/reports/2026-10-01-effect4-complete-qualification.md#q22-cleanup-manual-scopes-and-resource-success-values);
Historical Q22-Q24 closure passed the then-current 30 KB size gate.

Prefer the supplied `Effect.scope` inside `Effect.scoped`, or acquire a manual
`Scope.make()` with `Effect.acquireUseRelease` and release it using
`Scope.close(scope, exit)`. Both majors register effect-valued finalizers with
`Scope.addFinalizer(scope, effect)`, and exit-aware callbacks with
`Scope.addFinalizerExit(scope, exit => effect)`. Current interruptible acquisition
uses `Effect.acquireRelease(acquire, release, { interruptible: true })`; legacy
`acquireReleaseInterruptible` instead passes only the exit to its release callback.
V4 acquire/release APIs in these examples are data-first only.

These checks are not resource escape analysis. Named callbacks, aliases and
computed properties remain opaque. The legacy detector retains warnings on valid
curried release callbacks and effect-valued `Scope.addFinalizer` cleanup. A visible
`Scope.close` can be lazy or unreachable; legacy scoped markers can leave a manual
scope open. `no-resource-succeed-escape` remains focused-only and can warn inside
owned use or on immutable `client.value`, while a generic alias can escape without
warning. Do not mechanically rename values to silence it. The repairs export data
after owned use; runtime controls demonstrate once-only release on success,
failure and interruption, repeated scope close, premature double cleanup and an
already-closed returned handle. Typed stand-ins do not qualify native I/O behaviour.

Q23 adds [paired acquisition/request/singleton examples](examples/effect4-consumer/src/qualification/resourceLifetime)
and application-layer lifetime contracts. V4 rejects removed
`Layer.scoped`/`acquireReleaseInterruptible` ownership markers. Request/global
rules accept `effectVersion` alongside `boundaryPaths`; select
`effect3.resourceLifetime` for legacy traversal and repair advice. Current request
analysis follows recognised inline callbacks but skips unused ordinary functions;
factory/constructor aliases and computed properties remain opaque. Raw acquisition
inside `Effect.scoped` retains a coarse clean marker but still needs real release.
One application Layer shares a pool across requests and finalizes it once;
separately providing that Layer per request is not that lifetime repair.

Q24 adds paired nesting/provision/runner examples in the same directory. Named
acquisition composition preserves reverse-order, once-only cleanup on success,
failure and interruption. Nesting counts descendant acquisitions, not depth alone.
V4 provision checks follow native binding identity and recognised inline workflows;
legacy first-name resolution and unused-function traversal are retained. A valid
`run*With` context can still warn under this strict visible-Layer policy, while an
unexecuted provide marker can suppress it. Service-like names are not type proof.
Open-resource checks have no `boundaryPaths` option and retain lexical
co-occurrence warnings even when acquisition happens after execution or is closed
manually. Opaque factories remain outside local analysis. Consult the examples
before applying a repair; renaming or adding a lazy marker does not own a resource.

`Scope.global` remains a deferred candidate because the supported Effect API does
not currently expose it; it is not part of the v1 export surface.

### Pipeline Shape and Sequencing

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-nested-effect-call` | Deeply nested `Effect.xx(Effect.yy(...))` calls. | Flattens sequencing into readable pipelines. |
| `linteffect/no-effect-ladder` | Nested Effect combinator ladders in assignments or returns. | Avoids control flow hidden inside expression towers. |
| `linteffect/no-flatmap-ladder` | Nested `Effect.flatMap` and `map` plus `flatten` ladders. | Encourages one clear bind point after context is built. |
| `linteffect/no-pipe-ladder` | Nested `pipe(...)` or method `.pipe(...)` chains. | Keeps pipelines flat and scan-friendly. |
| `linteffect/no-call-tower` | Effect calls passed directly into other Effect calls. | Makes intermediate effects named or piped. |
| `linteffect/no-effect-orElse-ladder` | `Effect.orElse` wrapped around sequencing chains. | Keeps error handling at an explicit decision point. |
| `linteffect/no-effect-wrapper-alias` | Const/function aliases that only wrap Effect calls. | Discourages wrapper choreography with no domain meaning. |
| `linteffect/warn-effect-sync-wrapper` | `Effect.sync(() => someCall())` around non-console calls. | Avoids hiding side effects behind vague sync wrappers. |
| `linteffect/no-effect-side-effect-wrapper` | `Effect.as` or `Effect.zipRight` around side-effecting operands. | Prevents side effects from being disguised as discarded values. |
| `linteffect/no-effect-all-step-sequencing` | Sequential side effects hidden in `Effect.all(..., { concurrency: 1 })`. | Reserves `Effect.all` for aggregation, not imperative step lists. |
| `linteffect/no-effect-succeed-variable` | `Effect.succeed(variable)` used as a branch placeholder. | Encourages selecting plain values before entering Effect flow. |

### Branching and Local Control Flow

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-imperative-control-flow` | Imperative branches, loops and try statements. | Use Match, folds and typed recovery. |
| `linteffect/no-reassignment` | Mutable bindings, writes and deletes. | Derive new values. |
| `linteffect/no-mutable-collections` | Native mutable collection construction and common mutation calls. | Use persistent collections and copying methods. |
| `linteffect/require-deep-readonly` | Mutable nested TypeScript members, arrays and collection types. | Declare readonly data at each level. |
| `linteffect/no-if-statement` | Imperative `if` statements in Effect-imported files, including ordinary logic. | Use Match/Option/Result decisions (legacy Either); this is a file-wide syntax policy. |
| `linteffect/no-switch-statement` | Imperative `switch` statements in Effect files. | Encourages exhaustive domain matching. |
| `linteffect/no-ternary` | Ternary expressions in Effect files. | Keeps decisions explicit and named. |
| `linteffect/no-try-catch` | `try/catch`. | Keeps failures in typed Effect error channels. |
| `linteffect/no-arrow-ladder` | Nested arrow IIFEs. | Avoids local wrapper control flow. |
| `linteffect/no-iife-wrapper` | Immediately invoked function wrappers. | Moves decisions into named values or pipelines. |
| `linteffect/no-return-in-arrow` | `return` inside block-bodied arrow callbacks. | Prefers expression callbacks for simple pipeline steps. |
| `linteffect/no-return-in-callback` | `return` inside inline function callbacks. | Reduces hidden local control flow. |
| `linteffect/no-return-null` | `return null` in Effect files. | Uses `Option.none` or typed failures instead of null sentinels. |
| `linteffect/no-branch-in-object` | Match/Option/Result decisions inside object values; legacy selects Either. | Compute decisions first, then build data; recursive object scanning includes nested/unused callbacks, not resolved binding ownership. |

### Option, Match, and Data Normalization

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-option-as` | `Option.as(...)`. | Makes selection explicit with `Option.map` or `Option.match`. |
| `linteffect/no-match-void-branch` | Match branches returning `Effect.void`. | Avoids no-op branches that hide guard-style control flow. |
| `linteffect/no-match-effect-branch` | Multi-step sequencing inside Match or Option branches. | Selects data in Match/Option, then runs one Effect pipeline. |
| `linteffect/no-model-overlay-cast` | `as` assertions on decoded model flow. | Avoids hiding schema drift with unchecked overlays. |
| `linteffect/no-unknown-boolean-coercion-helper` | Local unknown-to-boolean checks paired with null fallback matching. | Moves boolean normalization to the schema boundary. |
| `linteffect/no-fromnullable-nullish-coalesce` | Current `Option.fromNullishOr(value ?? null)` or `?? undefined`; legacy `Option.fromNullable`. | Passes nullable sources directly without rewrapping noise. |
| `linteffect/no-option-boolean-normalization` | Repeated `Option.match` boolean normalization. | Normalizes once at the boundary and reads typed booleans later. |
| `linteffect/no-string-sentinel-return` | `Effect.succeed("token")` sentinel returns. | Uses domain values, Option/Result (legacy Either), or tagged unions for decisions. |
| `linteffect/no-string-sentinel-const` | String constants used as state/status tokens. | Avoids ad hoc string state machines. |

### Atom, State, and Platform Boundaries

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-effect-sync-console` | `console.*` inside `Effect.sync`. | Uses `Effect.log*` or a real logging boundary. |
| `linteffect/no-atom-registry-effect-sync` | Atom or atom registry operations wrapped in `Effect.sync`. | Keeps atom operations in the atom flow. |
| `linteffect/no-family-collection-read` | `Atom.family` projections that read broad collection atoms. | Keeps keyed atoms keyed instead of coupling to whole collections. |
| `linteffect/no-naked-object-state-update` | Ref.update/modify callback spreads, three-argument empty-target Object.assign, fromEntries containing entries and every direct JSON parse/stringify; no import gate. | Use explicit Struct/Record transitions and data-schema .make plus own-major JSON codecs. Current Record.modify returns Option; preserve missing keys. Current Schema.make builds ASTs, not data. |
| `linteffect/no-wrapgraphql-catchall` | Recursive pipe scan combining wrapGraphqlCall/applyResponse with current catch/catchEager (legacy catchAll); v4 recognises eager response mapping. | Preserve structured errors at the response boundary. The name/pipe heuristic does not prove ordering or actual GraphQL ownership; data-first, alias and import-order gaps remain. |

### Domain Modeling

**Since 2.7.0.** By default, the 11 `domainModeling` rules check
files importing `effect`, an `effect/*` subpath or `@effect-atom/atom-react`,
even when the import follows a declaration. To check import-free models and
exclude transport DTOs, set `domainPaths` on the rules you want to scope:

```ts
import { defineConfig } from "oxlint";
import { domainModeling, type EffectRuleEntry } from "@opsydyn/oxlint-effect";

const domainPaths = ["**/domain/**", "packages/orders/model/**"];
export default defineConfig({
  jsPlugins: [...domainModeling.jsPlugins],
  rules: Object.fromEntries(Object.keys(domainModeling.rules).map(name =>
    [name, ["error", { domainPaths }] satisfies EffectRuleEntry],
  )),
});
```

For Effect 3 use `effect3.domainModeling`. The list **replaces** the import
gate per rule: `[]` matches nothing, `*` matches within a path segment, and
`**` spans directories. `boundaryPaths` still excludes runtime files from
`no-new-date-in-domain-logic`. Combine `domainPaths` and `schemaFlagPairs` in
the same options object when configuring lifecycle flags.

The other half of `ddd`, `errorModeling`, does not take `domainPaths`. Use
Oxlint file overrides to limit those checks, or spread `errorModeling.rules`
alongside the scoped rules to keep them project-wide. The standalone
positional boolean rule is still opt-in. Compare the [import-free failures](examples/shared/ddd-foundations/domain/orders.bad.ts),
[typed model](examples/shared/ddd-foundations/domain/orders.good.ts) and
[transport control](examples/shared/ddd-foundations/transport/orders.good.ts).

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-raw-domain-id-alias` | `type UserId = string` and similar raw ID aliases. | Branded IDs prevent swapped identifiers across boundaries. |
| `linteffect/no-boolean-domain-flag` | Boolean behavior flags such as `shouldNotifyCustomer`. | Replaces hidden modes with commands, tagged unions, or explicit functions. |
| `linteffect/no-magic-domain-string` | Raw string comparisons such as `status === "approved"`. Excludes `typeof` and static `_tag` checks in either order. | Keeps status vocabulary explicit without penalizing type guards. |
| `linteffect/no-raw-domain-primitive-params` | Domain-looking functions with several raw string/number params. | Introduces branded values or command objects for meaningful inputs. |
| `linteffect/no-raw-time-domain-field` | Time-looking fields typed as `number` or `Date`. | Models durations and clock boundaries explicitly. |
| `linteffect/no-overloaded-options-object` | `opts`, `options`, or `config` typed as `any` or `object`. | Uses Schema decoding or named config models instead of loose bags. |
| `linteffect/no-domain-logic-in-conditional` | Multi-clause business rules embedded in boolean expressions. | Extracts named predicates or validation Effects that can be tested. |
| `linteffect/no-implicit-state-machine-object` | Multiple lifecycle flags combined in a condition. Opt in to checking configured boolean pairs in `Schema.Struct` declarations. | Models impossible states away with tagged unions. |
| `linteffect/no-adhoc-domain-error` | `Effect.fail("...")` and `throw new Error("...")` in domain code. | Uses structured tagged errors for recovery and observability. |
| `linteffect/no-domain-meaning-by-folder-only` | Admin/public/internal meaning encoded only in names around raw IDs. | Represents context in types, commands, policies, or services. |
| `linteffect/no-new-date-in-domain-logic` | Global `new Date(...)` outside runtime boundaries, not a shadowed constructor. | Makes time an explicit input. |

The direct failure checks (`no-adhoc-domain-error`, `no-expected-state-as-error`,
`no-effect-fail-error-message`) and public Effect return-channel checks follow
named aliases, namespaces, and direct `effect/Effect` imports. Type-only imports
count for annotations, not runtime calls. A local object named `Effect` is not
the library. These checks do not follow re-exports, assigned aliases, or
inferred return types. See [binding failures](examples/shared/ddd-foundations/domain/bindings.bad.ts)
and [clean controls](examples/shared/ddd-foundations/domain/bindings.good.ts).

Configure pairs when the domain says those flags describe the same lifecycle.

```ts
rules: {
  "linteffect/no-implicit-state-machine-object": [
    "error",
    { schemaFlagPairs: [["open", "asking"]] },
  ],
}
```

This reports an inline Effect `Schema.Struct` containing both named fields as
direct `Schema.Boolean` members. The rule resolves the Effect Schema import,
including import aliases. Spreads, computed keys, and wrapped or referenced
schemas are outside the check. The existing conditional check also runs when
the option is omitted.

### Strict functional programming

Use `functionalStrict` for Effect 4 or `effect3.functionalStrict` for Effect 3. The four opt-in rules run even in files without an Effect import. They are part of `allRules` and leave the recommended and DDD presets unchanged.

```ts
import { defineConfig } from "oxlint";
import { functionalStrict } from "@opsydyn/oxlint-effect";

export default defineConfig({
  jsPlugins: [...functionalStrict.jsPlugins],
  overrides: [{ files: ["src/**/*.ts"], rules: functionalStrict.rules }],
});
```

| Rule | Scope |
| --- | --- |
| `no-imperative-control-flow` | Reject if, switch, ternaries, try and loops. Use matchers, typed failures and folds. |
| `no-reassignment` | Reject let, var, assignment, updates and delete, including nested writes. |
| `no-mutable-collections` | Reject native array, map and set constructors, common mutating array methods, Object mutators and writes on directly typed or constructed native maps and sets. |
| `require-deep-readonly` | Check nested property and index signatures, mapped types, class fields, parameter properties, array and tuple types and collection references. |

For example, `Readonly<{ dogs: { name: string }[] }>` still permits mutation. Use `Readonly<{ dogs: readonly { readonly name: string }[] }>`. A direct `Readonly` wrapper covers one level. Use `ReadonlyArray`, `ReadonlyMap` and `ReadonlySet` for collection contracts. Keep stateful resources at explicit boundaries.

These are syntax checks. They cannot freeze data, follow every alias, inspect imported type definitions or infer every mutation through a method. Array mutator names are heuristic and can match unrelated instance methods. Qualified names, dynamically computed keys and method aliases can escape detection. Use TypeScript and runtime tests alongside this preset.

### Strict DDD

**Since 2.7.0.** The 46-rule `dddStrict` preset includes all 22
`ddd` rules and three checks each for domain integrity, [representable states](#representable-states),
[aggregate integrity](#aggregate-integrity), [bounded contexts](#bounded-contexts),
[pure decisions](#pure-decisions), [error contracts](#error-contracts),
[commands and events](#commands-and-events) and [boundary validation](#boundary-validation).
Existing `ddd`, `domainModeling`, `recommended` and
`typeAware` selections are unchanged. Both majors' `allRules` include the
additions. To apply the entire preset only to the domain:

```ts
import { defineConfig } from "oxlint";
import { dddStrict } from "@opsydyn/oxlint-effect";

export default defineConfig({
  jsPlugins: [...dddStrict.jsPlugins],
  overrides: [{ files: ["**/domain/**/*.ts"], rules: dddStrict.rules }],
});
```

Use `rules: dddStrict.rules` at the top level for a domain-only package.
For Effect 3, import `effect3` and use `effect3.dddStrict`. The rules-only
exports are `dddStrictRules` and `effect3.dddStrictRules`. There is no need
to enable `ddd` separately.

| Rule | Reports | Prefer |
| --- | --- | --- |
| `linteffect/no-domain-brand-assertion` | `raw as OrderId` or `<OrderId>raw` when the target is a locally known Effect brand. | Decode untrusted inputs with a validated schema; for trusted values use its constructor. |
| `linteffect/no-raw-schema-domain-id` | Inline `id`, `customerId`, `orderID` or `order_id` fields declared directly as `Schema.String`, `Number` or `BigInt` in `Struct` or `TaggedStruct`. | Reference a branded ID schema. Keep wire primitives in the adapter. |
| `linteffect/no-primitive-domain-return` | Explicitly widening a branded value to `string`, `number`, `bigint` or `boolean` in an exported function, including `Effect.succeed(id)` with an explicit primitive success type. | Preserve the branded return type or let TypeScript infer it. |
| `linteffect/no-optional-state-payload` | A closed discriminator with optional state data, such as `approvedBy?` on a pending/approved record. | Require the field on the variant that owns it. Keep independent metadata optional. |
| `linteffect/no-state-boolean-cluster` | Conflicting lifecycle booleans such as `isApproved` and `isRejected` on one model. | Use a single state or a tagged union when the flags are mutually exclusive. |
| `linteffect/require-exhaustive-domain-match` | A final `Match.orElse` after literal or tag cases on a locally known closed union. | Name each case and end with `Match.exhaustive`; keep genuine fallbacks on open input. |
| `linteffect/no-direct-aggregate-mutation` | External writes such as `order.state = next`, `order.lines.push(line)` or `Object.assign(order, patch)`. | Ask the aggregate to perform a transition. |
| `linteffect/no-aggregate-state-overlay` | Replacing a known aggregate field or applying an opaque patch after a spread or in `Object.assign({}, order, patch)`. | Validate the change and construct the next state explicitly. |
| `linteffect/no-public-aggregate-setter` | A public instance setter or `setX` member that only copies its parameter into `this`. | Expose an operation such as `approve()` that enforces the invariant. |
| `linteffect/no-cross-context-internal-import` | Orders reaches into `contexts/billing/internal` through an import or re-export. | Import Billing's public API. Its own modules can still use its internals. |
| `linteffect/no-infrastructure-in-domain` | Domain code depends on an infrastructure module, including its types. | Define a port in the model and supply the adapter at the application boundary. |
| `linteffect/no-transport-model-in-domain` | Domain code imports a wire model, including a type-only dependency. | Decode the input at the edge and pass a domain value to the operation. |
| `linteffect/no-domain-ambient-io` | Global fetch, logging, storage, timers or environment access. | Read facts and perform I/O at the edge. |
| `linteffect/no-domain-nondeterminism` | Ambient time, randomness or identity generation. | Supply those values as inputs so a decision can be replayed. |
| `linteffect/no-runtime-in-domain` | Executing an Effect inside the domain. | Return the Effect and run it at the application boundary. |
| `linteffect/no-untyped-service-error-channel` | A service operation exposes Error, unknown or any. | Declare the failures callers can handle. |
| `linteffect/no-generic-error-union-member` | An Effect failure union includes a broad member. | Translate broad errors into tagged alternatives. |
| `linteffect/no-domain-defect-for-expected-failure` | A local tagged failure becomes a defect. | Keep recoverable outcomes in Effect.fail. |
| `linteffect/no-command-boolean-mode` | A boolean mode switch on an explicit command record. | Use named alternatives or separate commands. |
| `linteffect/no-unstructured-domain-event` | An explicit event record lacks a required literal discriminator. | Give it a stable tag such as `"Submitted"`. |
| `linteffect/no-write-in-query` | An explicit query calls a local command or constructs a known Ref write. | Keep reads in the query and move writes into a command. |
| `linteffect/no-unvalidated-domain-input` | An explicit `unknown` or `any` input cast to a model. | Decode the input instead of asserting its shape. |
| `linteffect/no-throwing-decoder-in-effect` | Applying a synchronous Schema decoder in Effect logic. | Use a decoder that returns a typed failure. |
| `linteffect/no-schema-import-as-validation` | Direct use of raw `JSON.parse` output despite an Effect Schema import. | Decode the JSON text against the intended schema. |

```ts
import { Schema } from "effect";

const OrderId = Schema.NonEmptyString.pipe(Schema.brand("OrderId"));
type OrderId = typeof OrderId.Type;

// Avoid: const Order = Schema.Struct({ id: Schema.String });
// Avoid: const unsafe = (raw: string) => raw as OrderId;
// Avoid: export const identify = (id: OrderId): string => id;
const Order = Schema.Struct({ id: OrderId });
export const decodeOrder = Schema.decodeUnknownSync(Order);
export const identify = (id: OrderId): OrderId => id;
```

The brand distinguishes IDs at compile time; `NonEmptyString` supplies the
runtime constraint. The synchronous decoder throws on invalid input. Use a
typed decoder when the boundary needs to recover from invalid data.

**Scope.** Each new rule uses the [domain import gate](#domain-modeling) or
its own `domainPaths` allowlist. `boundaryPaths` exclusions take precedence.
Both lists replace their respective defaults. For example, to check just
schema fields on both majors:

```ts
rules: {
  "linteffect/no-raw-schema-domain-id": ["error", {
    domainPaths: ["packages/orders/domain/**"],
    boundaryPaths: ["**/domain/wire/**"],
  }],
}
```

These options affect that rule only. A DTO and a domain schema can have
identical syntax. Select files explicitly rather than relying on a DTO suffix.
The brand detectors resolve Effect imports and local declarations, including
`typeof OrderId.Type`, `Schema.Schema.Type<typeof OrderId>` and intersections
with `Brand.Brand`. They do not follow imported domain types, arbitrary
aliases, spreads or helper calls. The return check looks at direct exported
functions, arrows and function expressions returning explicitly branded
bindings or `.make(...)` results, not business names or formatted strings.

For broader type safety, compose `dddStrictRules` with `typeAware.rules` and
explicitly enable native `typescript/no-unsafe-type-assertion` and
`typescript/no-unsafe-return` in a [type-aware run](#configure-type-aware-linting).
These 24 plugin checks require no type service and do not autofix.
See the [Effect 4 failures](examples/effect4-consumer/src/qualification/dddStrict/integrity.bad.ts)
and [repairs](examples/effect4-consumer/src/qualification/dddStrict/integrity.good.ts),
or the [Effect 3 failures](examples/effect3-consumer/src/qualification/dddStrict/integrity.bad.ts)
and [repairs](examples/effect3-consumer/src/qualification/dddStrict/integrity.good.ts).

#### Representable States

An approval requires a reviewer. Two independent booleans or a single
record with `approvedBy?: string` cannot express that constraint:

```ts
import { Match } from "effect";

type Review =
  | { readonly _tag: "Pending" }
  | { readonly _tag: "Approved"; readonly approvedBy: string }
  | { readonly _tag: "Rejected"; readonly reason: string };

export const label = (state: Review) => Match.value(state).pipe(
  Match.tag("Pending", () => "waiting"),
  Match.tag("Approved", review => review.approvedBy),
  Match.tag("Rejected", review => review.reason),
  Match.exhaustive,
);
```

The declaration checks inspect TypeScript type literals and interfaces and
inline Effect `Schema.Struct` and `TaggedStruct` fields. They skip spreads and
dynamic keys. They are design warnings, not proof of a business invariant.

- **Payloads:** `_tag`, `status`, `state` or `kind` must have at least two known
  string cases. The rule checks optional properties, `Schema.optional` and
  `optionalKey`. It recognizes variant prefixes such as `approvedBy` or
  `paid_at`, success data/value/result, failure/failed/error error or cause,
  rejection/cancellation reason and approval/payment receipt. A general
  optional `note` is fine.
- **Flags:** at least two boolean fields from one family trigger one report:
  pending/approved/rejected, active/inactive, enabled/disabled, open/closed,
  locked/unlocked, shipped/cancelled/canceled, loading/success/failure/error,
  or paid/unpaid. The `is` prefix is supported. Boolean literals and unrelated
  settings stay clean. This checks declarations, not the conditions or
  user-defined schema pairs checked by `no-implicit-state-machine-object`.
- **Matching:** `Match.type<T>()` or `Match.value(typedBinding)` must resolve
  to a closed string union or a union of tagged records, including local
  schema-derived types. Both `.pipe` and imported `pipe` support direct
  `Match.tag` or literal `Match.when` cases followed by `Match.orElse`.
  Open strings, unknown members, predicates and unrelated imports are skipped.
  TypeScript checks missing cases after you adopt `Match.exhaustive`.

See [Effect 4 failures](examples/effect4-consumer/src/qualification/dddStrict/states.bad.ts)
and [repairs](examples/effect4-consumer/src/qualification/dddStrict/states.good.ts),
or [Effect 3 failures](examples/effect3-consumer/src/qualification/dddStrict/states.bad.ts)
and [repairs](examples/effect3-consumer/src/qualification/dddStrict/states.good.ts).

#### Aggregate Integrity

Mark the **owner** of an invariant, not its editable draft or transport DTO.
Add a JSDoc `@aggregate` tag on a local class, interface or type alias.
The normal Effect import or `domainPaths` gate still applies.

```ts
import { Effect } from "effect";

/** @aggregate */
export class Order {
  private constructor(readonly revision: number) {}
  static open() { return new Order(0); }

  revise(expected: number) {
    return this.revision === expected
      ? Effect.succeed(new Order(expected + 1))
      : Effect.fail({ _tag: "RevisionConflict" } as const);
  }
}

const order: Order = Order.open();
// Avoid: const changed = { ...order, revision: 99 };
export const changed = order.revise(0);
```

The marker is local. For an imported type, specify its **local binding name**
in `aggregateTypes` on each desired rule. This also selects unmarked module-level
declarations. For example, inside an Oxlint override:

```ts
rules: {
  ...dddStrict.rules,
  "linteffect/no-direct-aggregate-mutation": ["error", { aggregateTypes: ["Order"] }],
  "linteffect/no-aggregate-state-overlay": ["error", { aggregateTypes: ["Order"] }],
  "linteffect/no-public-aggregate-setter": ["error", { aggregateTypes: ["Order"] }],
}
```

- Checks follow directly typed parameters and variables and direct `new Order()`
  initializers, not factory return types, references copied to aliases or data flow.
  Class-owned writes, reassignment of a local variable and `order.add()` are
  distinct from outside field writes, updates, deletes and collection mutators.
- A clone or a new display field stays clean. Static replacements require a
  visible field on a class, record or local Struct-derived type. Imported
  shapes are opaque: later patch spreads can still be flagged, but individual
  keys cannot be verified. A spread patch can be legitimate; review it.
- Only direct, single-assignment setters are checked. Private, protected,
  static, guarded and transformed writes are outside this check. A clean
  lint result does not prove the transition is valid.

See [Effect 4 failures](examples/effect4-consumer/src/qualification/dddStrict/aggregates.bad.ts)
and [repairs](examples/effect4-consumer/src/qualification/dddStrict/aggregates.good.ts),
or [Effect 3 failures](examples/effect3-consumer/src/qualification/dddStrict/aggregates.bad.ts)
and [repairs](examples/effect3-consumer/src/qualification/dddStrict/aggregates.good.ts).

#### Bounded Contexts

In `contexts/orders/domain/submit.ts`, import `../../billing/public` instead of
`../../billing/internal/rates`. Have the handler decode the wire ID and pass
the validated value and a storage operation to `submit`. Changing an import to
`import type` removes a runtime dependency but still couples the models.

By default these rules require an Effect ecosystem import and inspect relative
module paths. Boundary exclusions win. The context check compares names under
`contexts/<name>` and protects the other context's immediate `internal/` tree.
The two layer checks additionally require a `domain/` importer and flag paths
entering `infrastructure/` or `transport/`, including directory entry points.
Use the transport rule for folders dedicated to wire contracts: it checks all
dependencies on those modules, not whether a symbol happens to end in `DTO`.

For a different layout, configure the rules individually. Here
`modules/orders/model/` can use `@shop/billing`, but not
`@shop/billing/internal/rates`. This also checks models without Effect imports:

```ts
import { defineConfig } from "oxlint";
import { dddStrict } from "@opsydyn/oxlint-effect";

const domainPaths = ["modules/*/model/**"];
export default defineConfig({
  jsPlugins: [...dddStrict.jsPlugins],
  rules: {
    ...dddStrict.rules,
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
```

Each list replaces its default; `[]` selects nothing. `domainPaths` replaces the
importer gate, not the target restriction. `contextRoots` contains literal
directory or package-scope segments, not globs. The following segment names
the context. The two target path lists use the existing path glob syntax
against the normalized relative target joined to the importing directory,
or against the written package or alias specifier.

Checks cover static imports, re-exports, string-literal dynamic imports and
TypeScript `import("...")` types. They do not resolve tsconfig aliases, follow
barrels, inspect CommonJS calls or evaluate computed paths.

Compare the [Effect 4 failure](examples/effect4-consumer/src/qualification/dddStrict/contexts/orders/domain/submit.bad.ts),
[repair](examples/effect4-consumer/src/qualification/dddStrict/contexts/orders/domain/submit.good.ts)
and [handler](examples/effect4-consumer/src/qualification/dddStrict/contexts/orders/handler.ts)
with the [Effect 3 examples](examples/effect3-consumer/src/qualification/dddStrict/contexts).
See [ADR 0010](docs/adr/0010-bounded-contexts.md) for the import policy.

#### Pure Decisions

For example, replace `Date.now() < expires` with a comparison against a
supplied timestamp. A caller can then replay the decision at the exact expiry
instant. Return the description of the outcome instead of running it:

```ts
import { Effect } from "effect";

export const approve = (at: number, expires: number) =>
  at < expires ? Effect.succeed(at) : Effect.fail({ _tag: "Expired" } as const);
```

By default each rule requires both an Effect ecosystem import and a file
under `domain/`. For pure TypeScript or another layout, set `domainPaths`
on each rule, e.g. `["error", { domainPaths: ["src/decisions/**"] }]`.
This replaces both conditions. `boundaryPaths` exclusions still win.

- I/O covers direct `fetch`, `setTimeout`, `setInterval`, console log/info/debug/warn/error/trace,
  local/session storage getItem/setItem/removeItem/clear and `process.env`.
- Nondeterminism covers `Date()`, `Date.now()`, `performance.now()`, `Math.random()`,
  `crypto.randomUUID()` and `crypto.getRandomValues()`. The existing
  `no-new-date-in-domain-logic` handles constructors separately. Both global
  checks recognize `globalThis` and skip shadowed bindings.
- Runtime checks recognize imported Effect runners (runSync, runPromise,
  both Exit variants, runFork and runCallback), including import aliases,
  applied Effect 4 `run*With(context)(program)` and legacy
  `Runtime.run*(runtime)(program)`. Creating a runner is not execution.

These syntax checks also see direct calls inside callbacks. They do not
follow stored runners, arbitrary wrappers or data flow, or prove purity.
Compare [Effect 4 failures](examples/effect4-consumer/src/qualification/dddStrict/domain/approval.bad.ts)
and [repair](examples/effect4-consumer/src/qualification/dddStrict/domain/approval.good.ts)
with [Effect 3 failures](examples/effect3-consumer/src/qualification/dddStrict/domain/approval.bad.ts)
and [repair](examples/effect3-consumer/src/qualification/dddStrict/domain/approval.good.ts).

#### Error Contracts

The [Pure Decisions scope](#pure-decisions) applies. Under `domain/`, prefer
`read(key: string): Effect.Effect<string, Missing>` over an untyped failure
or `Missing | Error`. Return `Effect.fail(new Missing({ key }))` so callers
can recover by tag.

- The service rule checks direct Effect properties, methods and function fields
  in exported interfaces and object type aliases, plus inline or local shapes
  passed to `Context.Service` (4) or `Context.Tag` (3). Shared members report once.
  An omitted failure type or `never` is valid.
- The union rule checks the second argument of an imported Effect type,
  including a direct local union alias. It looks for global `Error`, `unknown`
  or `any`, not the success, requirements or a nested `cause: unknown`.
- The defect rule recognizes `Effect.die(new Missing(...))`,
  `Effect.orDie(Effect.fail(new Missing(...)))` and the corresponding
  `.pipe(Effect.orDie)` when the class directly extends Effect's
  `Data.TaggedError` locally. It does not infer intent from a class name
  or inspect opaque programs.

Compare [Effect 4 failures](examples/effect4-consumer/src/qualification/dddStrict/domain/lookup.bad.ts)
and [repair](examples/effect4-consumer/src/qualification/dddStrict/domain/lookup.good.ts)
with [Effect 3 failures](examples/effect3-consumer/src/qualification/dddStrict/domain/lookup.bad.ts)
and [repair](examples/effect3-consumer/src/qualification/dddStrict/domain/lookup.good.ts).
See [ADR 0011](docs/adr/0011-error-contracts.md) for limits.

#### Commands and Events

Use one JSDoc marker per declaration. The [Pure Decisions scope](#pure-decisions)
applies, including `domainPaths` for import-free files. Names such as
`OrderCommand`, `save` and `query` alone do not opt a declaration in.

```ts
import { Ref, Schema } from "effect";

/** @command */
export interface Submit {
  readonly mode: "Preview" | "Commit"; // instead of dryRun: boolean
  readonly verified: boolean;          // an independent fact
}

/** @domainEvent */
export const Submitted = Schema.TaggedStruct("Submitted", { order: Schema.String });

/** @command */
export const clear = (count: Ref.Ref<number>) => Ref.set(count, 0);

/** @query */
export const summary = (count: Ref.Ref<number>) => Ref.get(count);
```

- On interfaces, object type aliases and direct Schema records, the command
  rule checks boolean `dryRun`, `force`, `overwrite`, `skipValidation`,
  `validateOnly` and `previewOnly` fields. Check their meaning before changing a contract.
- Events need a required nonempty string literal `_tag`, `kind` or `type`.
  `Schema.Literal` and `Schema.TaggedStruct` are supported. Inherited,
  spread and opaque shapes are left for review.
- A marked query function or arrow must not call a local `@command` function
  or apply Effect Ref's `set`, `update`, `modify`, `getAndSet`, `getAndUpdate`
  or `updateAndGet`. This covers direct, curried and pipe forms and follows
  inline Effect gen, sync and suspend bodies. It checks construction, not
  execution. Unapplied setters, unrelated nested functions, imported commands
  and arbitrary database methods are not inferred.

See the [Effect 4 failures](examples/effect4-consumer/src/qualification/dddStrict/domain/messages.bad.ts)
and [repair](examples/effect4-consumer/src/qualification/dddStrict/domain/messages.good.ts)
or [Effect 3 failures](examples/effect3-consumer/src/qualification/dddStrict/domain/messages.bad.ts)
and [repair](examples/effect3-consumer/src/qualification/dddStrict/domain/messages.good.ts).

#### Boundary Validation

Decode once where data enters the model. An assertion changes the compiler's
view of a value, and a Schema import alone checks nothing. For Effect 4:

```ts
import { Schema } from "effect";

const Item = Schema.Struct({ label: Schema.String });
export const load = Schema.decodeUnknownEffect(Item);
export const parse = Schema.decodeUnknownEffect(Schema.fromJsonString(Item));
```

For legacy Effect 3 use `Schema.decodeUnknown(Item)` and
`Schema.decodeUnknown(Schema.parseJson(Item))`. Both versions keep malformed
JSON and wrong field types in the failure channel.

The [Pure Decisions scope](#pure-decisions) applies. To include adapters,
set `domainPaths` on each rule, for example `["src/domain/**", "src/http/**"]`.
Boundary exclusions still win; set `boundaryPaths: []` only if you intend
to inspect the excluded entry points too.

- The input check covers direct assertions from explicitly typed bindings
  to named types, object literals or type queries. Brand assertions have
  their own rule. This is not a proof of control-flow narrowing.
- The throwing check recognizes applied `decodeSync` and `decodeUnknownSync`,
  including local const decoders, in inline gen, fn, sync, suspend, promise,
  map, flatMap and tap callbacks. It also catches eager decoding inside
  `Effect.succeed` and decoders passed to map, flatMap or tap. Creating a
  decoder, catching a throw locally or using an explicit `Effect.try`
  boundary is distinct from letting a decoder throw in the callback.
- The JSON check complements `no-json-parse-without-schema`. With a Schema
  import it checks immediate returns, typed or exported declarations,
  assertions, property reads and `Effect.succeed`. Staging as `unknown` is
  allowed. It does not follow later uses or verify arbitrary helpers.

Compare [Effect 4 failures](examples/effect4-consumer/src/qualification/dddStrict/domain/validation.bad.ts)
and [repair](examples/effect4-consumer/src/qualification/dddStrict/domain/validation.good.ts)
with [Effect 3 failures](examples/effect3-consumer/src/qualification/dddStrict/domain/validation.bad.ts)
and [repair](examples/effect3-consumer/src/qualification/dddStrict/domain/validation.good.ts).
See [ADR 0012](docs/adr/0012-boundary-validation.md) for tradeoffs and the 38 kB budget.

### Error Modeling

**Since 2.3.0:** `no-error-cause-loss` is included in `errorModeling`,
`ddd` and `allRules` for both majors. It is **not** enabled by `recommended` or
`typeAware`. Version 2.2.0 does not export this rule. Users upgrading with an
explicit error/DDD group selection may see new diagnostics.

Enable it only where the owner requires retaining the original error when
wrapping it. It checks direct `new` constructor returns in synchronous inline
`mapError` handlers and `Effect.fail(new ...)` in broad recovery. Legacy recovery
is `catchAll`/`catchAllCause`; current is `catch`/`catchEager`/`catchCause`, with
`mapErrorEager` also supported. Direct/data-last calls, block and conditional
returns, value-import aliases and subpath imports are recognised by binding.

Passing the original as an argument, or inside a literal object/array, avoids a
warning without mandating a field name. Later keys win; a later opaque spread,
dynamic computed field, helper result, alias, destructured/reassigned parameter, async
handler or generator stays unknown, **not proven safe**. Named handlers, factory
`.make`, specialised recovery tables and cross-file constructor storage are not
inferred. A constructor can still ignore a passed input. Logging is not a bypass.

For a single manual Effect 4 rule, use
`"linteffect/no-error-cause-loss": ["error", { effectVersion: 4 }]`; use `3` for
legacy consumers. Register the plugin once using the existing configuration.
See the [cause guide](skills/oxlint-effect/references/cause-narrowing.md) and
[annotated app example](examples/backend/cause-narrowing-review.ts). There is no
automatic fix: intentional captured-and-erased public translations may be valid,
and internal causes must not be exposed in public payloads merely to clear lint.

Public Effect operations should expose one structured, recoverable error
channel. The `ddd` preset includes the complete Domain Modeling and Error
Modeling groups; DDD-only rules remain opt-in to keep `recommended` compatible
with existing projects.

| Rule | Catches | Why |
| --- | --- | --- |
| `linteffect/no-error-as-public-effect-error` | Exported functions returning `Effect.Effect<_, Error, _>`. | Generic `Error` hides recovery semantics and domain context. |
| `linteffect/no-unknown-public-error-channel` | Exported functions returning `Effect.Effect<_, unknown, _>`. | Callers cannot recover by tag or type from an `unknown` channel. |
| `linteffect/no-mixed-effect-error-shapes` | Public error unions mixing `Error`, `unknown`, string, number, or boolean shapes. | A single tagged error union keeps recovery and observability predictable. |
| `linteffect/no-effect-fail-error-message` | `Effect.fail(error.message)`, string concatenation, or templates that stringify an error. | Preserves the original error tag, cause, and context instead of collapsing it into a string. |
| `linteffect/no-catchall-generic-rethrow` | Plain `catch`/`catchEager` (v4) or `catchAll` (v3) handlers returning `Effect.fail(new Error(...))`. | Preserve the original error or explicitly map to a structured tagged error with its cause. |
| `linteffect/no-error-cause-loss` | Opt-in inline map/recovery constructors whose visible inputs omit or project away the original handler error. | Pass the original through an owned field or argument where retention is required. Uses lexical identity and effective object keys; opaque inputs stay unknown. Does not prove constructor storage, telemetry delivery or valid public disclosure. |
| `linteffect/no-log-only-error-handling` | V4 catch/eager/Cause/defect/filter/tag/reason handlers and maps that log without modelling or retaining failure. Legacy v3 also reports `tapError`. | Re-fail typed errors, retain causes with `failCause`, or retain defects with `die`. V4 observers (`tapError`, `tapCause`, `tapDefect`) stay clean because they preserve failure. |
| `linteffect/no-early-catchall-null` | Non-boundary `catch`/`catchEager` (v4) or `catchAll` (v3) recovery with `Effect.succeed(null)`, `undefined`, or an identifier containing fallback/default. | Propagate typed failures or recover at a configured boundary instead of leaking untyped absence. |
| `linteffect/no-expected-state-as-error` | `Effect.fail("NotFound")`, `"Missing"`, `"Empty"`, or `"None"`. | Models expected states as `Option`, `Result` (v4), `Either` (v3), or tagged data instead of overloading failure. |
| `linteffect/no-exception-domain-error` | `throw new *Error` inside Effect generators and supported combinator callbacks. | Uses `Effect.fail` with a payload-bearing `Data.TaggedError`. V4 covers catch/eager/Cause/defect/filter/tag/reason handlers and handler maps; unrelated nested functions stay clean. |
| `linteffect/no-empty-error-tag` | Strict: `_tag`-only error types and `Data.TaggedError` classes with empty payloads. | Requires enough structured context for recovery, diagnosis, and domain-level observability. |
