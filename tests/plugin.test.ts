import { describe, expect, it } from "bun:test";
import plugin, { dddRules } from "../src/index";
import { versionSensitiveRules } from "../src/effect-version";

type Report = { message: string; node: unknown };
type Visitor = Record<string, (node: any) => void>;
type RuleContextInput = {
  readonly filename?: string;
  readonly options?: readonly unknown[];
  readonly sourceCode?: { getDeclaredVariables(node: unknown): any[] };
};

function runRule(
  ruleName: string,
  visitorName: string,
  node: unknown,
  contextInput: RuleContextInput = {},
): Report[] {
  return runRuleSequence(ruleName, [{ visitorName, node }], contextInput);
}

function runRuleSequence(
  ruleName: string,
  visits: Array<{ visitorName: string; node: unknown }>,
  contextInput: RuleContextInput = {},
): Report[] {
  const reports: Report[] = [];
  const rule = plugin.rules[ruleName];

  if (!rule || !("create" in rule) || !rule.create) {
    throw new Error(`Rule ${ruleName} is not exported`);
  }

  // The synthetic Effect fixtures model a named import. Real scope and alias
  // resolution are covered through the CLI, including declarations before imports.
  const body = visits.map(visit => visit.node);
  const effectImport = body.find(node => (node as any)?.type === "ImportDeclaration" &&
    (node as any).source.value === "effect");
  const effectScope = {
    ast: { body },
    getScope: () => ({
      set: new Map(effectImport ? [["Effect", { defs: [{
        type: "ImportBinding", node: { type: "ImportSpecifier", imported: identifier("Effect") }, parent: effectImport,
      }] }]] : []),
    }),
  };
  const visitor = rule.create({
    sourceCode: contextInput.sourceCode ?? (`linteffect/${ruleName}` in dddRules ||
      ruleName === "no-public-generic-effect-error" ? effectScope : undefined),
    filename: contextInput.filename ?? "/repo/src/domain/order.ts",
    options: (versionSensitiveRules as readonly string[]).includes(ruleName)
      ? [{ effectVersion: 3, ...(contextInput.options?.[0] as object ?? {}) }]
      : contextInput.options ?? [],
    report(report: Report) {
      reports.push(report);
    },
  } as any) as Visitor;

  for (const visit of visits) {
    visitor[visit.visitorName]?.(visit.node);
  }

  return reports;
}

const identifier = (name: string) => ({ type: "Identifier", name });

describe("versioned runners", () => {
  it("checks unsafe bodies of supported Effect.fn generators without banning the function form", () => {
    for (const major of [3, 4]) {
      for (const [rule, statement] of [
        ["no-throw-in-effect-logic", { type: "ThrowStatement", argument: identifier("error") }],
        ["no-try-catch-in-effect-logic", { type: "TryStatement", block: blockStatement(), handler: { type: "CatchClause", body: blockStatement() } }],
        ["no-promise-api-in-effect-logic", expressionStatement(callExpression(memberExpression("Promise", "resolve"), numericLiteral(42)))],
      ] as const) {
        const body = generatorCallback(blockStatement(statement));
        for (const node of [effectCall("fn", body), callExpression(effectCall("fn", stringLiteral("operation")), body)]) {
          const reports = runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: major }] });
          expect(reports).toHaveLength(1);
        }
        const nested = effectCall("fn", generatorCallback(blockStatement(expressionStatement(arrowCallback(blockStatement(statement))))));
        expect(runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: nested }], { options: [{ effectVersion: major }] })).toHaveLength(0);
      }
    }
  });
  it("distinguishes explicit unbounded scheduling from the sequential default", () => {
    const mapped = callExpression(memberExpression("items", "map"), identifier("work"));
    for (const major of [3, 4]) {
      const inspect = (node: unknown) => runRuleSequence("no-unbounded-effect-all", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node },
      ], { options: [{ effectVersion: major }] });
      expect(inspect(effectCall("all", mapped))).toHaveLength(0);
      for (const value of [stringLiteral("unbounded"), identifier("Infinity"), numericLiteral(Infinity)]) {
        const call = effectCall("all", mapped, objectLiteral(property("concurrency", value)));
        expect(inspect(call)[0]?.node).toBe(call);
      }
      for (const value of [numericLiteral(1), numericLiteral(4), identifier("budget")]) {
        expect(inspect(effectCall("all", mapped, objectLiteral(property("concurrency", value))))).toHaveLength(0);
      }
      expect(inspect(effectCall("all", mapped, identifier("options")))).toHaveLength(0);
      expect(inspect(effectCall("all", mapped, objectLiteral(property("concurrency", stringLiteral("unbounded")), { type: "Property", computed: true, key: { type: "BinaryExpression" }, value: numericLiteral(2) })))).toHaveLength(0);
      expect(inspect(effectCall("all", mapped, objectLiteral(property("concurrency", stringLiteral("unbounded")), { type: "SpreadElement", argument: identifier("overrides") })))).toHaveLength(0);
      expect(inspect(effectCall("all", mapped, objectLiteral(property("concurrency", stringLiteral("unbounded")), property("concurrency", numericLiteral(2)))))).toHaveLength(0);
      const last = effectCall("all", mapped, objectLiteral({ type: "SpreadElement", argument: identifier("defaults") }, property("concurrency", stringLiteral("unbounded"))));
      expect(inspect(last)[0]?.node).toBe(last);
    }
  });
  it("only flags retry amplification with a visibly unbounded collection budget", () => {
    const work = arrowCallback(effectCall("retry", identifier("task")));
    for (const rule of ["all", "forEach"]) {
      const args = rule === "all" ? [callExpression(memberExpression("items", "map"), work)] : [identifier("items"), work];
      const inspect = (options?: unknown) => runRuleSequence("no-unbounded-concurrent-retry", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: effectCall(rule, ...args, ...(options ? [options] : [])) },
      ]);
      expect(inspect()).toHaveLength(0);
      expect(inspect(objectLiteral(property("concurrency", numericLiteral(2))))).toHaveLength(0);
      expect(inspect(objectLiteral(property("concurrency", stringLiteral("unbounded"))))).toHaveLength(1);
    }
  });
  it("closure review counts eager workflow operators only under current policy", () => {
    for (const [name, expected] of [["flatMapEager", [0, 1]], ["zipRight", [1, 0]]] as const) {
      for (const [index, version] of [3, 4].entries()) {
        const reports = runRuleSequence("no-workflow-in-behavior-pipe", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node: pipeCall(identifier("program"), effectCall(name, identifier("step")), effectCall(name, identifier("next")), effectCall("withSpan", stringLiteral("workflow"))) },
        ], { options: [{ effectVersion: version }] });
        expect(reports).toHaveLength(expected[index]!);
      }
    }
  });
  it("closure review checks both current eager callback operators without changing legacy policy", () => {
    for (const name of ["mapEager", "flatMapEager"]) {
      for (const [rule, statement, async] of [
        ["no-throw-in-effect-logic", { type: "ThrowStatement", argument: identifier("error") }, false],
        ["no-try-catch-in-effect-logic", { type: "TryStatement", block: { type: "BlockStatement", body: [] } }, false],
        ["no-promise-api-in-effect-logic", { type: "ExpressionStatement", expression: callExpression(memberExpression("Promise", "resolve")) }, false],
        ["no-async-effect-combinator-callback", { type: "ReturnStatement", argument: identifier("value") }, true],
      ] as const) {
        const callback = { type: "ArrowFunctionExpression", async, params: [], body: { type: "BlockStatement", body: [statement] } };
        for (const version of [3, 4]) {
          expect(runRuleSequence(rule, [
            { visitorName: "ImportDeclaration", node: importFrom("effect") },
            { visitorName: "CallExpression", node: effectCall(name, identifier("pending"), callback) },
          ], { options: [{ effectVersion: version }] })).toHaveLength(version === 4 ? 1 : 0);
        }
      }
    }
  });
  it("closure review gives delegating rather than nested-Effect throw repair advice", () => {
    for (const version of [3, 4]) {
      const callback = { type: "ArrowFunctionExpression", params: [], body: { type: "BlockStatement", body: [{ type: "ThrowStatement", argument: identifier("error") }] } };
      const reports = runRuleSequence("no-throw-in-effect-logic", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: effectCall("map", identifier("source"), callback) },
      ], { options: [{ effectVersion: version }] });
      expect(reports[0]!.message).toContain("yield* Effect.fail");
      expect(reports[0]!.message).toContain("keep map pure");
    }
  });
  it("Effect qualification Q52 supplies packed state and envelope evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-naked-object-state-update", "no-wrapgraphql-catchall"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q52 selects current broad envelope recovery and eager response mapping", () => {
    const inspect = (name: string, version: 3 | 4, response = false) => runRuleSequence("no-wrapgraphql-catchall", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "CallExpression", node: pipeCall(identifier("task"), response ? effectCall("flatMapEager", identifier("applyResponse")) : callExpression(identifier("wrapGraphqlCall")), effectCall(name, identifier("recover"))) },
    ], { options: [{ effectVersion: version }] });
    expect(inspect("catch", 4)).toHaveLength(1);
    expect(inspect("catchEager", 4, true)).toHaveLength(1);
    expect(inspect("catchAll", 4)).toHaveLength(0);
    expect(inspect("catchAll", 3)).toHaveLength(1);
    expect(inspect("catch", 3)).toHaveLength(0);
  });
  it("Effect qualification Q52 distinguishes data constructors from current Schema.make AST construction", () => {
    const inspect = (version: 3 | 4) => runRule("no-naked-object-state-update", "CallExpression", memberCall("JSON", "parse"), { options: [{ effectVersion: version }] })[0].message;
    expect(inspect(4)).toContain("schema .make");
    expect(inspect(4)).not.toContain("Schema.make");
    expect(inspect(3)).toContain("Schema.make");
  });
  it("Effect qualification Q51 supplies packed atom and logging evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-effect-sync-console", "no-atom-registry-effect-sync", "no-family-collection-read"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q50 supplies packed loading/render/provision evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["prevent-dynamic-imports", "no-render-side-effects", "no-inline-runtime-provide"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q50 gives current service provision advice", () => {
    const inspect = (version: 3 | 4) => runRuleSequence("no-inline-runtime-provide", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: pipeCall(identifier("task"), effectCall("provide", identifier("live"))) }], { options: [{ effectVersion: version }] })[0].message;
    expect(inspect(4)).toContain("Context.Service");
    expect(inspect(3)).toContain("Effect.Service");
  });
  it("Effect qualification Q49 avoids prescribing a legacy-only React adapter to current users", () => {
    const inspect = (version: 3 | 4) => runRule("no-react-state", "CallExpression", callExpression(identifier("useState")), { options: [{ effectVersion: version }] })[0].message;
    expect(inspect(4)).toContain("compatible reactive adapter");
    expect(inspect(3)).toContain("@effect-atom/atom-react");
  });
  it("Effect qualification Q49 supplies packed React/runtime evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-react-state", "no-or-die-outside-boundary", ...(major === 3 ? ["no-runtime-runfork"] : [])]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q49 skips removed Runtime execution under current policy", () => {
    const inspect = (version: 3 | 4) => runRule("no-runtime-runfork", "CallExpression", memberCall("Runtime", "runFork"), { options: [{ effectVersion: version }] });
    expect(inspect(3)).toHaveLength(1);
    expect(inspect(4)).toHaveLength(0);
  });
  it("Effect qualification Q49 skips removed orDieWith under current policy", () => {
    const inspect = (version: 3 | 4) => runRuleSequence("no-or-die-outside-boundary", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: effectCall("orDieWith", identifier("task"), identifier("convert")) }], { options: [{ effectVersion: version }] });
    expect(inspect(3)).toHaveLength(1);
    expect(inspect(4)).toHaveLength(0);
  });
  it("Effect qualification Q48 supplies packed object decision evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      expect(cases.some((entry: { rule: string }) => entry.rule === "no-branch-in-object")).toBe(true);
    }
  });
  it("Effect qualification Q48 selects current Result decisions", () => {
    const inspect = (name: string, version: 3 | 4) => runRule("no-branch-in-object", "ObjectExpression", objectExpression(memberCall(name, "match")), { options: [{ effectVersion: version }] });
    expect(inspect("Result", 4)).toHaveLength(1);
    expect(inspect("Either", 4)).toHaveLength(0);
    expect(inspect("Either", 3)).toHaveLength(1);
    expect(inspect("Result", 3)).toHaveLength(0);
  });
  it("Effect qualification Q47 supplies packed callback and absence evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-return-in-arrow", "no-return-in-callback", "no-return-null"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q47 selects current schema filter exemptions", () => {
    const inspect = (name: string, version: 3 | 4) => runRule("no-return-in-arrow", "CallExpression", callExpression(memberExpression("Schema", name), arrowCallback(blockStatement(returnStatement(identifier("valid"))))), { options: [{ effectVersion: version }] });
    expect(inspect("makeFilter", 4)).toHaveLength(0);
    expect(inspect("filter", 4)).toHaveLength(1);
    expect(inspect("filter", 3)).toHaveLength(0);
    expect(inspect("makeFilter", 3)).toHaveLength(1);
  });
  it("Effect qualification Q46 supplies packed exceptions and IIFE evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-try-catch", "no-arrow-ladder", "no-iife-wrapper"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q45 supplies packed branching evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-if-statement", "no-switch-statement", "no-ternary"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q45 gives current result branching advice", () => {
    const inspect = (version: 3 | 4) => runRuleSequence("no-ternary", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "ConditionalExpression", node: { type: "ConditionalExpression" } }], { options: [{ effectVersion: version }] })[0].message;
    expect(inspect(4)).toContain("Result.match");
    expect(inspect(3)).toContain("Either.match");
  });
  it("Effect qualification Q44 supplies packed collection and value evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-effect-all-step-sequencing", "no-effect-succeed-variable"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q43 supplies packed wrapper evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-effect-wrapper-alias", "warn-effect-sync-wrapper", "no-effect-side-effect-wrapper"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q43 selects current side-effect sequencing wrappers", () => {
    const inspect = (operator: string, version: 3 | 4) => runRule("no-effect-side-effect-wrapper", "CallExpression", effectCall(operator, effectCall("logInfo", stringLiteral("event")), identifier("next")), { options: [{ effectVersion: version }] });
    expect(inspect("andThen", 4)).toHaveLength(1);
    expect(inspect("zipRight", 4)).toHaveLength(0);
    expect(inspect("andThen", 3)).toHaveLength(0);
    expect(inspect("zipRight", 3)).toHaveLength(1);
  });
  it("Effect qualification Q42 disables removed orElse policy in current manual config", () => {
    const node = effectCall("orElse", effectCall("flatMap", identifier("task"), identifier("step")), identifier("fallback"));
    expect(runRule("no-effect-orElse-ladder", "CallExpression", node, { options: [{ effectVersion: 3 }] })).toHaveLength(1);
    expect(runRule("no-effect-orElse-ladder", "CallExpression", node, { options: [{ effectVersion: 4 }] })).toHaveLength(0);
  });
  it("Effect qualification Q42 supplies packed pipe/tower and legacy recovery evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-pipe-ladder", "no-call-tower", ...(major === 3 ? ["no-effect-orElse-ladder"] : [])]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q41 supplies packed ladder evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-nested-effect-call", "no-effect-ladder", "no-flatmap-ladder"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q41 selects current eager flatMap ladders", () => {
    for (const [outer, inner] of [["flatMapEager", "flatMapEager"], ["flatMap", "flatMapEager"], ["flatMapEager", "flatMap"]]) {
      const node = variableDeclarationWithInit(effectCall(outer, effectCall(inner, effectCall("succeed", identifier("value")), identifier("first")), identifier("second")));
      expect(runRule("no-flatmap-ladder", "VariableDeclaration", node, { options: [{ effectVersion: 4 }] })).toHaveLength(1);
      expect(runRule("no-flatmap-ladder", "VariableDeclaration", node, { options: [{ effectVersion: 3 }] })).toHaveLength(0);
    }
  });
  it("Effect qualification Q40 supplies packed pure call-tower evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      expect(cases.some((entry: { rule: string }) => entry.rule === "prefer-flow-for-pure-pipeline")).toBe(true);
    }
  });
  it("Effect qualification Q39 supplies packed pure flow evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-large-anonymous-flow", "no-effect-in-flow", "prefer-named-flow"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q38 recognises current eager workflow callbacks", () => {
    const callback = arrowCallback(blockStatement({ type: "IfStatement", test: identifier("enabled"), consequent: blockStatement(), alternate: null }));
    const node = pipeCall(effectCall("succeed", identifier("input")), effectCall("flatMapEager", callback));
    const inspect = (version: 3 | 4) => runRuleSequence("no-business-logic-in-pipe", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: version }] });
    expect(inspect(4)).toHaveLength(1);
    expect(inspect(3)).toHaveLength(0);
  });
  it("Effect qualification Q38 supplies packed business workflow evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      expect(cases.some((entry: { rule: string }) => entry.rule === "no-business-logic-in-pipe")).toBe(true);
    }
  });
  it("Effect qualification Q37 selects current workflow operators", () => {
    const inspect = (operator: string, version: 3 | 4) => runRuleSequence("prefer-gen-for-workflow", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: pipeCall(effectCall("succeed", identifier("value")), effectCall(operator, identifier("step")), effectCall(operator, identifier("step")), effectCall(operator, identifier("step"))) }], { options: [{ effectVersion: version }] });
    expect(inspect("flatMapEager", 4)).toHaveLength(1);
    expect(inspect("zipRight", 4)).toHaveLength(0);
    expect(inspect("flatMapEager", 3)).toHaveLength(0);
    expect(inspect("zipRight", 3)).toHaveLength(1);
  });
  it("Effect qualification Q37 supplies packed workflow evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-piped-yield-in-gen", "no-gen-for-mapping", "prefer-gen-for-workflow"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q36 supplies packed boolean and result evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-option-boolean-normalization", "no-string-sentinel-return", "no-string-sentinel-const"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q36 gives own-major result advice", () => {
    for (const rule of ["no-string-sentinel-return", "no-string-sentinel-const"]) {
      const visit = rule === "no-string-sentinel-return" ? { visitorName: "CallExpression", node: effectCall("succeed", stringLiteral("ready")) } : { visitorName: "VariableDeclaration", node: variableDeclarationWithInit(stringLiteral("ready")) };
      expect(runRuleSequence(rule, [visit], { options: [{ effectVersion: 4 }] })[0].message).toContain("Result");
      expect(runRuleSequence(rule, [visit], { options: [{ effectVersion: 3 }] })[0].message).toContain("Either");
    }
  });
  it("Effect qualification Q35 exempts parsed current const assertions", () => {
    const node = { type: "VariableDeclaration", declarations: [{ type: "VariableDeclarator", id: identifier("value"), init: { type: "TSAsExpression", expression: identifier("input"), typeAnnotation: tsTypeReference("const") } }] };
    const inspect = (version: 3 | 4) => runRuleSequence("no-model-overlay-cast", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "VariableDeclaration", node }], { options: [{ effectVersion: version }] });
    expect(inspect(4)).toHaveLength(0);
    expect(inspect(3)).toHaveLength(1);
  });
  it("Effect qualification Q35 selects the own-major nullish constructor", () => {
    const inspect = (name: string, version: 3 | 4) => runRuleSequence("no-fromnullable-nullish-coalesce", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: callExpression(memberExpression("Option", name), logicalExpression(identifier("value"), "??", nullLiteral())) }], { options: [{ effectVersion: version }] });
    expect(inspect("fromNullishOr", 4)).toHaveLength(1);
    expect(inspect("fromNullable", 4)).toHaveLength(0);
    expect(inspect("fromNullishOr", 3)).toHaveLength(0);
    expect(inspect("fromNullable", 3)).toHaveLength(1);
    expect(inspect("fromNullishOr", 4)[0].message).toContain("Option.fromNullishOr");
  });
  it("Effect qualification Q35 supplies packed decoded-model evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-model-overlay-cast", "no-unknown-boolean-coercion-helper", "no-fromnullable-nullish-coalesce"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q34 supplies packed Option and Match evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-option-as", "no-match-void-branch", "no-match-effect-branch"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q33 supplies packed context and clock evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-domain-meaning-by-folder-only", "no-new-date-in-domain-logic"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q32 supplies packed lifecycle and error evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-domain-logic-in-conditional", "no-implicit-state-machine-object", "no-adhoc-domain-error"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q31 supplies packed command and time evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-raw-domain-primitive-params", "no-raw-time-domain-field", "no-overloaded-options-object"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q30 supplies packed domain vocabulary evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-raw-domain-id-alias", "no-boolean-domain-flag", "no-magic-domain-string"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q29 recognises current contextual test execution", () => {
    const execution = callExpression(effectCall("runPromiseWith", identifier("context")), identifier("program"));
    const test = testCall("it", arrowCallback(blockStatement(expressionStatement(execution))));
    const inspect = (rule: string, node: unknown, version: 3 | 4) => runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }, { visitorName: "Program:exit", node: {} }], { filename: "/repo/src/operation.test.ts", options: [{ effectVersion: version }] });
    expect(inspect("no-runpromise-in-non-async-test-body", test, 4)).toHaveLength(1);
    expect(inspect("no-runpromise-in-non-async-test-body", test, 3)).toHaveLength(0);
    const rejects = { type: "MemberExpression", object: namedCall("expect", execution), property: identifier("rejects"), computed: false };
    expect(inspect("require-effect-flip-for-error-test", testCall("it", arrowCallback(blockStatement(expressionStatement(rejects)))), 4)).toHaveLength(1);
  });
  it("Effect qualification Q29 supplies packed test ownership evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-runpromise-in-non-async-test-body", "require-effect-flip-for-error-test", "no-test-mock-layer-when-default-available"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q28 sees current service implementations and recovery", () => {
    const implementation = effectCall("succeed", objectLiteral(property("load", arrowCallback(effectCall("sync", arrowCallback(memberCall("console", "warn")))))));
    const options = objectLiteral(property("make", implementation));
    const service = callExpression(callExpression(memberExpression("Context", "Service")), stringLiteral("Q28"), options);
    const inspect = (rule: string, node: unknown, version: 3 | 4) => runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }, { visitorName: "Program:exit", node: {} }], { options: [{ effectVersion: version }] });
    expect(inspect("no-console-in-effect-flow", service, 4)).toHaveLength(1);
    expect(inspect("require-span-on-public-service-method", service, 4)).toHaveLength(1);
    expect(inspect("require-span-on-public-service-method", service, 3)).toHaveLength(0);
    const recover = effectCall("catch", identifier("program"), arrowCallback(effectCall("logError", stringLiteral("lost"))));
    expect(inspect("no-effect-log-without-structured-context", recover, 4)).toHaveLength(1);
    expect(inspect("no-effect-log-without-structured-context", recover, 3)).toHaveLength(0);
    expect(inspect("no-effect-log-without-structured-context", effectCall("catchAll", identifier("program"), arrowCallback(effectCall("logError", stringLiteral("lost")))), 4)).toHaveLength(0);
  });
  it("Effect qualification Q28 supplies packed log and span evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-console-in-effect-flow", "no-effect-log-without-structured-context", "require-span-on-public-service-method"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q28 retains current error observers as log owners", () => {
    const node = effectCall("tapError", identifier("program"), arrowCallback(effectCall("logWarning", stringLiteral("lost"))));
    const reports = runRuleSequence("no-effect-log-without-structured-context", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }, { visitorName: "Program:exit", node: {} }], { options: [{ effectVersion: 4 }] });
    expect(reports).toHaveLength(1);
  });
  it("Effect qualification Q27 supplies packed environment/config evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      expect(cases.some((entry: { rule: string }) => entry.rule === "no-process-env-direct-read")).toBe(true);
    }
  });
  it("Effect qualification Q26 recognises current untraced function clock reads", () => {
    const node = effectCall("fnUntraced", generatorCallback(blockStatement(returnStatement(dateNowCall()))));
    const inspect = (version: 3 | 4) => runRuleSequence("no-date-now-in-effect", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }, { visitorName: "Program:exit", node: {} }], { options: [{ effectVersion: version }] });
    expect(inspect(4)).toHaveLength(1);
    expect(inspect(3)).toHaveLength(0);
    const reports = runRuleSequence("no-json-parse-without-schema", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: memberCall("JSON", "parse") }, { visitorName: "Program:exit", node: {} }], { options: [{ effectVersion: 4 }] });
    expect(reports[0]?.message).toContain("Schema.decodeUnknownEffect");
  });
  it("Effect qualification Q26 supplies packed decoding, clock and portability evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-json-parse-without-schema", "no-date-now-in-effect", "no-node-platform-in-shared-code"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q25 selects current boundary recovery and repair advice", () => {
    const inspect = (method: string, version: 3 | 4) => runRule("no-boundary-try-catch-without-effect-map", "TryStatement", tryStatement(expressionStatement(effectCall(method, identifier("program"), identifier("recover")))), { filename: "/repo/server/entry.ts", options: [{ effectVersion: version }] });
    for (const method of ["catch", "catchEager", "catchCause", "catchDefect", "catchIf", "catchFilter", "catchCauseIf", "catchCauseFilter", "catchReason", "catchReasons", "catchNoSuchElement"]) expect(inspect(method, 4)).toHaveLength(0);
    expect(inspect("catchAll", 4)).toHaveLength(1);
    expect(inspect("catch", 3)).toHaveLength(1);
    expect(inspect("catchAll", 3)).toHaveLength(0);
    expect(inspect("ordinary", 4)[0]?.message).toContain("Effect.catch");
    expect(inspect("ordinary", 3)[0]?.message).toContain("catchAll");
  });
  it("Effect qualification Q25 supplies packed boundary and filesystem evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-hidden-effect-execution", "no-boundary-try-catch-without-effect-map", "no-node-fs-in-effect-code"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q24 counts only applicable acquisition APIs", () => {
    const node = effectCall("acquireReleaseInterruptible", effectCall("acquireReleaseInterruptible", effectCall("acquireReleaseInterruptible", effectCall("succeed", numericLiteral(42)), arrowCallback(effectCall("void"))), arrowCallback(effectCall("void"))), arrowCallback(effectCall("void")));
    const inspect = (version: 3 | 4) => runRuleSequence("no-nested-acquire-release", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: version }] });
    expect(inspect(4)).toHaveLength(0);
    expect(inspect(3)).toHaveLength(1);
  });
  it("Effect qualification Q24 rejects blanket contextual provision and skips unused workflows", () => {
    const workflow = effectCall("gen", generatorCallback(blockStatement(yieldExpression(identifier("PoolService"), true))));
    const factory = effectCall("runPromiseWith", identifier("context"));
    const inspect = (node: unknown) => runRuleSequence("no-missing-layer-provision-at-run", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: 4 }] });
    expect(inspect(callExpression(factory, workflow))).toHaveLength(1);
    expect(inspect(factory)).toHaveLength(0);
    const unused = effectCall("runPromise", effectCall("gen", generatorCallback(blockStatement(expressionStatement(arrowCallback(workflow)), returnStatement(numericLiteral(42))))));
    linkParents(unused);
    expect(inspect(unused)).toHaveLength(0);
  });
  it("Effect qualification Q24 resolves named runner programs by native binding identity", () => {
    const reference = identifier("program");
    const first = variableDeclaratorWithInit("program", effectCall("provide", effectCall("gen", generatorCallback(blockStatement(yieldExpression(identifier("PoolService"), true)))), identifier("live")));
    const second = variableDeclaratorWithInit("program", effectCall("gen", generatorCallback(blockStatement(yieldExpression(identifier("LocalService"), true)))));
    const execution = effectCall("runPromise", reference);
    const owner = { type: "FunctionDeclaration", id: identifier("run"), body: blockStatement({ type: "VariableDeclaration", kind: "const", declarations: [first] }, blockStatement({ type: "VariableDeclaration", kind: "const", declarations: [second] }, returnStatement(execution))) };
    linkParents({ type: "Program", body: [owner] });
    const inspect = (version: 3 | 4) => runRuleSequence("no-missing-layer-provision-at-run", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: execution }], { options: [{ effectVersion: version }], sourceCode: { getDeclaredVariables: node => node === second ? [{ references: [{ identifier: reference }] }] : [] } });
    expect(inspect(4)).toHaveLength(1);
    expect(inspect(3)).toHaveLength(0);
  });
  it("Effect qualification Q24 supplies packed nesting, provision and open-resource evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-nested-acquire-release", "no-missing-layer-provision-at-run", "no-run-with-open-resource"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q23 separates current acquisition owners from legacy markers", () => {
    const inspect = (version: 3 | 4, method: string, namespace = "Effect") => {
      const acquisition = namedCall("openConnection");
      linkParents(objectMethodCall(identifier(namespace), method, acquisition, arrowCallback(effectCall("void"))));
      return runRuleSequence("no-resource-without-acquire-release", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: acquisition }], { options: [{ effectVersion: version }] });
    };
    expect(inspect(4, "acquireReleaseInterruptible")).toHaveLength(1);
    expect(inspect(4, "scoped", "Layer")).toHaveLength(1);
    expect(inspect(3, "acquireReleaseInterruptible")).toHaveLength(0);
    expect(inspect(3, "scoped", "Layer")).toHaveLength(0);
    expect(inspect(4, "acquireRelease")).toHaveLength(0);
  });
  it("Effect qualification Q23 follows current handler workflows but not unused functions", () => {
    const acquisition = namedCall("openConnection");
    const workflow = effectCall("gen", generatorCallback(blockStatement(expressionStatement(effectCall("sync", arrowCallback(acquisition))))));
    const handler = { type: "FunctionDeclaration", id: identifier("requestHandler"), body: blockStatement(returnStatement(workflow)) };
    linkParents(handler);
    const inspect = (version: 3 | 4) => runRuleSequence("no-request-scoped-long-lived-resource", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "FunctionDeclaration", node: handler }, { visitorName: "FunctionExpression", node: handler }], { options: [{ effectVersion: version }] });
    expect(inspect(4)[0]?.node).toBe(acquisition);
    expect(inspect(4)).toHaveLength(1);
    expect(inspect(3)).toHaveLength(0);
    const unused = { type: "FunctionDeclaration", id: identifier("routeHandler"), body: blockStatement(expressionStatement(arrowCallback(namedCall("openConnection")))) };
    linkParents(unused);
    expect(runRuleSequence("no-request-scoped-long-lived-resource", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "FunctionDeclaration", node: unused }], { options: [{ effectVersion: 4 }] })).toHaveLength(0);
  });
  it("Effect qualification Q23 gives current singleton repair advice", () => {
    const node = { type: "NewExpression", callee: identifier("DatabasePool"), arguments: [] };
    const reports = runRuleSequence("no-global-resource-singleton", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "NewExpression", node }], { options: [{ effectVersion: 4 }] });
    expect(reports[0]?.message).toContain("Context.Service");
    expect(reports[0]?.message).not.toContain("Effect.Service");
  });
  it("Effect qualification Q23 supplies packed acquisition, request and singleton evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-resource-without-acquire-release", "no-request-scoped-long-lived-resource", "no-global-resource-singleton"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q22 recognises current effect-valued finalizers only", () => {
    const cleanup = objectMethodCall(identifier("client"), "close");
    const owner = objectMethodCall(identifier("Scope"), "addFinalizer", identifier("scope"), effectCall("sync", arrowCallback(cleanup)));
    linkParents(owner);
    const inspect = (version: 3 | 4, filename?: string, boundaryPaths?: string[]) => runRuleSequence("no-manual-resource-close", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: cleanup }], { filename, options: [{ effectVersion: version, ...(boundaryPaths ? { boundaryPaths } : {}) }] });
    expect(inspect(4)).toHaveLength(0);
    expect(inspect(3)).toHaveLength(1);
    expect(inspect(3, "/repo/custom/entry.ts", ["**/custom/**"])).toHaveLength(0);
  });
  it("Effect qualification Q22 does not mistake current scope markers for manual scope ownership", () => {
    const inspect = (version: 3 | 4, method: string, namespace = "Effect") => {
      const make = objectMethodCall(identifier("Scope"), "make");
      linkParents(objectMethodCall(identifier(namespace), method, make));
      return runRuleSequence("no-unbound-scope", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: make }], { options: [{ effectVersion: version }] });
    };
    expect(inspect(4, "scoped")).toHaveLength(1);
    expect(inspect(4, "scoped", "Layer")).toHaveLength(1);
    expect(inspect(3, "scoped")).toHaveLength(0);
    expect(inspect(3, "scoped", "Layer")).toHaveLength(0);
  });
  it("Effect qualification Q22 supplies packed cleanup, scope and escape evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-manual-resource-close", "no-unbound-scope", "no-resource-succeed-escape"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q21 recognises current held-ref pipes and owned callbacks", () => {
    const callback = arrowCallback(effectCall("gen", generatorCallback(blockStatement(expressionStatement(effectCall("forkChild", identifier("task")))))));
    const inspect = (node: unknown) => runRuleSequence("no-yield-with-held-mutable-ref", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: 4 }] });
    expect(inspect(methodPipeCall(identifier("ref"), objectMethodCall(identifier("SynchronizedRef"), "updateEffect", callback)))).toHaveLength(1);
    const traced = callExpression(effectCall("fn", stringLiteral("locked")), generatorCallback(blockStatement(expressionStatement(effectCall("sleep", numericLiteral(1))))));
    expect(inspect(objectMethodCall(identifier("SynchronizedRef"), "updateEffect", identifier("ref"), traced))).toHaveLength(1);
    expect(inspect(objectMethodCall(identifier("SynchronizedRef"), "updateEffect", callback))).toHaveLength(0);
    const unused = arrowCallback(effectCall("gen", generatorCallback(blockStatement(expressionStatement(arrowCallback(effectCall("sleep", numericLiteral(1))))))));
    expect(inspect(objectMethodCall(identifier("SynchronizedRef"), "updateEffect", identifier("ref"), unused))).toHaveLength(0);
  });
  it("Effect qualification Q21 distinguishes detach startup from option factories", () => {
    const inspect = (node: unknown, version: 3 | 4 = 4) => runRuleSequence("no-unscoped-background-fiber", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: version }] });
    expect(inspect(effectCall("forkDetach", identifier("task")))).toHaveLength(1);
    expect(inspect(methodPipeCall(identifier("task"), memberAccess(identifier("Effect"), "forkDetach")))).toHaveLength(1);
    expect(inspect(callExpression(effectCall("forkDetach", objectLiteral()), identifier("task")))).toHaveLength(1);
    expect(inspect(effectCall("forkDetach", objectLiteral()))).toHaveLength(0);
    expect(inspect(effectCall("forkDetach", identifier("undefined")))).toHaveLength(0);
    expect(inspect(effectCall("forkDaemon", identifier("task")))).toHaveLength(0);
    expect(inspect(effectCall("forkDetach", identifier("task")), 3)).toHaveLength(0);
  });
  it("Effect qualification Q21 finds current inline acquisition and skips unused helpers", () => {
    const acquisition = namedCall("openConnection");
    const inspect = (node: unknown) => runRuleSequence("no-acquire-without-scoped-release", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: 4 }] });
    const callback = arrowCallback(acquisition);
    const sync = effectCall("sync", callback);
    Object.assign(callback, { parent: sync });
    expect(inspect(effectCall("forkChild", sync))[0]?.node).toBe(acquisition);
    const unused = effectCall("gen", generatorCallback(blockStatement(expressionStatement(arrowCallback(namedCall("openConnection"))))));
    expect(inspect(effectCall("forkChild", unused))).toHaveLength(0);
  });
  it("Effect qualification Q21 supplies packed ref, lifetime and acquisition evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-yield-with-held-mutable-ref", "no-unscoped-background-fiber", "no-acquire-without-scoped-release"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q20 protects the current Deferred timeout fallback form", () => {
    const binding = variableDeclaratorWithInit("ready", objectMethodCall(identifier("Deferred"), "makeUnsafe"));
    const reference = identifier("ready");
    const awaitNode = objectMethodCall(identifier("Deferred"), "await", reference);
    Object.assign(reference, { parent: awaitNode });
    Object.assign(awaitNode, { parent: effectCall("timeoutOrElse", awaitNode, objectLiteral()) });
    const reports = runRuleSequence("no-manual-deferred-coordination", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "VariableDeclarator", node: binding }, { visitorName: "CallExpression", node: awaitNode }, { visitorName: "Program:exit", node: { type: "Program" } }], { options: [{ effectVersion: 4 }], sourceCode: { getDeclaredVariables: () => [{ identifiers: [binding.id], references: [{ identifier: reference }] }] } });
    expect(reports).toHaveLength(0);
  });
  it("Effect qualification Q20 uses module binding identity for current global state", () => {
    const id = identifier("values");
    const reference = identifier("values");
    const callee = { type: "MemberExpression", object: reference, property: identifier("push"), computed: false };
    const mutation = callExpression(callee, numericLiteral(1));
    Object.assign(reference, { parent: callee });
    Object.assign(callee, { parent: mutation });
    const task = effectCall("sync", arrowCallback(mutation));
    Object.assign(mutation, { parent: task });
    const declaration = { type: "VariableDeclaration", kind: "const", declarations: [{ type: "VariableDeclarator", id, init: arrayLiteral() }] };
    const inspect = (scope: string) => runRuleSequence("no-global-mutable-concurrency-state", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "VariableDeclaration", node: declaration }, { visitorName: "CallExpression", node: effectCall("forkChild", task) }, { visitorName: "Program:exit", node: { type: "Program" } }], { options: [{ effectVersion: 4 }], sourceCode: { getDeclaredVariables: () => [{ name: "values", scope: { type: scope }, identifiers: [id], references: [{ identifier: reference }] }] } });
    expect(inspect("module")[0]?.node).toBe(mutation);
    expect(inspect("function")).toHaveLength(0);
  });
  it("Effect qualification Q20 covers current permit operators and owned generator suspension", () => {
    const inspect = (node: unknown) => runRuleSequence("no-yield-with-held-semaphore-permit", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: 4 }] });
    const work = effectCall("gen", generatorCallback(blockStatement(expressionStatement(effectCall("forkChild", identifier("task"))))));
    expect(inspect(objectMethodCall(identifier("Semaphore"), "withPermit", identifier("semaphore"), work))).toHaveLength(1);
    expect(inspect(methodPipeCall(work, objectMethodCall(identifier("Semaphore"), "withPermit", identifier("semaphore"))))).toHaveLength(1);
    expect(inspect(callExpression(objectMethodCall(identifier("TSemaphore"), "withPermit", identifier("semaphore")), effectCall("sleep", numericLiteral(1))))).toHaveLength(0);
    const nested = effectCall("gen", generatorCallback(blockStatement(expressionStatement(arrowCallback(effectCall("sleep", numericLiteral(1)))))));
    expect(inspect(objectMethodCall(identifier("semaphore"), "withPermits", nested))).toHaveLength(0);
  });
  it("Effect qualification Q20 supplies packed global, coordination and permit evidence", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-global-mutable-concurrency-state", "no-manual-deferred-coordination", "no-yield-with-held-semaphore-permit"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q19 selects promise signal and timeout construction policy", () => {
    const inspect = (node: unknown, major: 3 | 4) => runRuleSequence("no-timeout-with-noninterruptible-promise", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: major }] });
    const raw = effectCall("promise", { ...arrowCallback(identifier("pending")), params: [] });
    for (const name of ["timeout", "timeoutOption", "timeoutOrElse"]) {
      expect(inspect(effectCall(name, raw, numericLiteral(10)), 4)[0]?.node).toBe(raw);
      expect(inspect(methodPipeCall(raw, effectCall(name, numericLiteral(10))), 4)[0]?.node).toBe(raw);
      expect(inspect(callExpression(effectCall(name, numericLiteral(10)), raw), 4)[0]?.node).toBe(raw);
    }
    const aware = effectCall("promise", { ...arrowCallback(identifier("pending")), params: [identifier("signal")] });
    expect(inspect(effectCall("timeout", aware, numericLiteral(10)), 4)).toHaveLength(0);
    expect(inspect(effectCall("timeout", aware, numericLiteral(10)), 3)).toHaveLength(1);
  });
  it("Effect qualification Q19 recognises v4 unbounded defaults and masked concurrency", () => {
    const inspect = (rule: string, node: unknown, major: 3 | 4) => runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: major }] });
    for (const node of [objectMethodCall(identifier("Queue"), "make"), objectMethodCall(identifier("Queue"), "make", objectLiteral(property("strategy", stringLiteral("suspend")))), objectMethodCall(identifier("Queue"), "make", objectLiteral(property("capacity", identifier("Infinity")))), memberCall("PubSub", "makeAtomicUnbounded")]) {
      expect(inspect("no-unbounded-queue-or-pubsub", node, 4)).toHaveLength(1);
      expect(inspect("no-unbounded-queue-or-pubsub", node, 3)).toHaveLength(0);
    }
    expect(inspect("no-unbounded-queue-or-pubsub", objectMethodCall(identifier("Queue"), "make", objectLiteral(property("capacity", numericLiteral(2)))), 4)).toHaveLength(0);
    expect(inspect("no-unbounded-queue-or-pubsub", objectMethodCall(identifier("Queue"), "make", objectLiteral(property("capacity", identifier("Infinity")), { type: "SpreadElement", argument: identifier("options") })), 4)).toHaveLength(0);
    for (const name of ["forkChild", "forkDetach", "forkScoped", "forkIn", "raceFirst", "raceAllFirst"]) {
      const work = effectCall(name, identifier("task"));
      expect(inspect("no-uninterruptible-concurrent-region", effectCall("uninterruptible", work), 4)).toHaveLength(1);
      expect(inspect("no-uninterruptible-concurrent-region", effectCall("uninterruptible", work), 3)).toHaveLength(0);
    }
    const nested = effectCall("uninterruptible", effectCall("gen", generatorCallback(blockStatement(expressionStatement(effectCall("forkChild", identifier("task")))))));
    expect(inspect("no-uninterruptible-concurrent-region", nested, 4)).toHaveLength(1);
  });
  it("Effect qualification Q19 supplies packed evidence for cancellation and buffer policies", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-timeout-with-noninterruptible-promise", "no-uninterruptible-concurrent-region", "no-unbounded-queue-or-pubsub"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q18 resolves v4 writes to lexical bindings in fork work", () => {
    const outer = identifier("completed");
    const reference = identifier("completed");
    const mutation = updateExpression(reference);
    const body = blockStatement(expressionStatement(mutation));
    const callback = arrowCallback(body);
    const task = effectCall("sync", callback);
    Object.assign(reference, { parent: mutation });
    Object.assign(mutation, { parent: body });
    Object.assign(body, { parent: callback });
    Object.assign(callback, { parent: task });
    const declaration = { type: "VariableDeclaration", kind: "let", declarations: [{ type: "VariableDeclarator", id: outer }] };
    const inspect = (node: unknown, binding: unknown) => runRuleSequence("no-shared-mutable-state-across-fibers", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "VariableDeclaration", node: declaration },
      { visitorName: "CallExpression", node },
      { visitorName: "Program:exit", node: { type: "Program" } },
    ], { options: [{ effectVersion: 4 }], sourceCode: { getDeclaredVariables: () => [{ name: "completed", identifiers: [binding], references: [{ identifier: reference }] }] } });
    for (const node of [effectCall("forkChild", task), effectCall("forkDetach", task), callExpression(effectCall("forkChild", objectLiteral()), task), methodPipeCall(task, memberExpression("Effect", "forkChild")), pipeCall(task, memberExpression("Effect", "forkDetach"))]) expect(inspect(node, outer)[0]?.node).toBe(mutation);
    // The same spelling in a different binding is not shared state.
    expect(inspect(effectCall("forkChild", task), reference)).toHaveLength(0);
    expect(inspect(effectCall("fork", task), outer)).toHaveLength(0);
  });
  it("Effect qualification Q18 recognises v4 generators and owns only their callback scope", () => {
    for (const [rule, operation] of [["no-blocking-call-in-effect", callExpression(identifier("readFileSync"))], ["no-promise-concurrency-in-effect", memberCall("Promise", "all")]] as const) {
      const inspect = (node: unknown, major: 3 | 4) => runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: major }] });
      const body = blockStatement(expressionStatement(operation));
      const self = effectCall("gen", objectLiteral(property("self", identifier("owner"))), generatorCallback(body));
      expect(inspect(self, 4)[0]?.node).toBe(operation);
      expect(inspect(self, 3)).toHaveLength(0);
      expect(inspect(effectCall("fn", generatorCallback(body)), 4)[0]?.node).toBe(operation);
      expect(inspect(callExpression(effectCall("fn", stringLiteral("job")), generatorCallback(body)), 4)[0]?.node).toBe(operation);
      const nested = effectCall("sync", arrowCallback(blockStatement(expressionStatement(arrowCallback(operation)))));
      expect(inspect(nested, 4)).toHaveLength(0);
      expect(inspect(nested, 3)).toHaveLength(1);
    }
  });
  it("Effect qualification Q18 supplies packed evidence for async work and shared state", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-blocking-call-in-effect", "no-promise-concurrency-in-effect", "no-shared-mutable-state-across-fibers"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q17 recognises first-completion races and enclosing cleanup", () => {
    const inspect = (node: unknown, major: 3 | 4) => runRuleSequence("no-race-without-cleanup", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: major }] });
    const acquisition = callExpression(identifier("openClient"));
    const resourceRace = effectCall("race", acquisition, identifier("right"));
    Object.assign(acquisition, { parent: resourceRace });
    for (const major of [3, 4] as const) expect(inspect(resourceRace, major)[0]?.node).toBe(resourceRace);
    Object.assign(resourceRace, { parent: effectCall("scoped", resourceRace) });
    for (const major of [3, 4] as const) expect(inspect(resourceRace, major)).toHaveLength(0);
    for (const name of ["race", "raceAll", "raceFirst", "raceAllFirst"]) {
      const node = effectCall(name, identifier("left"), identifier("right"));
      expect(inspect(node, 4)).toHaveLength(0);
      const enclosing = effectCall("scoped", node);
      Object.assign(node, { parent: enclosing });
      expect(inspect(node, 4)).toHaveLength(0);
    }
    expect(inspect(effectCall("raceFirst", identifier("left"), identifier("right")), 3)).toHaveLength(0);
    const inner = effectCall("raceFirst", identifier("right"));
    const outer = callExpression(inner, identifier("left"));
    Object.assign(inner, { parent: outer });
    expect(inspect(inner, 4)).toHaveLength(0);
    expect(inspect(outer, 4)).toHaveLength(0);
    const cleanedInner = effectCall("raceFirst", effectCall("ensuring", identifier("right"), identifier("release")));
    expect(inspect(callExpression(cleanedInner, identifier("left")), 4)).toHaveLength(0);
    const operator = memberExpression("Effect", "raceAllFirst");
    expect(inspect(pipeCall(identifier("effects"), operator), 4)).toHaveLength(0);
    const nested = effectCall("raceFirst", identifier("left"), identifier("right"));
    const generator = generatorCallback(blockStatement());
    const gen = effectCall("gen", generator);
    const scoped = effectCall("scoped", gen);
    Object.assign(nested, { parent: generator });
    Object.assign(generator, { parent: gen });
    Object.assign(gen, { parent: scoped });
    expect(inspect(nested, 4)).toHaveLength(0);
    const useRace = effectCall("raceFirst", identifier("left"), identifier("right"));
    const use = arrowCallback(useRace);
    const owner = effectCall("acquireUseRelease", identifier("acquire"), use, identifier("release"));
    Object.assign(useRace, { parent: use });
    Object.assign(use, { parent: owner });
    expect(inspect(useRace, 4)).toHaveLength(0);
  });
  it("Effect qualification Q17 recognises yielded v4 fiber bindings, not stored effects", () => {
    const inspect = (node: unknown, major: 3 | 4) => runRuleSequence("no-unobserved-fiber", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "VariableDeclarator", node }, { visitorName: "Program:exit", node: { type: "Program" } }], { options: [{ effectVersion: major }] });
    for (const name of ["forkChild", "forkDetach"]) {
      const binding = variableDeclaratorWithInit("fiber", yieldExpression(effectCall(name, identifier("task")), true));
      expect(inspect(binding, 4)[0]?.node).toBe(binding);
      expect(inspect(variableDeclaratorWithInit("lazy", effectCall(name, identifier("task"))), 4)).toHaveLength(0);
      expect(inspect(binding, 3)).toHaveLength(0);
    }
  });
  it("Effect qualification Q17 supplies packed evidence for all three contracts", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-race-without-cleanup", "no-unobserved-fiber", "no-unbounded-concurrent-retry"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q16 diagnoses v4 discarded fork constructors and handles", () => {
    const inspect = (expression: unknown, major: 3 | 4) => runRuleSequence("no-fire-and-forget-fork", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "ExpressionStatement", node: expressionStatement(expression) }], { options: [{ effectVersion: major }] });
    for (const name of ["forkChild", "forkDetach"]) {
      const fork = effectCall(name, identifier("task"));
      expect(inspect(fork, 4)[0]?.node).toBe(fork);
      expect(inspect(yieldExpression(fork, true), 4)[0]?.node).toBe(fork);
      const operator = memberExpression("Effect", name);
      expect(inspect(yieldExpression(methodPipeCall(identifier("task"), operator), true), 4)[0]?.node).toBe(operator);
      const startup = effectCall(name, objectLiteral(property("startImmediately", booleanLiteral(true))));
      expect(inspect(pipeCall(identifier("task"), startup), 4)[0]?.node).toBe(startup);
      const curried = callExpression(startup, identifier("task"));
      expect(inspect(yieldExpression(curried, true), 4)[0]?.node).toBe(curried);
      expect(inspect(fork, 3)).toHaveLength(0);
    }
    expect(inspect(effectCall("fork", identifier("task")), 4)).toHaveLength(0);
    expect(inspect(effectCall("fork", identifier("task")), 3)).toHaveLength(1);
    for (const name of ["forkScoped", "forkIn"]) expect(inspect(effectCall(name, identifier("task")), 4)).toHaveLength(0);
    expect(inspect(methodPipeCall(identifier("task"), memberExpression("Effect", "forkChild"), effectCall("flatMap", memberExpression("Fiber", "join"))), 4)).toHaveLength(0);
  });
  it("Effect qualification Q16 searches v4 loop bodies without owning nested callbacks", () => {
    const inspect = (body: unknown, major: 3 | 4) => runRuleSequence("no-fork-in-loop", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "ForOfStatement", node: forOfStatement(body) }], { options: [{ effectVersion: major }] });
    const fork = effectCall("forkChild", identifier("task"));
    expect(inspect(blockStatement(expressionStatement(yieldExpression(fork, true))), 4)[0]?.node).toBe(fork);
    const curried = callExpression(effectCall("forkDetach", objectLiteral(property("startImmediately", booleanLiteral(true)))), identifier("task"));
    const body = blockStatement(expressionStatement(yieldExpression(curried, true)));
    for (const visitorName of ["ForStatement", "ForInStatement", "ForOfStatement", "WhileStatement", "DoWhileStatement"]) {
      expect(runRuleSequence("no-fork-in-loop", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName, node: { type: visitorName, body } }], { options: [{ effectVersion: 4 }] })[0]?.node).toBe(curried);
    }
    expect(inspect(blockStatement(expressionStatement(arrowCallback(fork))), 4)).toHaveLength(0);
    expect(inspect(blockStatement(expressionStatement(effectCall("fork", identifier("task")))), 4)).toHaveLength(0);
    const legacy = effectCall("fork", identifier("task"));
    expect(inspect(blockStatement(expressionStatement(arrowCallback(legacy))), 3)[0]?.node).toBe(legacy);
  });
  it("Effect qualification Q16 supplies packed cases for all three policies", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-unbounded-effect-all", "no-fire-and-forget-fork", "no-fork-in-loop"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
    }
  });
  it("Effect qualification Q15 recognises v4 generator forms and owns only their scope", () => {
    const provide = effectCall("provide", identifier("program"), identifier("live"));
    const body = blockStatement(expressionStatement(provide));
    const inspect = (node: unknown, version: 3 | 4) => runRuleSequence("no-inline-layer-provide-in-program", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: version }] });
    expect(inspect(effectCall("gen", objectLiteral(property("self", identifier("owner"))), generatorCallback(body)), 4)[0]?.node).toBe(provide);
    expect(inspect(callExpression(effectCall("fn", stringLiteral("workflow")), generatorCallback(body)), 4)[0]?.node).toBe(provide);
    expect(inspect(effectCall("fn", generatorCallback(body)), 4)[0]?.node).toBe(provide);
    const nested = effectCall("gen", generatorCallback(blockStatement(expressionStatement(arrowCallback(provide)))));
    expect(inspect(nested, 4)).toHaveLength(0);
    expect(inspect(nested, 3)[0]?.node).toBe(provide);
  });
  it("Effect qualification Q15 preserves merge locations, scatter thresholds and packed cases", async () => {
    for (const major of [3, 4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-inline-layer-provide-in-program", "prefer-layer-mergeall-for-infrastructure", "no-service-layer-scatter"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
      const inner = objectMethodCall(identifier("Layer"), "merge", identifier("a"), identifier("b"));
      const outer = objectMethodCall(identifier("Layer"), "merge", inner, identifier("c"));
      expect(runRuleSequence("prefer-layer-mergeall-for-infrastructure", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: outer }], { options: [{ effectVersion: major }] })[0]?.node).toBe(inner);
      const targets = ["OneLive", "TwoLayer", "ThreeLive", "FourLayer"].map(name => variableDeclaratorWithInit(name, objectMethodCall(identifier("Layer"), "provide", identifier("live"), identifier("source"))));
      const visits = [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, ...targets.map(node => ({ visitorName: "VariableDeclaration", node: { type: "VariableDeclaration", declarations: [node] } }))];
      const reports = runRuleSequence("no-service-layer-scatter", visits, { options: [{ effectVersion: major }] });
      expect(reports.map(report => report.node)).toEqual(targets.slice(2));
      expect(runRuleSequence("no-service-layer-scatter", visits.slice(0, 3), { options: [{ effectVersion: major }] })).toHaveLength(0);
      const multi = { visitorName: "VariableDeclaration", node: { type: "VariableDeclaration", declarations: targets } };
      const multipleReports = runRuleSequence("no-service-layer-scatter", [visits[0], multi, visits[1], visits[2]], { options: [{ effectVersion: major }] });
      expect(multipleReports.map(report => report.node)).toEqual([targets[1]]);
    }
  });
  it("Effect qualification Q14 checks v4 constructed method returns, not Promise adapters", () => {
    const method = property("load", arrowCallback(objectMethodCall(identifier("Promise"), "resolve", identifier("value"))));
    const make = effectCall("succeed", objectLiteral(method));
    const node = callExpression(memberCall("Context", "Service"), stringLiteral("Service"), objectLiteral(property("make", make)));
    const inspect = (target: unknown) => runRuleSequence("no-service-method-returning-promise", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: target }], { options: [{ effectVersion: 4 }] });
    expect(inspect(node)[0]?.node).toBe(method);
    const adapter = effectCall("tryPromise", objectLiteral(property("try", arrowCallback(objectMethodCall(identifier("Promise"), "resolve", identifier("value"))))));
    const clean = callExpression(memberCall("Context", "Service"), stringLiteral("Service"), objectLiteral(property("make", effectCall("succeed", objectLiteral(property("load", arrowCallback(adapter)))))));
    expect(inspect(clean)).toHaveLength(0);
    const asyncMethod = property("load", asyncArrowCallback(identifier("value")));
    const asyncService = callExpression(memberCall("Context", "Service"), stringLiteral("Service"), objectLiteral(property("make", arrowCallback(effectCall("sync", arrowCallback(objectLiteral(asyncMethod)))))));
    expect(inspect(asyncService)[0]?.node).toBe(asyncMethod);
    const tracedMake = callExpression(effectCall("fn", stringLiteral("make")), generatorCallback(blockStatement(returnStatement(objectLiteral(method)))));
    const tracedService = callExpression(memberCall("Context", "Service"), stringLiteral("Service"), objectLiteral(property("make", tracedMake)));
    expect(inspect(tracedService)[0]?.node).toBe(method);
  });
  it("Effect qualification Q14 covers unchanged Layer policies with packed evidence", async () => {
    for (const major of [3,4]) {
      const cases = await Bun.file(`examples/effect${major}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-layer-merge-in-request-handler", "prefer-layer-pipe"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
      const inner = objectMethodCall(identifier("Layer"), "provide", identifier("output"), identifier("middle"));
      const tower = objectMethodCall(identifier("Layer"), "provide", inner, identifier("source"));
      expect(runRuleSequence("prefer-layer-pipe", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: tower }], { options: [{ effectVersion: major }] })[0].node).toBe(inner);
      const handler = { ...functionDeclarationReturning(objectMethodCall(identifier("Layer"), "mergeAll", identifier("live"))), id: identifier("readHandler") };
      expect(runRuleSequence("no-layer-merge-in-request-handler", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "FunctionDeclaration", node: handler }], { options: [{ effectVersion: major }] })[0].node).toBe(handler);
    }
  });
  it("Effect qualification Q13 excludes legacy dependency options from v4", () => {
    const dependency = yieldExpression(identifier("DatabaseService"), true);
    const node = serviceClassDeclaration(objectLiteral(property("effect", effectCall("gen", generatorCallback(blockStatement(expressionStatement(dependency)))))));
    const visits = [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "ClassDeclaration", node }];
    const legacy = runRuleSequence("require-service-dependencies", visits, { options: [{ effectVersion: 3 }] });
    expect(legacy[0].node).toBe(dependency);
    expect(runRuleSequence("require-service-dependencies", visits, { options: [{ effectVersion: 4 }] })).toHaveLength(0);
  });
  it("Effect qualification Q13 has packed evidence for import and export heuristics", async () => {
    for (const version of [3, 4] as const) {
      const cases = await Bun.file(`examples/effect${version}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-namespace-effect-import", "no-manual-service-object-export"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
      const namespace = namespaceImportFrom("effect/Effect", "Effects");
      expect(runRule("no-namespace-effect-import", "ImportDeclaration", namespace)[0].node).toBe(namespace.specifiers[0]);
      expect(runRule("no-namespace-effect-import", "ImportDeclaration", namespaceImportFrom("./local", "Local"))).toHaveLength(0);
      const declarator = variableDeclaratorWithInit("PublicService", objectLiteral(property("load", arrowCallback(effectCall("succeed", identifier("value"))))));
      const node = { type: "ExportNamedDeclaration", declaration: { type: "VariableDeclaration", declarations: [declarator] } };
      const reports = runRuleSequence("no-manual-service-object-export", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "ExportNamedDeclaration", node }], { options: [{ effectVersion: version }] });
      expect(reports[0].node).toBe(declarator);
    }
  });
  it("Effect qualification Q12 gives version-correct service migration advice", () => {
    const inspect = (node: unknown, version: 3 | 4) => runRuleSequence("prefer-effect-service", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: version }] });
    for (const name of ["Tag", "GenericTag"]) {
      const node = objectMethodCall(identifier("Context"), name, stringLiteral("Service"));
      expect(inspect(node, 3)[0].message).toContain("prefer Effect.Service");
      expect(inspect(node, 4)[0].message).toContain("prefer Context.Service");
      expect(inspect(node, 4)[0].node).toBe(node);
    }
    expect(inspect(effectCall("Service"), 4)).toHaveLength(1);
    expect(inspect(objectMethodCall(identifier("Context"), "Service", stringLiteral("Key")), 4)).toHaveLength(0);
  });
  it("Effect qualification Q12 checks v4 make construction without imposing legacy accessors", () => {
    const options = objectLiteral(property("make", effectCall("gen", generatorCallback(blockStatement(returnStatement(objectMethodCall(identifier("Layer"), "provide", identifier("live"), identifier("deps"))))))));
    for (const node of [objectMethodCall(identifier("Context"), "Service", stringLiteral("Key"), options), callExpression(memberCall("Context", "Service"), stringLiteral("Key"), options)]) {
      const reports = runRuleSequence("no-layer-provide-in-service-definition", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: 4 }] });
      expect(reports).toHaveLength(1);
      expect(reports[0].node).toBe(options);
      expect(reports[0].message).toContain("Context.Service");
    }
    const ordinary = objectMethodCall(identifier("Layer"), "provide", identifier("live"), identifier("deps"));
    expect(runRuleSequence("no-layer-provide-in-service-definition", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: ordinary }], { options: [{ effectVersion: 4 }] })).toHaveLength(0);
    expect(runRuleSequence("require-service-accessors", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "ClassDeclaration", node: serviceClassDeclaration(objectLiteral()) }], { options: [{ effectVersion: 4 }] })).toHaveLength(0);
  });
  it("Effect qualification Q11 selects recovery and eager workflow pillars", () => {
    const inspect = (rule: string, visitorName: string, node: unknown, version: 3 | 4) => runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName, node }], { options: [{ effectVersion: version }] });
    for (const name of ["catch", "catchEager", "catchCause", "catchDefect", "catchIf", "catchFilter", "catchCauseIf", "catchCauseFilter", "catchTags", "catchReason", "catchReasons", "timeoutOption", "timeoutOrElse"]) {
      const node = functionDeclarationReturning(objectLiteral(property("workflow", effectCall("gen", generatorCallback(blockStatement(returnStatement(identifier("value")))))), property("shape", flowCall(identifier("normalize"))), property("policy", effectCall(name, identifier("program")))));
      expect(inspect("no-mixed-pillar-function", "FunctionDeclaration", node, 4)[0]?.node).toBe(node);
      expect(inspect("no-mixed-pillar-function", "FunctionDeclaration", node, 3)).toHaveLength(0);
    }
    const expression = effectCall("catchEager", effectCall("gen", generatorCallback(blockStatement(returnStatement(effectCall("succeed", callExpression(identifier("normalize"), identifier("value"))))))), arrowCallback(effectCall("succeed", identifier("value"))));
    expect(inspect("no-clever-effect-expression", "CallExpression", expression, 4)[0]?.node).toBe(expression);
    expect(inspect("no-clever-effect-expression", "CallExpression", expression, 3)).toHaveLength(0);
    const eager = functionDeclarationReturning(objectLiteral(property("workflow", effectCall("flatMapEager", identifier("program"))), property("shape", flowCall(identifier("normalize"))), property("policy", effectCall("withSpan", stringLiteral("load")))));
    expect(inspect("no-mixed-pillar-function", "FunctionDeclaration", eager, 4)[0]?.node).toBe(eager);
    for (const [removed, includeGen] of [["catchAll", true], ["zipRight", false]] as const) {
      const node = functionDeclarationReturning(objectLiteral(property("shape", flowCall(identifier("normalize"))), property("removed", effectCall(removed, identifier("program"))), property("other", includeGen ? effectCall("gen", generatorCallback(blockStatement(returnStatement(identifier("value"))))) : effectCall("withSpan", stringLiteral("load")))));
      expect(inspect("no-mixed-pillar-function", "FunctionDeclaration", node, 3)[0]?.node).toBe(node);
      expect(inspect("no-mixed-pillar-function", "FunctionDeclaration", node, 4)).toHaveLength(0);
    }
    const callback = arrowCallback(blockStatement(expressionStatement(identifier("first")), expressionStatement(identifier("second")), returnStatement(identifier("value"))));
    expect(inspect("prefer-extracted-concept", "CallExpression", effectCall("map", identifier("program"), callback), 4)[0]?.node).toBe(callback);
  });
  it("Effect qualification Q10 classifies v4 recovery decoration and preserves legacy policy", () => {
    const inspect = (rule: string, node: unknown, version: 3 | 4) => runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: version }] });
    const source = effectCall("fail", identifier("error"));
    for (const name of ["catch", "catchEager", "catchCause", "catchDefect", "catchIf", "catchFilter", "catchCauseIf", "catchCauseFilter", "catchTag", "catchTags", "catchReason", "catchReasons", "timeoutOption", "timeoutOrElse"]) {
      expect(inspect("prefer-pipe-for-behavior", effectCall(name, source, arrowCallback(effectCall("fail", identifier("error")))), 4)).toHaveLength(1);
    }
    expect(inspect("prefer-pipe-for-behavior", effectCall("catchAll", source, arrowCallback(source)), 4)).toHaveLength(0);
    expect(inspect("prefer-pipe-for-behavior", effectCall("catchAll", source, arrowCallback(source)), 3)).toHaveLength(1);
    const decorated = () => yieldExpression(methodPipeCall(source, effectCall("catch", arrowCallback(source))), true);
    const node = effectCall("gen", objectLiteral(property("self", identifier("owner"))), generatorCallback(blockStatement(expressionStatement(decorated()), expressionStatement(decorated()))));
    expect(inspect("prefer-decorated-effect-before-gen", node, 4)).toHaveLength(1);
    const workflow = methodPipeCall(source, effectCall("catch", arrowCallback(source)), effectCall("flatMap", arrowCallback(source)), effectCall("andThen", arrowCallback(source)));
    expect(inspect("no-workflow-in-behavior-pipe", workflow, 4)).toHaveLength(1);
  });
  it("Effect qualification Q09 covers explicit type surfaces in both majors", async () => {
    for (const version of [3, 4] as const) {
      const cases = await Bun.file(`examples/effect${version}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-effect-type-alias", "no-public-generic-effect-error"]) expect(cases.some((entry: { rule: string }) => entry.rule === rule)).toBe(true);
      const annotation = effectEffectTypeReference(tsStringKeyword(), tsTypeReference("Error"), tsTypeReference("never"));
      const reports = runRuleSequence("no-public-generic-effect-error", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "ExportNamedDeclaration", node: exportedFunctionDeclarationReturningType(annotation) }]);
      expect(reports[0].node).toBe(annotation);
      const alias = typeAliasDeclaration(annotation);
      const aliases = runRuleSequence("no-effect-type-alias", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "TSTypeAliasDeclaration", node: alias }]);
      expect(aliases[0].node).toBe(alias.typeAnnotation);
    }
  });
  it("Effect qualification Q08 separates Promise chains from v4 recovery and qualifies plain swallowing", () => {
    const inspect = (rule: string, node: unknown, version: 3 | 4) => runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: version }] });
    const body = effectCall("succeed", nullLiteral());
    for (const name of ["catch", "catchEager"]) {
      expect(inspect("no-swallowed-catch-all", effectCall(name, identifier("program"), arrowCallback(body)), 4)).toHaveLength(1);
      expect(inspect("no-swallowed-catch-all", effectCall(name, arrowCallback(blockStatement(returnStatement(body)))), 4)).toHaveLength(1);
    }
    expect(inspect("no-swallowed-catch-all", effectCall("catchCause", arrowCallback(body)), 4)).toHaveLength(0);
    expect(inspect("no-swallowed-catch-all", effectCall("catch", arrowCallback(effectCall("asVoid", effectCall("fail", identifier("error"))))), 4)).toHaveLength(0);
    const recovery = effectCall("catch", identifier("program"), arrowCallback(effectCall("fail", identifier("error"))));
    const generator = effectCall("gen", generatorCallback(blockStatement(expressionStatement(recovery))));
    expect(inspect("no-promise-api-in-effect-logic", generator, 4)).toHaveLength(0);
    const promise = memberCall("Promise", "resolve");
    const reports = inspect("no-promise-api-in-effect-logic", effectCall("catch", arrowCallback(blockStatement(expressionStatement(promise), returnStatement(effectCall("fail", identifier("error")))))), 4);
    expect(reports).toHaveLength(1);
    expect(reports[0].node).toBe(promise);
    expect(inspect("no-promise-api-in-effect-logic", effectCall("gen", generatorCallback(blockStatement(expressionStatement(objectMethodCall(identifier("Other"), "catch", arrowCallback(identifier("value"))))))), 4)).toHaveLength(0);
  });
  it("Effect qualification Q07 selects callback maps and own scope", () => {
    for (const [rule, body] of [
      ["no-throw-in-effect-logic", blockStatement(throwStatement(stringLiteral("invalid")))],
      ["no-try-catch-in-effect-logic", blockStatement(tryStatement(expressionStatement(identifier("work"))))],
    ] as const) {
      for (const name of ["catch", "catchEager", "catchCause", "catchDefect", "catchIf", "catchFilter", "catchCauseIf", "catchCauseFilter", "catchTag", "catchReason"]) {
        const reports = runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: effectCall(name, arrowCallback(body)) }], { options: [{ effectVersion: 4 }] });
        expect(reports).toHaveLength(1);
      }
      const nested = effectCall("catch", arrowCallback(blockStatement(expressionStatement(arrowCallback(body)), returnStatement(effectCall("fail", identifier("error"))))));
      expect(runRuleSequence(rule, [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: nested }], { options: [{ effectVersion: 4 }] })).toHaveLength(0);
    }
    const asynchronous = { ...arrowCallback(effectCall("succeed", stringLiteral("ready"))), async: true };
    expect(runRuleSequence("no-async-effect-combinator-callback", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node: effectCall("catchTags", objectLiteral(property("DomainError", asynchronous))) }], { options: [{ effectVersion: 4 }] })).toHaveLength(1);
  });
  it("Effect qualification Q06 recognises named fn and self gen forms in v4", () => {
    const generator = generatorCallback(blockStatement(returnStatement(stringLiteral("ready"))));
    const named = callExpression(effectCall("fn", stringLiteral("operation")), generator);
    const inspect = (rule: string, node: unknown, version: 3 | 4) => runRuleSequence(rule, [
      { visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node },
    ], { options: [{ effectVersion: version }] });
    expect(inspect("no-effect-fn-generator", named, 4)).toHaveLength(1);
    expect(inspect("no-effect-fn-generator", named, 3)).toHaveLength(0);
    const plainYield = yieldExpression(effectCall("succeed", stringLiteral("ready")));
    const contextual = effectCall("gen", objectLiteral(property("self", identifier("owner"))), generatorCallback(blockStatement(expressionStatement(plainYield))));
    const reports = inspect("no-yield-without-star-in-effect-gen", contextual, 4);
    expect(reports).toHaveLength(1);
    expect(reports[0].node).toBe(plainYield);
    expect(reports[0].message).not.toContain("without delegating to the Effect interpreter");
    const nested = effectCall("gen", generator);
    expect(inspect("no-nested-effect-gen", effectCall("gen", objectLiteral(property("self", identifier("owner"))), generatorCallback(blockStatement(expressionStatement(nested)))), 4)).toHaveLength(1);
    expect(inspect("no-nested-effect-gen", effectCall("gen", generatorCallback(blockStatement(expressionStatement(arrowCallback(nested))))), 4)).toHaveLength(0);
  });
  it("Effect qualification Q05 keeps async legacy-only and qualifies lifecycle repairs", async () => {
    for (const version of [3, 4] as const) {
      const cases = await Bun.file(`examples/effect${version}-consumer/qualification-cases.json`).json();
      for (const rule of ["no-effect-ignore", "no-effect-never", ...(version === 3 ? ["no-effect-async"] : [])]) {
        expect(cases.some((candidate: { rule: string }) => candidate.rule === rule)).toBe(true);
      }
      expect(runRule("no-effect-async", "CallExpression", effectCall("async", arrowCallback(effectCall("void"))), { options: [{ effectVersion: version }] })).toHaveLength(version === 3 ? 1 : 0);
    }
  });
  it("Effect qualification Q04 covers builder operators and parsed repairs", async () => {
    for (const version of [3, 4] as const) {
      const cases = await Bun.file(`examples/effect${version}-consumer/qualification-cases.json`).json();
      for (const [rule, name] of [["no-effect-as", "as"], ["no-effect-do", "Do"], ["no-effect-bind", "bind"]]) {
        const entry = cases.find((candidate: { rule: string }) => candidate.rule === rule);
        expect(entry?.variants.length).toBeGreaterThanOrEqual(2);
        const node = name === "Do" ? { type: "MemberExpression", object: identifier("Effect"), property: identifier(name) } : effectCall(name, identifier("program"));
        const reports = runRule(rule, name === "Do" ? "MemberExpression" : "CallExpression", node, { options: [{ effectVersion: version }] });
        expect(reports).toHaveLength(1);
        expect(reports[0].node).toBe(name === "Do" ? node : (node as { callee: unknown }).callee);
      }
    }
  });
  it("Effect qualification Q02 gives version-correct expected-state repairs", () => {
    for (const version of [3, 4] as const) {
      const target = effectCall("fail", stringLiteral("Missing"));
      const reports = runRuleSequence("no-expected-state-as-error", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: target },
      ], { options: [{ effectVersion: version }] });
      expect(reports).toHaveLength(1);
      expect(reports[0].node).toBe(target);
      expect(reports[0].message).toContain(version === 3 ? "Either" : "Result");
      if (version === 4) expect(reports[0].message).not.toContain("catchAll");
    }
  });
  it("Effect qualification Q02 selects domain-exception callbacks by major", () => {
    for (const version of [3, 4] as const) {
      const name = version === 3 ? "catchAll" : "catch";
      const target = throwStatement(newExpression(identifier("ValidationError"), stringLiteral("bad")));
      const callback = arrowCallback(blockStatement(target));
      const reports = runRuleSequence("no-exception-domain-error", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: effectCall(name, callback) },
      ], { options: [{ effectVersion: version }] });
      expect(reports).toHaveLength(1);
      expect(reports[0].node).toBe(target);
      const unrelated = runRuleSequence("no-exception-domain-error", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: objectMethodCall(identifier("Other"), name, callback) },
      ], { options: [{ effectVersion: version }] });
      expect(unrelated).toHaveLength(0);
    }
  });
  it("Effect qualification Q02 retains domain ownership for v4 self-bound generators", () => {
    const target = throwStatement(newExpression(identifier("ValidationError")));
    const node = effectCall("gen", objectLiteral(property("self", identifier("owner"))), generatorCallback(blockStatement(target)));
    const reports = runRuleSequence("no-exception-domain-error", [{ visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node }], { options: [{ effectVersion: 4 }] });
    expect(reports).toHaveLength(1);
    expect(reports[0].node).toBe(target);
  });
  it("Effect qualification Q02 distinguishes v4 handler maps from nested unrelated functions", () => {
    const target = throwStatement(newExpression(identifier("ValidationError")));
    const mapped = effectCall("catchTags", objectLiteral(property("SourceError", arrowCallback(blockStatement(target)))));
    const nested = effectCall("catch", arrowCallback(blockStatement(
      expressionStatement(arrowCallback(blockStatement(target))), returnStatement(effectCall("fail", identifier("original"))),
    )));
    const inspect = (node: unknown) => runRuleSequence("no-exception-domain-error", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") }, { visitorName: "CallExpression", node },
    ], { options: [{ effectVersion: 4 }] });
    expect(inspect(mapped)).toHaveLength(1);
    expect(inspect(nested)).toHaveLength(0);
  });
  it("Effect qualification Q01 covers public error contracts for both majors", async () => {
    for (const version of [3, 4] as const) {
      const cases = await Bun.file(`examples/effect${version}-consumer/qualification-cases.json`).json();
      for (const id of ["no-error-as-public-effect-error", "no-unknown-public-error-channel", "no-mixed-effect-error-shapes"]) {
        const entry = cases.find((candidate: { rule: string }) => candidate.rule === id);
        expect(entry?.variants).toEqual(["named function", "default function", "arrow export", "typed callable", "function expression"]);
        const error = id === "no-error-as-public-effect-error" ? tsTypeReference("Error") : id === "no-unknown-public-error-channel" ? tsUnknownKeyword() : tsUnionType(tsTypeReference("Error"), tsStringKeyword());
        const target = effectEffectTypeReference(tsStringKeyword(), error, tsTypeReference("never"));
        const reports = runRuleSequence(id, [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "ExportNamedDeclaration", node: exportedFunctionDeclarationReturningType(target) },
        ], { options: [{ effectVersion: version }] });
        expect(reports).toHaveLength(1);
        expect(reports[0].node).toBe(target);
      }
    }
  });
  const methods = ["runCallback", "runFork", "runPromise", "runPromiseExit", "runSync", "runSyncExit"];
  const inspect = (rule: string, calls: unknown[], version: 3 | 4, filename = "/repo/src/domain.ts", boundaryPaths?: string[]) => runRuleSequence(rule, [
    { visitorName: "ImportDeclaration", node: importFrom("effect") },
    ...calls.map((node) => ({ visitorName: "CallExpression", node })),
    { visitorName: "Program:exit", node: {} },
  ], { filename, options: [{ effectVersion: version, ...(boundaryPaths === undefined ? {} : { boundaryPaths }) }] });

  it("versioned runners distinguish factories from execution", () => {
    for (const version of [3, 4] as const) {
      const factories = methods.map((method) => effectCall(`${method}With`, identifier("context")));
      const executions = factories.map((factory) => callExpression(factory, identifier("program")));
      expect(inspect("no-run-effect-outside-boundary", methods.map((method) => effectCall(method, identifier("program"))), version)).toHaveLength(6);
      const reports = inspect("no-run-effect-outside-boundary", [...factories, ...executions], version);
      expect(reports).toHaveLength(version === 4 ? 6 : 0);
      expect(inspect("no-run-effect-outside-boundary", [callExpression(executions[0]), objectMethodCall(identifier("Other"), "runPromise", identifier("program"))], version)).toHaveLength(0);
    }
    const reports: Report[] = [];
    const visitor = plugin.rules["no-run-effect-outside-boundary"].create!({ filename: "/repo/src/domain.ts", options: [], report: (report: Report) => reports.push(report) } as any) as Visitor;
    visitor.ImportDeclaration(importFrom("effect"));
    visitor.CallExpression(callExpression(effectCall("runPromiseWith", identifier("context")), identifier("program")));
    expect(reports).toHaveLength(1);
  });

  it("runner boundary paths replace defaults", () => {
    const defaults = ["bin/entry.ts", "scripts/entry.ts", "cli/entry.ts", "src/main.ts", "app/api/users/route.ts", "server/entry.ts", "src/a.test.ts", "src/a.spec.ts"];
    for (const version of [3, 4] as const) {
      const calls = [effectCall("runPromise", identifier("program"))];
      for (const filename of defaults) {
        expect(inspect("no-run-effect-outside-boundary", calls, version, `/repo/${filename}`)).toHaveLength(0);
        expect(inspect("no-run-effect-outside-boundary", calls, version, `/repo/${filename}`, ["**/custom-entry.ts"])).toHaveLength(1);
      }
      expect(inspect("no-run-effect-outside-boundary", calls, version, "C:\\repo\\src\\main.ts")).toHaveLength(0);
      expect(inspect("no-run-effect-outside-boundary", calls, version, "/repo/src/main.ts", [])).toHaveLength(1);
      expect(inspect("no-run-effect-outside-boundary", calls, version, "/repo/src/custom-entry.ts", ["**/custom-entry.ts"])).toHaveLength(0);
      expect(inspect("no-run-effect-outside-boundary", calls, version)).toHaveLength(1);
    }
  });

  it("shared runner consumers preserve execution semantics", () => {
    const factory = effectCall("runPromiseWith", identifier("context"));
    const execution = callExpression(factory, identifier("program"));
    expect(inspect("no-hidden-effect-execution", [factory, execution], 4)).toHaveLength(1);
    expect(inspect("no-hidden-effect-execution", [factory, execution], 3)).toHaveLength(0);
    for (const [node, expected] of [[factory, 1], [execution, 0]] as const) {
      expect(runRule("no-boundary-try-catch-without-effect-map", "TryStatement", tryStatement(expressionStatement(node)), { filename: "/repo/server/entry.ts", options: [{ effectVersion: 4 }] })).toHaveLength(expected);
    }
    const runScope = { type: "FunctionDeclaration", id: identifier("runWithOpenResource"), body: blockStatement(variableDeclarationWithInit(resourceAcquire("connectClient")), returnStatement(execution)) };
    linkParents(runScope);
    expect(inspect("no-run-with-open-resource", [factory, execution], 4)).toHaveLength(1);
    expect(inspect("no-run-with-open-resource", [factory, execution], 3)).toHaveLength(0);
    const program = effectCall("gen", generatorCallback(blockStatement(yieldExpression(identifier("UserService"), true))));
    expect(inspect("no-missing-layer-provision-at-run", [effectCall("runPromise", program)], 4)).toHaveLength(1);
    expect(inspect("no-missing-layer-provision-at-run", [callExpression(factory, program)], 4)).toHaveLength(1);
  });
});

describe("versioned recovery", () => {
  const inspect = (rule: string, calls: unknown[], version: 3 | 4, filename = "/repo/src/domain.ts", boundaryPaths?: string[]) => runRuleSequence(rule, [
    { visitorName: "ImportDeclaration", node: importFrom("effect") },
    ...calls.map((node) => ({ visitorName: "CallExpression", node })),
  ], { filename, options: [{ effectVersion: version, ...(boundaryPaths === undefined ? {} : { boundaryPaths }) }] });

  it("Effect qualification Q03 recognises v4 log-only recovery without flagging observers", () => {
    const log = effectCall("logError", identifier("error"));
    const names = ["catch", "catchEager", "catchCause", "catchDefect", "catchIf", "catchFilter", "catchCauseIf", "catchCauseFilter", "catchTag", "catchReason"];
    for (const name of names) {
      const reports = inspect("no-log-only-error-handling", [effectCall(name, arrowCallback(log))], 4);
      expect(reports).toHaveLength(1);
      expect(reports[0].node).toBe(log);
    }
    for (const name of ["catchTags", "catchReasons"]) {
      expect(inspect("no-log-only-error-handling", [effectCall(name, objectLiteral(property("DomainError", arrowCallback(log))))], 4)).toHaveLength(1);
    }
    expect(inspect("no-log-only-error-handling", [effectCall("tapError", arrowCallback(log)), effectCall("tapCause", arrowCallback(log)), effectCall("tapDefect", arrowCallback(log))], 4)).toHaveLength(0);
    expect(inspect("no-log-only-error-handling", [effectCall("tapError", arrowCallback(log))], 3)).toHaveLength(1);
    const body = blockStatement(expressionStatement(arrowCallback(blockStatement(expressionStatement(effectCall("fail", identifier("error")))))), returnStatement(log));
    expect(inspect("no-log-only-error-handling", [effectCall("catch", arrowCallback(body))], 4)).toHaveLength(1);
    expect(inspect("no-log-only-error-handling", [effectCall("catch", arrowCallback(blockStatement(expressionStatement(arrowCallback(log)), returnStatement(effectCall("succeed", identifier("value"))))))], 4)).toHaveLength(0);
  });

  it("Effect qualification Q03 includes eager plain recovery in prior qualified policies", () => {
    for (const rule of ["no-catchall-generic-rethrow", "no-early-catchall-null"]) {
      const bad = rule === "no-catchall-generic-rethrow" ? effectCall("fail", newExpression(identifier("Error"))) : effectCall("succeed", nullLiteral());
      expect(inspect(rule, [effectCall("catchEager", arrowCallback(bad))], 4)).toHaveLength(1);
      expect(inspect(rule, [effectCall("catchEager", arrowCallback(bad))], 3)).toHaveLength(0);
    }
  });

  it("plain recovery selects its configured major", () => {
    for (const version of [3, 4] as const) {
      const name = version === 3 ? "catchAll" : "catch";
      const generic = effectCall("fail", newExpression(identifier("Error"), stringLiteral("lost")));
      const calls = [effectCall(name, identifier("program"), arrowCallback(generic)), effectCall(name, arrowCallback(blockStatement(returnStatement(generic))))];
      const reports = inspect("no-catchall-generic-rethrow", calls, version);
      expect(reports).toHaveLength(2);
      expect(reports.map((report) => report.node)).toEqual([generic, generic]);
      expect(reports[0].message).toContain(`generic Error from ${name}.`);
      const fallbacks = [nullLiteral(), identifier("undefined"), identifier("fallbackValue")].map((value) => effectCall("succeed", value));
      const fallbackCalls = fallbacks.map((value, index) => effectCall(name, ...(index === 0 ? [identifier("program")] : []), arrowCallback(index === 1 ? blockStatement(returnStatement(value)) : value)));
      const fallbackReports = inspect("no-early-catchall-null", fallbackCalls, version);
      expect(fallbackReports).toHaveLength(3);
      expect(fallbackReports.map((report) => report.node)).toEqual(fallbacks);
      for (const rule of ["no-catchall-generic-rethrow", "no-early-catchall-null"]) {
        const body = rule === "no-early-catchall-null" ? fallbacks[0] : generic;
        expect(inspect(rule, [effectCall(version === 3 ? "catch" : "catchAll", arrowCallback(body))], version)).toHaveLength(0);
      }
    }
  });

  it("plain recovery rejects distinct recovery contracts", () => {
    for (const version of [3, 4] as const) {
      for (const rule of ["no-catchall-generic-rethrow", "no-early-catchall-null"]) {
        const body = rule === "no-early-catchall-null" ? effectCall("succeed", nullLiteral()) : effectCall("fail", newExpression(identifier("Error")));
        const calls: unknown[] = ["catchCause", "catchDefect", "catchAllCause", "catchAllDefect", "catchFilter", "catchReason", "catchTag", "catchTags", "catchIf"].map((name) => effectCall(name, arrowCallback(body)));
        calls.push(objectMethodCall(identifier("Other"), version === 3 ? "catchAll" : "catch", arrowCallback(body)));
        expect(inspect(rule, calls, version)).toHaveLength(0);
      }
      const name = version === 3 ? "catchAll" : "catch";
      expect(inspect("no-catchall-generic-rethrow", [effectCall(name, arrowCallback(effectCall("fail", identifier("original")))), effectCall(name, arrowCallback(effectCall("fail", newExpression(identifier("TaggedError")))))], version)).toHaveLength(0);
      expect(inspect("no-early-catchall-null", [effectCall(name, arrowCallback(effectCall("succeed", identifier("result"))))], version)).toHaveLength(0);
    }
  });

  it("plain recovery ignores nested unrelated callback returns", () => {
    for (const version of [3, 4] as const) {
      for (const rule of ["no-catchall-generic-rethrow", "no-early-catchall-null"]) {
        const bad = rule === "no-early-catchall-null" ? effectCall("succeed", nullLiteral()) : effectCall("fail", newExpression(identifier("Error")));
        const handler = arrowCallback(blockStatement(expressionStatement(arrowCallback(blockStatement(returnStatement(bad)))), returnStatement(effectCall("fail", identifier("original")))));
        expect(inspect(rule, [effectCall(version === 3 ? "catchAll" : "catch", handler)], version)).toHaveLength(0);
      }
    }
  });

  it("early recovery honours versioned boundary paths", () => {
    for (const version of [3, 4] as const) {
      const calls = [nullLiteral(), identifier("undefined"), identifier("defaultValue")].map((value) => effectCall(version === 3 ? "catchAll" : "catch", arrowCallback(effectCall("succeed", value))));
      expect(inspect("no-early-catchall-null", calls, version)).toHaveLength(3);
      expect(inspect("no-early-catchall-null", calls, version, "/repo/src/main.ts")).toHaveLength(0);
      expect(inspect("no-early-catchall-null", calls, version, "/repo/src/main.ts", ["**/custom-entry.ts"])).toHaveLength(3);
      expect(inspect("no-early-catchall-null", calls, version, "/repo/src/custom-entry.ts", ["**/custom-entry.ts"])).toHaveLength(0);
      expect(inspect("no-early-catchall-null", calls, version, "/repo/src/main.ts", [])).toHaveLength(3);
    }
  });
});

const linkParents = <T>(node: T): T => {
  const visit = (value: unknown, parent?: unknown): void => {
    if (Array.isArray(value)) {
      for (const child of value) visit(child, parent);
      return;
    }

    if (typeof value !== "object" || value === null) return;

    const object = value as Record<string, unknown>;
    if (parent !== undefined) object.parent = parent;

    for (const [key, child] of Object.entries(object)) {
      if (key !== "parent") visit(child, value);
    }
  };

  visit(node);
  return node;
};

const findCallByMethod = (node: unknown, methodNames: readonly string[]): unknown => {
  if (typeof node === "object" && node !== null) {
    const candidate = node as Record<string, unknown>;
    const callee = candidate.callee as Record<string, unknown> | undefined;
    const property = callee?.property as Record<string, unknown> | undefined;
    if (
      candidate.type === "CallExpression" &&
      callee?.type === "MemberExpression" &&
      typeof property?.name === "string" &&
      methodNames.includes(property.name)
    ) {
      return node;
    }

    for (const [key, child] of Object.entries(candidate)) {
      if (key === "parent") continue;
      const match = findCallByMethod(child, methodNames);
      if (match !== undefined) return match;
    }
  } else if (Array.isArray(node)) {
    for (const child of node) {
      const match = findCallByMethod(child, methodNames);
      if (match !== undefined) return match;
    }
  }

  return undefined;
};

const memberCall = (object: string, property: string) => ({
  type: "CallExpression",
  callee: {
    type: "MemberExpression",
    object: identifier(object),
    property: identifier(property),
    computed: false,
  },
});

const memberAccess = (object: unknown, property: string) => ({
  type: "MemberExpression",
  object,
  property: identifier(property),
  computed: false,
});

const computedMemberAccess = (object: unknown, property: string) => ({
  type: "MemberExpression",
  object,
  property: { type: "Literal", value: property },
  computed: true,
});

const objectMethodCall = (object: unknown, propertyName: string, ...args: unknown[]) => (
  callExpression(memberAccess(object, propertyName), ...args)
);

const deferredCall = (method: string, ...args: unknown[]) => (
  objectMethodCall(identifier("Deferred"), method, ...args)
);

const deferredBinding = (name: string, method = "make") => (
  variableDeclaratorWithInit(name, yieldExpression(deferredCall(method)))
);

const deferredAwait = (name: string) => deferredCall("await", identifier(name));

const namedCall = (name: string, ...args: unknown[]) => (
  callExpression(identifier(name), ...args)
);

const resourceAcquire = (name: string) => namedCall(name, stringLiteral("primary"));

const concurrentWork = (propertyName: string, ...args: unknown[]) => (
  effectCall(propertyName, ...args)
);

const curriedMethodCall = (
  object: unknown,
  propertyName: string,
  methodArgs: unknown[],
  effect: unknown,
) => callExpression(objectMethodCall(object, propertyName, ...methodArgs), effect);

const requireCall = (source: string) => ({
  type: "CallExpression",
  callee: identifier("require"),
  arguments: [{ type: "Literal", value: source }],
});

const dateNowCall = () => memberCall("Date", "now");

const processEnvRead = (property?: string, computed = false) => {
  const environment = {
    type: "MemberExpression",
    object: identifier("process"),
    property: identifier("env"),
    computed: false,
  };

  return property === undefined
    ? environment
    : {
      type: "MemberExpression",
      object: environment,
      property: computed ? { type: "Literal", value: property } : identifier(property),
      computed,
    };
};

const effectCall = (property: string, ...args: unknown[]) => ({
  type: "CallExpression",
  callee: {
    type: "MemberExpression",
    object: identifier("Effect"),
    property: identifier(property),
    computed: false,
  },
  arguments: args,
});

const pipeCall = (...args: unknown[]) => ({
  type: "CallExpression",
  callee: identifier("pipe"),
  arguments: args,
});

const flowCall = (...args: unknown[]) => ({
  type: "CallExpression",
  callee: identifier("flow"),
  arguments: args,
});

const methodPipeCall = (target: unknown, ...args: unknown[]) => ({
  type: "CallExpression",
  callee: {
    type: "MemberExpression",
    object: target,
    property: identifier("pipe"),
    computed: false,
  },
  arguments: args,
});

const matchValuePipeCall = () => methodPipeCall(
  {
    type: "CallExpression",
    callee: {
      type: "MemberExpression",
      object: identifier("Match"),
      property: identifier("value"),
      computed: false,
    },
    arguments: [identifier("value")],
  },
  identifier("branch"),
);

const objectExpression = (value: unknown) => ({
  type: "ObjectExpression",
  properties: [
    {
      type: "Property",
      key: identifier("result"),
      value,
      computed: false,
      method: false,
      shorthand: false,
      kind: "init",
    },
  ],
});

const arrowIife = (body: unknown, ...args: unknown[]) => ({
  type: "CallExpression",
  callee: {
    type: "ArrowFunctionExpression",
    params: [identifier("value")],
    body,
  },
  arguments: args,
});

const functionIife = (body: unknown, ...args: unknown[]) => ({
  type: "CallExpression",
  callee: {
    type: "FunctionExpression",
    id: null,
    params: [identifier("value")],
    body,
  },
  arguments: args,
});

const callbackCall = (callee: unknown, ...args: unknown[]) => ({
  type: "CallExpression",
  callee,
  arguments: args,
});

const arrowCallback = (body: unknown) => ({
  type: "ArrowFunctionExpression",
  params: [identifier("value")],
  body,
});

const asyncArrowCallback = (body: unknown) => ({
  type: "ArrowFunctionExpression",
  async: true,
  params: [identifier("value")],
  body,
});

const awaitExpression = (argument: unknown) => ({
  type: "AwaitExpression",
  argument,
});

const testCall = (name: string, callback: unknown) => callExpression(
  identifier(name),
  { type: "Literal", value: "keeps the test shape explicit" },
  callback,
);

const arrowCallbackWithParams = (params: unknown[], body: unknown) => ({
  type: "ArrowFunctionExpression",
  params,
  body,
});

const functionCallback = (body: unknown) => ({
  type: "FunctionExpression",
  id: identifier("callback"),
  params: [identifier("value")],
  body,
});

const generatorCallback = (body: unknown) => ({
  type: "FunctionExpression",
  id: null,
  generator: true,
  params: [],
  body,
});

const blockStatement = (...body: unknown[]) => ({
  type: "BlockStatement",
  body,
});

const expressionStatement = (expression: unknown) => ({
  type: "ExpressionStatement",
  expression,
});

const callExpression = (callee: unknown, ...args: unknown[]) => ({
  type: "CallExpression",
  callee,
  arguments: args,
});

const importFrom = (source: string) => ({
  type: "ImportDeclaration",
  source: {
    type: "Literal",
    value: source,
  },
});

const namespaceImportFrom = (source: string, name: string) => ({
  ...importFrom(source),
  specifiers: [
    {
      type: "ImportNamespaceSpecifier",
      local: identifier(name),
    },
  ],
});

const variableDeclarationWithInit = (init: unknown) => ({
  type: "VariableDeclaration",
  declarations: [
    {
      type: "VariableDeclarator",
      id: identifier("program"),
      init,
    },
  ],
});

const variableDeclaratorWithInit = (name: string, init: unknown) => ({
  type: "VariableDeclarator",
  id: identifier(name),
  init,
});

const returnStatement = (argument: unknown) => ({
  type: "ReturnStatement",
  argument,
});

const nullLiteral = () => ({
  type: "Literal",
  value: null,
});

const booleanLiteral = (value: boolean) => ({
  type: "Literal",
  value,
});

const numericLiteral = (value: number) => ({
  type: "Literal",
  value,
});

const property = (key: string, value: unknown) => ({
  type: "Property",
  key: identifier(key),
  value,
  computed: false,
  method: false,
  shorthand: false,
  kind: "init",
});

const spreadElement = (argument: unknown) => ({
  type: "SpreadElement",
  argument,
});

const objectLiteral = (...properties: unknown[]) => ({
  type: "ObjectExpression",
  properties,
});

const arrayLiteral = (...elements: unknown[]) => ({
  type: "ArrayExpression",
  elements,
});

const conditionalExpr = (test: unknown, consequent: unknown, alternate: unknown) => ({
  type: "ConditionalExpression",
  test,
  consequent,
  alternate,
});

const arrayExpression = (...elements: unknown[]) => ({
  type: "ArrayExpression",
  elements,
});

const functionDeclarationReturning = (argument: unknown) => ({
  type: "FunctionDeclaration",
  id: identifier("loadProgram"),
  params: [],
  body: blockStatement(returnStatement(argument)),
});

const qualifiedTypeName = (left: string, right: string) => ({
  type: "TSQualifiedName",
  left: identifier(left),
  right: identifier(right),
});

const typeReference = (left: string, right: string) => ({
  type: "TSTypeReference",
  typeName: qualifiedTypeName(left, right),
});

const effectEffectTypeReference = (...params: unknown[]) => ({
  type: "TSTypeReference",
  typeName: qualifiedTypeName("Effect", "Effect"),
  typeParameters: {
    type: "TSTypeParameterInstantiation",
    params,
  },
});

const exportedFunctionDeclarationReturningType = (typeAnnotation: unknown) => ({
  type: "ExportNamedDeclaration",
  declaration: {
    type: "FunctionDeclaration",
    id: identifier("loadUser"),
    params: [],
    returnType: tsTypeAnnotation(typeAnnotation),
    body: blockStatement(returnStatement(identifier("program"))),
  },
});

const typeAliasDeclaration = (typeAnnotation: unknown, name = "ProgramEffect") => ({
  type: "TSTypeAliasDeclaration",
  id: identifier(name),
  typeAnnotation,
});

const tsAsExpression = (expression: unknown, typeAnnotation: unknown) => ({
  type: "TSAsExpression",
  expression,
  typeAnnotation,
});

const tsTypeReference = (name: string) => ({
  type: "TSTypeReference",
  typeName: identifier(name),
});

const tsConstKeyword = () => ({
  type: "TSConstKeyword",
});

const tsStringKeyword = () => ({
  type: "TSStringKeyword",
});

const tsNumberKeyword = () => ({
  type: "TSNumberKeyword",
});

const tsBooleanKeyword = () => ({
  type: "TSBooleanKeyword",
});

const tsAnyKeyword = () => ({
  type: "TSAnyKeyword",
});

const tsUnknownKeyword = () => ({
  type: "TSUnknownKeyword",
});

const tsUnionType = (...types: unknown[]) => ({
  type: "TSUnionType",
  types,
});

const tsTypeAnnotation = (typeAnnotation: unknown) => ({
  type: "TSTypeAnnotation",
  typeAnnotation,
});

const typedIdentifier = (name: string, typeAnnotation: unknown) => ({
  ...identifier(name),
  typeAnnotation: tsTypeAnnotation(typeAnnotation),
});

const functionDeclarationWithParams = (...params: unknown[]) => ({
  type: "FunctionDeclaration",
  id: identifier("domainOperation"),
  params,
  body: blockStatement(returnStatement(identifier("value"))),
});

const namedFunctionDeclarationWithParams = (name: string, ...params: unknown[]) => ({
  type: "FunctionDeclaration",
  id: identifier(name),
  params,
  body: blockStatement(returnStatement(identifier("value"))),
});

const tsPropertySignature = (name: string, typeAnnotation: unknown) => ({
  type: "TSPropertySignature",
  key: identifier(name),
  typeAnnotation: tsTypeAnnotation(typeAnnotation),
});

const tsInterfaceDeclaration = (...members: unknown[]) => ({
  type: "TSInterfaceDeclaration",
  id: identifier("SessionLease"),
  body: {
    type: "TSInterfaceBody",
    body: members,
  },
});

const unaryExpression = (operator: string, argument: unknown) => ({
  type: "UnaryExpression",
  operator,
  argument,
  prefix: true,
});

const binaryExpression = (left: unknown, operator: string, right: unknown) => ({
  type: "BinaryExpression",
  left,
  operator,
  right,
});

const logicalExpression = (left: unknown, operator: string, right: unknown) => ({
  type: "LogicalExpression",
  left,
  operator,
  right,
});

const memberExpression = (object: string, property: string) => ({
  type: "MemberExpression",
  object: identifier(object),
  property: identifier(property),
  computed: false,
});

const stringLiteral = (value: string) => ({
  type: "Literal",
  value,
});

const newExpression = (callee: unknown, ...args: unknown[]) => ({
  type: "NewExpression",
  callee,
  arguments: args,
});

const effectServiceDefinition = (options: unknown) => callExpression(
  callExpression(
    callExpression(memberExpression("Effect", "Service"), identifier("UserService")),
  ),
  stringLiteral("UserService"),
  options,
);

const serviceClassDeclaration = (options: unknown) => ({
  type: "ClassDeclaration",
  id: identifier("UserService"),
  superClass: effectServiceDefinition(options),
  body: {
    type: "ClassBody",
    body: [],
  },
});

const throwStatement = (argument: unknown) => ({
  type: "ThrowStatement",
  argument,
});

const tryStatement = (...body: unknown[]) => ({
  type: "TryStatement",
  block: blockStatement(...body),
  handler: {
    type: "CatchClause",
    param: identifier("error"),
    body: blockStatement(),
  },
});

const yieldExpression = (argument: unknown, delegate = false) => ({
  type: "YieldExpression",
  argument,
  delegate,
});

const conditionalExpression = () => ({
  type: "ConditionalExpression",
  test: identifier("condition"),
  consequent: identifier("thenValue"),
  alternate: identifier("elseValue"),
});

const matchWhenCall = (condition: unknown, branch: unknown) => ({
  type: "CallExpression",
  callee: {
    type: "MemberExpression",
    object: identifier("Match"),
    property: identifier("when"),
    computed: false,
  },
  arguments: [condition, arrowCallback(branch)],
});

const matchOrElseCall = (branch: unknown) => ({
  type: "CallExpression",
  callee: {
    type: "MemberExpression",
    object: identifier("Match"),
    property: identifier("orElse"),
    computed: false,
  },
  arguments: [arrowCallback(branch)],
});

const forOfStatement = (body: unknown) => ({
  type: "ForOfStatement",
  left: identifier("item"),
  right: identifier("items"),
  body,
});

const assignmentExpression = (left: unknown, right: unknown) => ({
  type: "AssignmentExpression",
  operator: "=",
  left,
  right,
});

const updateExpression = (argument: unknown) => ({
  type: "UpdateExpression",
  operator: "++",
  argument,
  prefix: false,
});

describe("linteffect Oxlint plugin", () => {
  it("checks new error constructors but retains the same lexical handler input", () => {
    for (const major of [3, 4] as const) {
      const reference = identifier("value");
      const erased = { type: "NewExpression", callee: identifier("BoundaryFailure"), arguments: [stringLiteral("lost")] };
      const retained = { type: "NewExpression", callee: identifier("BoundaryFailure"), arguments: [objectLiteral(property("original", reference))] };
      for (const [construction, count] of [[erased, 1], [retained, 0]] as const) {
        const callback = arrowCallback(construction);
        const parameter = callback.params[0];
        const reports = runRule("no-error-cause-loss", "CallExpression", effectCall("mapError", identifier("task"), callback), {
          options: [{ effectVersion: major }],
          sourceCode: { getDeclaredVariables: () => [{ identifiers: [parameter], references: [{ identifier: reference, isWrite: () => false }] }] },
        });
        expect(reports).toHaveLength(count);
        if (count) expect(reports[0]?.node).toBe(erased);
      }
    }
  });
  describe("no-process-env-direct-read", () => {
    it("reports direct environment reads outside allowed paths", () => {
      const reports = runRule(
        "no-process-env-direct-read",
        "MemberExpression",
        processEnvRead("DATABASE_URL"),
      );

      expect(reports).toHaveLength(1);
      expect(reports[0]?.message).toContain("direct process.env reads");
    });

    it("reports terminal process.env reads in variable and destructuring initializers", () => {
      const directRead = processEnvRead();
      const directDeclaration = {
        type: "VariableDeclarator",
        id: identifier("environment"),
        init: directRead,
      };
      Object.assign(directRead, { parent: directDeclaration });

      const destructuredRead = processEnvRead();
      const destructuringDeclaration = {
        type: "VariableDeclarator",
        id: { type: "ObjectPattern", properties: [] },
        init: destructuredRead,
      };
      Object.assign(destructuredRead, { parent: destructuringDeclaration });

      const directReports = runRule(
        "no-process-env-direct-read",
        "MemberExpression",
        directRead,
      );
      const destructuringReports = runRule(
        "no-process-env-direct-read",
        "MemberExpression",
        destructuredRead,
      );

      expect(directReports).toHaveLength(1);
      expect(destructuringReports).toHaveLength(1);
    });

    it("reports process.env property reads once when both member nodes are visited", () => {
      const propertyRead = processEnvRead("DATABASE_URL") as any;
      Object.assign(propertyRead.object, { parent: propertyRead });

      const reports = runRuleSequence("no-process-env-direct-read", [
        { visitorName: "MemberExpression", node: propertyRead },
        { visitorName: "MemberExpression", node: propertyRead.object },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("allows direct environment reads in default boundary and config paths", () => {
      const paths = [
        "/repo/server/start.ts",
        "/repo/src/config/runtimeConfig.ts",
        "/repo/src/RuntimeConfigLayer.ts",
      ];

      for (const filename of paths) {
        const reports = runRule(
          "no-process-env-direct-read",
          "MemberExpression",
          processEnvRead("DATABASE_URL"),
          { filename },
        );

        expect(reports).toHaveLength(0);
      }
    });

    it("replaces default config paths with configured paths", () => {
      const reports = runRule(
        "no-process-env-direct-read",
        "MemberExpression",
        processEnvRead("DATABASE_URL"),
        {
          filename: "/repo/packages/env/read.ts",
          options: [{ configPaths: ["packages/env/**"] }],
        },
      );
      const defaultConfigReports = runRule(
        "no-process-env-direct-read",
        "MemberExpression",
        processEnvRead("DATABASE_URL"),
        {
          filename: "/repo/src/config/runtimeConfig.ts",
          options: [{ configPaths: ["packages/env/**"] }],
        },
      );

      expect(reports).toHaveLength(0);
      expect(defaultConfigReports).toHaveLength(1);
    });

    it("reports computed reads and ignores direct property assignment targets", () => {
      const computedReports = runRule(
        "no-process-env-direct-read",
        "MemberExpression",
        processEnvRead("DATABASE_URL", true),
      );
      const writeTarget = processEnvRead("DATABASE_URL");
      const assignment = assignmentExpression(writeTarget, { type: "Literal", value: "test" });
      Object.assign(writeTarget, { parent: assignment });
      const assignmentReports = runRule(
        "no-process-env-direct-read",
        "MemberExpression",
        writeTarget,
      );

      expect(computedReports).toHaveLength(1);
      expect(assignmentReports).toHaveLength(0);
    });

    it("ignores terminal process.env assignment targets", () => {
      const writeTarget = processEnvRead();
      const assignment = assignmentExpression(writeTarget, identifier("environment"));
      Object.assign(writeTarget, { parent: assignment });

      const reports = runRule(
        "no-process-env-direct-read",
        "MemberExpression",
        writeTarget,
      );

      expect(reports).toHaveLength(0);
    });
  });

  describe("no-node-platform-in-shared-code", () => {
    it("reports node:* imports from shared code and allows configured boundary paths", () => {
      const sharedReports = runRule(
        "no-node-platform-in-shared-code",
        "ImportDeclaration",
        importFrom("node:path"),
      );
      const serverReports = runRule(
        "no-node-platform-in-shared-code",
        "ImportDeclaration",
        importFrom("node:path"),
        { filename: "/repo/server/http.ts" },
      );

      expect(sharedReports).toHaveLength(1);
      expect(serverReports).toHaveLength(0);
    });

    it("reports bare Node built-ins but allows non-Node packages", () => {
      const builtInReports = runRule(
        "no-node-platform-in-shared-code",
        "ImportDeclaration",
        importFrom("fs"),
      );
      const packageReports = runRule(
        "no-node-platform-in-shared-code",
        "ImportDeclaration",
        importFrom("node-fetch"),
      );

      expect(builtInReports).toHaveLength(1);
      expect(packageReports).toHaveLength(0);
    });

    it("allows bare imports for built-ins that require the node: prefix", () => {
      const sources = ["sea", "sqlite", "test", "test/reporters"];

      for (const source of sources) {
        const reports = runRule(
          "no-node-platform-in-shared-code",
          "ImportDeclaration",
          importFrom(source),
        );

        expect(reports).toHaveLength(0);
      }
    });

    it("reports node: imports for prefix-only built-ins", () => {
      const sources = ["node:sea", "node:sqlite", "node:test", "node:test/reporters"];

      for (const source of sources) {
        const reports = runRule(
          "no-node-platform-in-shared-code",
          "ImportDeclaration",
          importFrom(source),
        );

        expect(reports).toHaveLength(1);
      }
    });

    it("allows node:* imports from src main entrypoints", () => {
      const reports = runRule(
        "no-node-platform-in-shared-code",
        "ImportDeclaration",
        importFrom("node:fs"),
        { filename: "/repo/src/main.ts" },
      );

      expect(reports).toHaveLength(0);
    });

    it("allows default single-star and nested globstar boundary paths", () => {
      const testReports = runRule(
        "no-node-platform-in-shared-code",
        "ImportDeclaration",
        importFrom("node:path"),
        { filename: "/repo/src/order.test.ts" },
      );
      const routeReports = runRule(
        "no-node-platform-in-shared-code",
        "ImportDeclaration",
        importFrom("node:path"),
        { filename: "/repo/app/api/orders/route.ts" },
      );

      expect(testReports).toHaveLength(0);
      expect(routeReports).toHaveLength(0);
    });

    it("replaces default boundary paths with custom configured paths", () => {
      const allPathsReports = runRule(
        "no-node-platform-in-shared-code",
        "ImportDeclaration",
        importFrom("node:path"),
        {
          filename: "/repo/src/domain/order.ts",
          options: [{ boundaryPaths: ["**"] }],
        },
      );
      const workerReports = runRule(
        "no-node-platform-in-shared-code",
        "ImportDeclaration",
        importFrom("node:path"),
        {
          filename: "/repo/workers/entry.ts",
          options: [{ boundaryPaths: ["workers/**"] }],
        },
      );
      const serverReports = runRule(
        "no-node-platform-in-shared-code",
        "ImportDeclaration",
        importFrom("node:path"),
        {
          filename: "/repo/server/http.ts",
          options: [{ boundaryPaths: ["workers/**"] }],
        },
      );

      expect(allPathsReports).toHaveLength(0);
      expect(workerReports).toHaveLength(0);
      expect(serverReports).toHaveLength(1);
    });
  });

  describe("no-date-now-in-effect", () => {
    it("reports Date.now inside supported Effect construction boundaries", () => {
      const reports = runRuleSequence("no-date-now-in-effect", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall("sync", arrowCallback(dateNowCall())),
        },
        {
          visitorName: "CallExpression",
          node: effectCall("gen", generatorCallback(blockStatement(expressionStatement(dateNowCall())))),
        },
        {
          visitorName: "CallExpression",
          node: effectCall("try", arrowCallback(dateNowCall())),
        },
        {
          visitorName: "CallExpression",
          node: effectCall("tryPromise", asyncArrowCallback(dateNowCall())),
        },
        {
          visitorName: "CallExpression",
          node: effectCall("fn", generatorCallback(blockStatement(expressionStatement(dateNowCall())))),
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(5);
      expect(reports[0]?.message).toContain("Clock");
    });

    it("reports a Date.now call site once across nested Effect boundaries", () => {
      const now = dateNowCall();
      const sync = effectCall("sync", arrowCallback(now));
      const gen = effectCall(
        "gen",
        generatorCallback(blockStatement(expressionStatement(sync))),
      );
      const reports = runRuleSequence("no-date-now-in-effect", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: gen },
        { visitorName: "CallExpression", node: sync },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("reports Date.now inside the curried Effect.fn callback form", () => {
      const curriedFn = callbackCall(
        effectCall("fn", { type: "Literal", value: "span" }),
        generatorCallback(blockStatement(expressionStatement(dateNowCall()))),
      );
      const reports = runRuleSequence("no-date-now-in-effect", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: curriedFn },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("reports candidates when the Effect import is declared later", () => {
      const reports = runRuleSequence("no-date-now-in-effect", [
        {
          visitorName: "CallExpression",
          node: effectCall("sync", arrowCallback(dateNowCall())),
        },
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("allows Date.now outside Effect construction boundaries", () => {
      const topLevelReports = runRuleSequence("no-date-now-in-effect", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: dateNowCall() },
        { visitorName: "Program:exit", node: {} },
      ]);
      const clockReports = runRuleSequence("no-date-now-in-effect", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: memberCall("Clock", "currentTime") },
        { visitorName: "Program:exit", node: {} },
      ]);
      const nonEffectReports = runRuleSequence("no-date-now-in-effect", [
        {
          visitorName: "CallExpression",
          node: effectCall("sync", arrowCallback(dateNowCall())),
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(topLevelReports).toHaveLength(0);
      expect(clockReports).toHaveLength(0);
      expect(nonEffectReports).toHaveLength(0);
    });
  });

  describe("no-json-parse-without-schema", () => {
    it("reports JSON.parse in Effect modules without a Schema import", () => {
      const reports = runRuleSequence("no-json-parse-without-schema", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: memberCall("JSON", "parse") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0]?.message).toContain("Schema.decodeUnknown");
    });

    it("allows JSON.parse when effect/Schema is imported", () => {
      const reports = runRuleSequence("no-json-parse-without-schema", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "ImportDeclaration", node: importFrom("effect/Schema") },
        { visitorName: "CallExpression", node: memberCall("JSON", "parse") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("allows JSON.parse when Schema is named-imported from effect", () => {
      const reports = runRuleSequence("no-json-parse-without-schema", [
        {
          visitorName: "ImportDeclaration",
          node: {
            ...importFrom("effect"),
            specifiers: [
              {
                type: "ImportSpecifier",
                imported: identifier("Schema"),
                local: identifier("Schema"),
              },
            ],
          },
        },
        { visitorName: "CallExpression", node: memberCall("JSON", "parse") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("uses final import state regardless of source order", () => {
      const lateEffectReports = runRuleSequence("no-json-parse-without-schema", [
        { visitorName: "CallExpression", node: memberCall("JSON", "parse") },
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ]);
      const lateSchemaReports = runRuleSequence("no-json-parse-without-schema", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: memberCall("JSON", "parse") },
        { visitorName: "ImportDeclaration", node: importFrom("effect/Schema") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(lateEffectReports).toHaveLength(1);
      expect(lateSchemaReports).toHaveLength(0);
    });

    it("allows non-JSON calls and JSON.parse in modules without Effect imports", () => {
      const nonJsonReports = runRuleSequence("no-json-parse-without-schema", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: memberCall("JSON", "stringify") },
        { visitorName: "Program:exit", node: {} },
      ]);

      const nonEffectReports = runRuleSequence("no-json-parse-without-schema", [
        { visitorName: "CallExpression", node: memberCall("JSON", "parse") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(nonJsonReports).toHaveLength(0);
      expect(nonEffectReports).toHaveLength(0);
    });
  });

  describe("no-node-fs-in-effect-code", () => {
    it("reports Node fs imports regardless of import order", () => {
      const reports = runRuleSequence("no-node-fs-in-effect-code", [
        { visitorName: "ImportDeclaration", node: importFrom("node:fs") },
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0]?.message).toContain("node:fs");

      const reverseReports = runRuleSequence("no-node-fs-in-effect-code", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "ImportDeclaration", node: importFrom("node:fs/promises") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reverseReports).toHaveLength(1);
      expect(reverseReports[0]?.message).toContain("Node fs imports");
    });

    it("reports each supported Node fs import source in Effect files", () => {
      for (const source of ["fs", "node:fs", "fs/promises", "node:fs/promises"]) {
        const reports = runRuleSequence("no-node-fs-in-effect-code", [
          { visitorName: "ImportDeclaration", node: importFrom(source) },
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "Program:exit", node: {} },
        ]);

        expect(reports).toHaveLength(1);
        expect(reports[0]?.message).toContain("Node fs imports");
      }
    });

    it("reports supported module-scope require calls", () => {
      for (const source of ["fs", "node:fs", "fs/promises", "node:fs/promises"]) {
        const reports = runRuleSequence("no-node-fs-in-effect-code", [
          { visitorName: "CallExpression", node: requireCall(source) },
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "Program:exit", node: {} },
        ]);

        expect(reports).toHaveLength(1);
        expect(reports[0]?.message).toContain(source);
      }
    });

    it("allows require calls inside function scope", () => {
      const reports = runRuleSequence("no-node-fs-in-effect-code", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "FunctionDeclaration", node: {} },
        { visitorName: "CallExpression", node: requireCall("node:fs") },
        { visitorName: "FunctionDeclaration:exit", node: {} },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("allows non-fs Node imports and files without Effect imports", () => {
      const pathReports = runRuleSequence("no-node-fs-in-effect-code", [
        { visitorName: "ImportDeclaration", node: importFrom("node:path") },
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(pathReports).toHaveLength(0);

      const nonEffectReports = runRuleSequence("no-node-fs-in-effect-code", [
        { visitorName: "ImportDeclaration", node: importFrom("node:fs") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(nonEffectReports).toHaveLength(0);
    });
  });

  describe("no-hidden-effect-execution", () => {
    it("reports direct Effect.run calls regardless of import order", () => {
      for (const method of ["runPromise", "runSync", "runFork"]) {
        const reports = runRuleSequence("no-hidden-effect-execution", [
          { visitorName: "CallExpression", node: effectCall(method, identifier("program")) },
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "Program:exit", node: {} },
        ]);

        expect(reports).toHaveLength(1);
        expect(reports[0]?.message).toContain("hidden Effect execution");
      }
    });

    it("allows Effect.run calls at default boundary paths and outside Effect modules", () => {
      for (const filename of ["/repo/bin/cli.ts", "/repo/server/entry.ts"]) {
        const reports = runRuleSequence("no-hidden-effect-execution", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node: effectCall("runPromise", identifier("program")) },
          { visitorName: "Program:exit", node: {} },
        ], { filename });

        expect(reports).toHaveLength(0);
      }

      const nonEffectReports = runRuleSequence("no-hidden-effect-execution", [
        { visitorName: "CallExpression", node: effectCall("runPromise", identifier("program")) },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(nonEffectReports).toHaveLength(0);
    });

    it("replaces default boundary paths with configured paths", () => {
      const configuredBoundaryReports = runRuleSequence("no-hidden-effect-execution", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: effectCall("runPromise", identifier("program")) },
        { visitorName: "Program:exit", node: {} },
      ], {
        filename: "/repo/workers/consumer.ts",
        options: [{ boundaryPaths: ["workers/**"] }],
      });
      const defaultBoundaryReports = runRuleSequence("no-hidden-effect-execution", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: effectCall("runPromise", identifier("program")) },
        { visitorName: "Program:exit", node: {} },
      ], {
        filename: "/repo/bin/cli.ts",
        options: [{ boundaryPaths: ["workers/**"] }],
      });

      expect(configuredBoundaryReports).toHaveLength(0);
      expect(defaultBoundaryReports).toHaveLength(1);
    });
  });

  describe("no-runpromise-in-non-async-test-body", () => {
    it("reports discarded direct Effect.runPromise calls in supported test callbacks", () => {
      for (const testFunction of ["it", "test", "specify", "bench"]) {
        const runPromise = effectCall("runPromise", identifier("program"));
        const reports = runRuleSequence("no-runpromise-in-non-async-test-body", [
          {
            visitorName: "CallExpression",
            node: testCall(testFunction, arrowCallback(blockStatement(expressionStatement(runPromise)))),
          },
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "Program:exit", node: {} },
        ], { filename: "/repo/tests/order-service.test.ts" });

        expect(reports).toHaveLength(1);
        expect(reports[0]?.node).toBe(runPromise);
      }
    });

    it("allows awaited, returned, and implicit-return Effect.runPromise calls", () => {
      const allowedCallbacks = [
        asyncArrowCallback(blockStatement(expressionStatement(awaitExpression(effectCall("runPromise", identifier("program")))))),
        arrowCallback(blockStatement(returnStatement(effectCall("runPromise", identifier("program"))))),
        arrowCallback(effectCall("runPromise", identifier("program"))),
      ];

      for (const callback of allowedCallbacks) {
        const reports = runRuleSequence("no-runpromise-in-non-async-test-body", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node: testCall("it", callback) },
          { visitorName: "Program:exit", node: {} },
        ], { filename: "/repo/tests/order-service.test.ts" });

        expect(reports).toHaveLength(0);
      }
    });

    it("ignores non-test paths, files without Effect, and unsupported wrappers", () => {
      const candidate = testCall(
        "it",
        arrowCallback(blockStatement(expressionStatement(effectCall("runPromise", identifier("program"))))),
      );
      const nonTestReports = runRuleSequence("no-runpromise-in-non-async-test-body", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: candidate },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/src/order-service.ts" });
      const nonEffectReports = runRuleSequence("no-runpromise-in-non-async-test-body", [
        { visitorName: "CallExpression", node: candidate },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/tests/order-service.test.ts" });
      const wrappedReports = runRuleSequence("no-runpromise-in-non-async-test-body", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: testCall("itEach", arrowCallback(blockStatement(expressionStatement(effectCall("runPromise", identifier("program")))))) },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/tests/order-service.test.ts" });

      expect(nonTestReports).toHaveLength(0);
      expect(nonEffectReports).toHaveLength(0);
      expect(wrappedReports).toHaveLength(0);
    });
  });

  describe("require-effect-flip-for-error-test", () => {
    it("reports direct runPromise rejection assertions in supported test callbacks", () => {
      const rejects = memberAccess(
        callExpression(identifier("expect"), effectCall("runPromise", identifier("program"))),
        "rejects",
      );
      const assertion = callExpression(memberAccess(rejects, "toMatchObject"), objectLiteral(
        property("_tag", { type: "Literal", value: "OrderNotFound" }),
      ));
      const reports = runRuleSequence("require-effect-flip-for-error-test", [
        {
          visitorName: "CallExpression",
          node: testCall("it", asyncArrowCallback(blockStatement(expressionStatement(awaitExpression(assertion))))),
        },
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/tests/order-service.test.ts" });

      expect(reports).toHaveLength(1);
      expect(reports[0]?.node).toBe(rejects);
      expect(reports[0]?.message).toContain("Effect.flip");
    });

    it("allows unrelated assertions and ignores out-of-scope files", () => {
      const effectResolves = callExpression(
        memberAccess(
          memberAccess(callExpression(identifier("expect"), effectCall("runPromise", identifier("program"))), "resolves"),
          "toEqual",
        ),
        identifier("value"),
      );
      const promiseRejects = callExpression(
        memberAccess(
          memberAccess(callExpression(identifier("expect"), identifier("promise")), "rejects"),
          "toThrow",
        ),
      );
      const effectRejects = memberAccess(
        callExpression(identifier("expect"), effectCall("runPromise", identifier("program"))),
        "rejects",
      );
      const candidate = testCall(
        "test",
        asyncArrowCallback(blockStatement(expressionStatement(awaitExpression(callExpression(memberAccess(effectRejects, "toThrow")))))),
      );

      const allowedReports = runRuleSequence("require-effect-flip-for-error-test", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: testCall("it", asyncArrowCallback(blockStatement(expressionStatement(awaitExpression(effectResolves))))) },
        { visitorName: "CallExpression", node: testCall("it", asyncArrowCallback(blockStatement(expressionStatement(awaitExpression(promiseRejects))))) },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/tests/order-service.test.ts" });
      const nonTestReports = runRuleSequence("require-effect-flip-for-error-test", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: candidate },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/src/order-service.ts" });
      const nonEffectReports = runRuleSequence("require-effect-flip-for-error-test", [
        { visitorName: "CallExpression", node: candidate },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/tests/order-service.test.ts" });

      expect(allowedReports).toHaveLength(0);
      expect(nonTestReports).toHaveLength(0);
      expect(nonEffectReports).toHaveLength(0);
    });
  });

  describe("no-test-mock-layer-when-default-available", () => {
    it("reports direct manual layers next to a service Default layer", () => {
      for (const method of ["succeed", "effect"]) {
        const manualLayer = callExpression(
          memberAccess(identifier("Layer"), method),
          identifier("FileSystem"),
          identifier("testFileSystem"),
        );
        const reports = runRuleSequence("no-test-mock-layer-when-default-available", [
          {
            visitorName: "CallExpression",
            node: callExpression(
              memberAccess(identifier("Layer"), "provide"),
              memberAccess(identifier("OrderService"), "Default"),
              manualLayer,
            ),
          },
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "Program:exit", node: {} },
        ], { filename: "/repo/tests/__tests__/order-service.ts" });

        expect(reports).toHaveLength(1);
        expect(reports[0]?.node).toBe(manualLayer);
      }
    });

    it("allows infrastructure layers, standalone mocks, source files, and non-Effect files", () => {
      const defaultLayer = memberAccess(identifier("OrderService"), "Default");
      const manualLayer = callExpression(
        memberAccess(identifier("Layer"), "succeed"),
        identifier("FileSystem"),
        identifier("testFileSystem"),
      );
      const infrastructureLayer = memberAccess(identifier("NodeContext"), "layer");
      const withInfrastructure = callExpression(
        memberAccess(identifier("Layer"), "provide"),
        defaultLayer,
        infrastructureLayer,
      );
      const withoutDefault = callExpression(
        memberAccess(identifier("Layer"), "provide"),
        manualLayer,
      );
      const candidate = callExpression(
        memberAccess(identifier("Layer"), "provide"),
        defaultLayer,
        manualLayer,
      );

      const allowedReports = runRuleSequence("no-test-mock-layer-when-default-available", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: withInfrastructure },
        { visitorName: "CallExpression", node: withoutDefault },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/tests/order-service.spec.ts" });
      const sourceReports = runRuleSequence("no-test-mock-layer-when-default-available", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: candidate },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/src/order-service.ts" });
      const nonEffectReports = runRuleSequence("no-test-mock-layer-when-default-available", [
        { visitorName: "CallExpression", node: candidate },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/tests/order-service.test.ts" });

      expect(allowedReports).toHaveLength(0);
      expect(sourceReports).toHaveLength(0);
      expect(nonEffectReports).toHaveLength(0);
    });
  });

  describe("no-new-date-in-domain-logic", () => {
    it("reports Date construction in Effect modules regardless of import order", () => {
      for (const date of [
        newExpression(identifier("Date")),
        newExpression(identifier("Date"), identifier("timestamp")),
      ]) {
        const reports = runRuleSequence("no-new-date-in-domain-logic", [
          { visitorName: "NewExpression", node: date },
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "Program:exit", node: {} },
        ]);

        expect(reports).toHaveLength(1);
        expect(reports[0]?.message).toContain("Clock");
      }
    });

    it("allows Date construction at default boundaries and outside Effect modules", () => {
      const boundaryReports = runRuleSequence("no-new-date-in-domain-logic", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "NewExpression", node: newExpression(identifier("Date")) },
        { visitorName: "Program:exit", node: {} },
      ], { filename: "/repo/server/entry.ts" });
      const nonEffectReports = runRuleSequence("no-new-date-in-domain-logic", [
        { visitorName: "NewExpression", node: newExpression(identifier("Date")) },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(boundaryReports).toHaveLength(0);
      expect(nonEffectReports).toHaveLength(0);
    });

    it("replaces default boundary paths and ignores other constructors", () => {
      const configuredBoundaryReports = runRuleSequence("no-new-date-in-domain-logic", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "NewExpression", node: newExpression(identifier("Date")) },
        { visitorName: "Program:exit", node: {} },
      ], {
        filename: "/repo/workers/consumer.ts",
        options: [{ boundaryPaths: ["workers/**"] }],
      });
      const replacedDefaultReports = runRuleSequence("no-new-date-in-domain-logic", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "NewExpression", node: newExpression(identifier("Date")) },
        { visitorName: "Program:exit", node: {} },
      ], {
        filename: "/repo/server/entry.ts",
        options: [{ boundaryPaths: ["workers/**"] }],
      });
      const dateTimeReports = runRuleSequence("no-new-date-in-domain-logic", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "NewExpression", node: newExpression(identifier("DateTime")) },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(configuredBoundaryReports).toHaveLength(0);
      expect(replacedDefaultReports).toHaveLength(1);
      expect(dateTimeReports).toHaveLength(0);
    });
  });

  describe("no-boundary-try-catch-without-effect-map", () => {
    it("reports raw try/catch blocks at default boundaries", () => {
      const reports = runRule(
        "no-boundary-try-catch-without-effect-map",
        "TryStatement",
        tryStatement(expressionStatement(identifier("startServer"))),
        { filename: "/repo/server/entry.ts" },
      );

      expect(reports).toHaveLength(1);
      expect(reports[0]?.message).toContain("map failures");
    });

    it("allows direct Effect mapping and execution calls in boundary catches", () => {
      for (const effect of [
        effectCall("tryPromise", arrowCallback(identifier("request"))),
        effectCall("mapError", identifier("program"), identifier("mapError")),
        effectCall("catchAll", identifier("program"), identifier("recover")),
        effectCall("runPromise", identifier("program")),
      ]) {
        const reports = runRule(
          "no-boundary-try-catch-without-effect-map",
          "TryStatement",
          tryStatement(expressionStatement(effect)),
          { filename: "/repo/server/entry.ts" },
        );

        expect(reports).toHaveLength(0);
      }
    });

    it("ignores shared modules and respects replacement boundary paths", () => {
      const sharedReports = runRule(
        "no-boundary-try-catch-without-effect-map",
        "TryStatement",
        tryStatement(expressionStatement(identifier("loadOrder"))),
      );
      const customBoundaryReports = runRule(
        "no-boundary-try-catch-without-effect-map",
        "TryStatement",
        tryStatement(expressionStatement(identifier("consumeMessage"))),
        {
          filename: "/repo/workers/consumer.ts",
          options: [{ boundaryPaths: ["workers/**"] }],
        },
      );
      const replacedDefaultReports = runRule(
        "no-boundary-try-catch-without-effect-map",
        "TryStatement",
        tryStatement(expressionStatement(identifier("startServer"))),
        {
          filename: "/repo/server/entry.ts",
          options: [{ boundaryPaths: ["workers/**"] }],
        },
      );

      expect(sharedReports).toHaveLength(0);
      expect(customBoundaryReports).toHaveLength(1);
      expect(replacedDefaultReports).toHaveLength(0);
    });
  });

  it("exports package metadata", () => {
    expect(plugin.meta?.name).toBe("linteffect");
  });

  it("catches React state hooks", () => {
    const reports = runRule("no-react-state", "CallExpression", {
      type: "CallExpression",
      callee: identifier("useState"),
    });

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid React state hooks");
  });

  it("allows unrelated calls for the React hook rule", () => {
    const reports = runRule("no-react-state", "CallExpression", {
      type: "CallExpression",
      callee: identifier("useAtomValue"),
    });

    expect(reports).toHaveLength(0);
  });

  it("catches imperative switch statements in Effect files", () => {
    const reports = runRuleSequence("no-switch-statement", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "SwitchStatement", node: { type: "SwitchStatement" } },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid imperative switch branching");
  });

  it("allows imperative switch statements outside Effect files", () => {
    const reports = runRule("no-switch-statement", "SwitchStatement", {
      type: "SwitchStatement",
    });

    expect(reports).toHaveLength(0);
  });

  it("catches imperative if statements in Effect files", () => {
    const reports = runRuleSequence("no-if-statement", [
      { visitorName: "ImportDeclaration", node: importFrom("@effect-atom/atom-react") },
      { visitorName: "IfStatement", node: { type: "IfStatement" } },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid imperative if branching");
  });

  it("allows imperative if statements outside Effect files", () => {
    const reports = runRule("no-if-statement", "IfStatement", {
      type: "IfStatement",
    });

    expect(reports).toHaveLength(0);
  });

  it("catches direct Effect.as wrappers", () => {
    const reports = runRule("no-effect-as", "CallExpression", memberCall("Effect", "as"));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.as");
  });

  it("catches Effect.Do", () => {
    const reports = runRule("no-effect-do", "MemberExpression", {
      type: "MemberExpression",
      object: identifier("Effect"),
      property: identifier("Do"),
      computed: false,
    });

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.Do");
  });

  it("catches Effect.bind", () => {
    const reports = runRule("no-effect-bind", "CallExpression", memberCall("Effect", "bind"));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.bind");
  });

  it("catches Runtime.runFork", () => {
    const reports = runRule(
      "no-runtime-runfork",
      "CallExpression",
      memberCall("Runtime", "runFork"),
    );

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Runtime.runFork");
  });

  it("catches Effect.async", () => {
    const reports = runRule("no-effect-async", "CallExpression", memberCall("Effect", "async"));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.async");
  });

  it("catches dynamic imports", () => {
    const reports = runRule("prevent-dynamic-imports", "ImportExpression", {
      type: "ImportExpression",
    });

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid dynamic imports");
  });

  it("catches deeply nested Effect calls in Effect files", () => {
    const reports = runRuleSequence("no-nested-effect-call", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("map", effectCall("flatMap", effectCall("succeed", identifier("value")))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid deeply nested Effect calls");
  });

  it("allows shallow nested Effect calls", () => {
    const reports = runRuleSequence("no-nested-effect-call", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("map", effectCall("succeed", identifier("value"))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect ladders assigned to const", () => {
    const reports = runRule("no-effect-ladder", "VariableDeclaration", variableDeclarationWithInit(
      effectCall("map", effectCall("flatMap", effectCall("succeed", identifier("value")))),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid nested Effect combinators");
  });

  it("catches Effect ladders returned directly", () => {
    const reports = runRule("no-effect-ladder", "ReturnStatement", returnStatement(
      effectCall("map", effectCall("flatMap", effectCall("succeed", identifier("value")))),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid nested Effect combinators");
  });

  it("allows shallow Effect assignments", () => {
    const reports = runRule("no-effect-ladder", "VariableDeclaration", variableDeclarationWithInit(
      effectCall("map", effectCall("succeed", identifier("value"))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches nested Effect.flatMap ladders assigned to const", () => {
    const reports = runRule("no-flatmap-ladder", "VariableDeclaration", variableDeclarationWithInit(
      effectCall(
        "flatMap",
        effectCall("flatMap", effectCall("succeed", identifier("value")), identifier("first")),
        identifier("second"),
      ),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid nested Effect.flatMap");
  });

  it("catches Effect.flatten over Effect.map returned directly", () => {
    const reports = runRule("no-flatmap-ladder", "ReturnStatement", returnStatement(
      effectCall(
        "flatten",
        effectCall("map", effectCall("succeed", identifier("value")), identifier("next")),
      ),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid map+flatten ladders");
  });

  it("allows shallow Effect.flatMap assignments", () => {
    const reports = runRule("no-flatmap-ladder", "VariableDeclaration", variableDeclarationWithInit(
      effectCall("flatMap", effectCall("succeed", identifier("value")), identifier("next")),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches nested pipe calls", () => {
    const reports = runRule("no-pipe-ladder", "CallExpression", pipeCall(
      identifier("value"),
      pipeCall(identifier("next"), identifier("finish")),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid nested pipe() chains");
  });

  it("catches nested method pipe chains", () => {
    const reports = runRule("no-pipe-ladder", "CallExpression", methodPipeCall(
      identifier("program"),
      methodPipeCall(identifier("inner"), identifier("step")),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid nested pipe() chains");
  });

  it("allows flat pipe calls", () => {
    const reports = runRule("no-pipe-ladder", "CallExpression", pipeCall(
      identifier("value"),
      identifier("first"),
      identifier("second"),
    ));

    expect(reports).toHaveLength(0);
  });

  it("allows flat pipe calls when AST nodes expose parent links", () => {
    const value = identifier("value") as { parent?: unknown };
    const node = pipeCall(value, identifier("first"));
    value.parent = node;

    const reports = runRule("no-pipe-ladder", "CallExpression", node);

    expect(reports).toHaveLength(0);
  });

  it("catches unary nested Effect call towers", () => {
    const reports = runRule("no-call-tower", "CallExpression", effectCall(
      "asVoid",
      effectCall("succeed", identifier("value")),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid nested Effect call towers");
  });

  it("catches nested Effect call towers in binary arguments", () => {
    const reports = runRule("no-call-tower", "CallExpression", effectCall(
      "zipRight",
      identifier("left"),
      effectCall("succeed", identifier("right")),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid nested Effect call towers");
  });

  it("allows flat Effect calls", () => {
    const reports = runRule("no-call-tower", "CallExpression", effectCall(
      "map",
      identifier("program"),
      identifier("next"),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.orElse around sequencing chains", () => {
    const reports = runRule("no-effect-orElse-ladder", "CallExpression", effectCall(
      "orElse",
      effectCall("flatMap", effectCall("succeed", identifier("value")), identifier("next")),
      identifier("fallback"),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.orElse around sequencing chains");
  });

  it("catches Effect.orElse when the first argument contains sequencing", () => {
    const reports = runRule("no-effect-orElse-ladder", "CallExpression", effectCall(
      "orElse",
      effectCall("map", effectCall("tap", identifier("program"), identifier("sideEffect"))),
      identifier("fallback"),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.orElse around sequencing chains");
  });

  it("allows Effect.orElse when only the fallback contains sequencing", () => {
    const reports = runRule("no-effect-orElse-ladder", "CallExpression", effectCall(
      "orElse",
      identifier("program"),
      effectCall("flatMap", effectCall("succeed", identifier("value")), identifier("next")),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches ternary expressions in Effect files", () => {
    const reports = runRuleSequence("no-ternary", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "ConditionalExpression", node: conditionalExpression() },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid ternary expressions");
  });

  it("allows ternary expressions outside Effect files", () => {
    const reports = runRule("no-ternary", "ConditionalExpression", conditionalExpression());

    expect(reports).toHaveLength(0);
  });

  it("catches return null in Effect files", () => {
    const reports = runRuleSequence("no-return-null", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "ReturnStatement", node: returnStatement(nullLiteral()) },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid returning null");
  });

  it("allows return null outside Effect files", () => {
    const reports = runRule("no-return-null", "ReturnStatement", returnStatement(nullLiteral()));

    expect(reports).toHaveLength(0);
  });

  it("allows non-null returns in Effect files", () => {
    const reports = runRuleSequence("no-return-null", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "ReturnStatement", node: returnStatement(identifier("value")) },
      { visitorName: "ReturnStatement", node: returnStatement(null) },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Option.as calls in Effect files", () => {
    const reports = runRuleSequence("no-option-as", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "CallExpression", node: memberCall("Option", "as") },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Option.as");
  });

  it("allows Option.as calls outside Effect files", () => {
    const reports = runRule("no-option-as", "CallExpression", memberCall("Option", "as"));

    expect(reports).toHaveLength(0);
  });

  it("allows unrelated Option calls in Effect files", () => {
    const reports = runRuleSequence("no-option-as", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "CallExpression", node: memberCall("Option", "map") },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.never in Effect files", () => {
    const reports = runRuleSequence("no-effect-never", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "MemberExpression",
        node: {
          type: "MemberExpression",
          object: identifier("Effect"),
          property: identifier("never"),
          computed: false,
        },
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.never");
  });

  it("allows Effect.never outside Effect files", () => {
    const reports = runRule("no-effect-never", "MemberExpression", {
      type: "MemberExpression",
      object: identifier("Effect"),
      property: identifier("never"),
      computed: false,
    });

    expect(reports).toHaveLength(0);
  });

  it("catches nested arrow IIFEs in Effect files", () => {
    const reports = runRuleSequence("no-arrow-ladder", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: arrowIife(
          arrowIife(identifier("value"), identifier("inner")),
          identifier("outer"),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid nested IIFEs");
  });

  it("allows nested arrow IIFEs outside Effect files", () => {
    const reports = runRule("no-arrow-ladder", "CallExpression", arrowIife(
      arrowIife(identifier("value"), identifier("inner")),
      identifier("outer"),
    ));

    expect(reports).toHaveLength(0);
  });

  it("allows single arrow IIFEs in Effect files", () => {
    const reports = runRuleSequence("no-arrow-ladder", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: arrowIife(identifier("value"), identifier("outer")),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Match.value branches inside object literals", () => {
    const reports = runRule("no-branch-in-object", "ObjectExpression", objectExpression(
      matchValuePipeCall(),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Match/Option/Either inside object literals");
  });

  it("catches Option.match branches inside object literals", () => {
    const reports = runRule("no-branch-in-object", "ObjectExpression", objectExpression(
      memberCall("Option", "match"),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Match/Option/Either inside object literals");
  });

  it("allows Match.value branches outside object literals", () => {
    const reports = runRule("no-branch-in-object", "CallExpression", matchValuePipeCall());

    expect(reports).toHaveLength(0);
  });

  it("catches arrow IIFE wrappers in Effect files", () => {
    const reports = runRuleSequence("no-iife-wrapper", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: arrowIife(identifier("value"), identifier("outer")),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid immediate invocation of inline functions");
  });

  it("catches function IIFE wrappers in Effect files", () => {
    const reports = runRuleSequence("no-iife-wrapper", [
      { visitorName: "ImportDeclaration", node: importFrom("effect/Option") },
      {
        visitorName: "CallExpression",
        node: functionIife(blockStatement(returnStatement(identifier("value"))), identifier("outer")),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid immediate invocation of inline functions");
  });

  it("allows IIFE wrappers outside Effect files", () => {
    const reports = runRule("no-iife-wrapper", "CallExpression", arrowIife(
      identifier("value"),
      identifier("outer"),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches returns in block-bodied arrow callbacks", () => {
    const reports = runRule("no-return-in-arrow", "CallExpression", callbackCall(
      identifier("map"),
      identifier("items"),
      arrowCallback(blockStatement(returnStatement(identifier("value")))),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid block-bodied arrow callbacks with returns");
  });

  it("allows expression-bodied arrow callbacks", () => {
    const reports = runRule("no-return-in-arrow", "CallExpression", callbackCall(
      identifier("map"),
      arrowCallback(identifier("value")),
    ));

    expect(reports).toHaveLength(0);
  });

  it("allows S.filter arrow callbacks with returns", () => {
    const reports = runRule("no-return-in-arrow", "CallExpression", callbackCall(
      {
        type: "MemberExpression",
        object: identifier("S"),
        property: identifier("filter"),
        computed: false,
      },
      arrowCallback(blockStatement(returnStatement(identifier("value")))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("allows Schema.filter arrow callbacks with returns", () => {
    const reports = runRule("no-return-in-arrow", "CallExpression", callbackCall(
      {
        type: "MemberExpression",
        object: identifier("Schema"),
        property: identifier("filter"),
        computed: false,
      },
      arrowCallback(blockStatement(returnStatement(identifier("value")))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches returns in inline function callbacks", () => {
    const reports = runRule("no-return-in-callback", "CallExpression", callbackCall(
      identifier("map"),
      identifier("items"),
      functionCallback(blockStatement(returnStatement(identifier("value")))),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid returns inside inline callbacks");
  });

  it("allows inline function callbacks without returns", () => {
    const reports = runRule("no-return-in-callback", "CallExpression", callbackCall(
      identifier("map"),
      functionCallback(blockStatement({
        type: "ExpressionStatement",
        expression: identifier("value"),
      })),
    ));

    expect(reports).toHaveLength(0);
  });

  it("allows generator callbacks with returns", () => {
    const reports = runRule("no-return-in-callback", "CallExpression", callbackCall(
      memberCall("Effect", "gen").callee,
      generatorCallback(blockStatement(returnStatement(identifier("value")))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.fn generator wrappers in Effect files", () => {
    const reports = runRuleSequence("no-effect-fn-generator", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("fn", generatorCallback(blockStatement(returnStatement(identifier("value"))))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.fn generator wrappers");
  });

  it("allows Effect.fn generator wrappers outside Effect files", () => {
    const reports = runRule("no-effect-fn-generator", "CallExpression", effectCall(
      "fn",
      generatorCallback(blockStatement(returnStatement(identifier("value")))),
    ));

    expect(reports).toHaveLength(0);
  });

  describe("no-console-in-effect-flow", () => {
    it("reports console calls in Effect construction after imports are known", () => {
      const reports = runRuleSequence("no-console-in-effect-flow", [
        {
          visitorName: "CallExpression",
          node: effectCall(
            "sync",
            arrowCallback(blockStatement(expressionStatement(memberCall("console", "error")))),
          ),
        },
        { visitorName: "CallExpression", node: effectCall(
          "gen",
          generatorCallback(blockStatement(expressionStatement(memberCall("console", "warn")))),
        ) },
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(2);
      expect(reports[0].message).toContain("Effect.log*");
    });

    it("reports console calls in Effect.Service implementations", () => {
      const reports = runRuleSequence("no-console-in-effect-flow", [
        {
          visitorName: "ClassDeclaration",
          node: serviceClassDeclaration(objectLiteral(
            property("effect", effectCall(
              "gen",
              generatorCallback(blockStatement(expressionStatement(memberCall("console", "error")))),
            )),
          )),
        },
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("Effect.log*");
    });

    it("allows top-level console calls and non-Effect modules", () => {
      const topLevelReports = runRuleSequence("no-console-in-effect-flow", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: memberCall("console", "error") },
        { visitorName: "Program:exit", node: {} },
      ]);
      const nonEffectReports = runRuleSequence("no-console-in-effect-flow", [
        {
          visitorName: "CallExpression",
          node: effectCall(
            "tryPromise",
            arrowCallback(blockStatement(expressionStatement(memberCall("console", "error")))),
          ),
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(topLevelReports).toHaveLength(0);
      expect(nonEffectReports).toHaveLength(0);
    });
  });

  describe("no-effect-log-without-structured-context", () => {
    it("reports static error logs in direct error handlers", () => {
      const reports = runRuleSequence("no-effect-log-without-structured-context", [
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchAll",
            identifier("program"),
            arrowCallback(effectCall("logError", stringLiteral("save failed"))),
          ),
        },
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("structured context");
    });

    it("reports static warning logs in every supported error handler", () => {
      const reports = runRuleSequence("no-effect-log-without-structured-context", [
        ...["catchTag", "catchTags", "tapError"].map((operator) => ({
          visitorName: "CallExpression",
          node: effectCall(
            operator,
            identifier("program"),
            arrowCallback(effectCall("logWarning", { type: "TemplateLiteral", expressions: [], quasis: [] })),
          ),
        })),
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(3);
    });

    it("reports static error logs in Effect.Service implementations", () => {
      const reports = runRuleSequence("no-effect-log-without-structured-context", [
        {
          visitorName: "ClassDeclaration",
          node: serviceClassDeclaration(objectLiteral(
            property("effect", effectCall(
              "gen",
              generatorCallback(blockStatement(expressionStatement(effectCall(
                "logError",
                stringLiteral("service failed"),
              )))),
            )),
          )),
        },
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("allows structured logs and unrelated Effect logging", () => {
      const reports = runRuleSequence("no-effect-log-without-structured-context", [
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchAll",
            identifier("program"),
            arrowCallback(effectCall("logError", stringLiteral("save failed"), objectLiteral(
              property("requestId", identifier("requestId")),
            ))),
          ),
        },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchTag",
            identifier("program"),
            arrowCallback(effectCall("logWarning", stringLiteral("save failed"), identifier("error"))),
          ),
        },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "tapError",
            identifier("program"),
            arrowCallback(blockStatement(
              expressionStatement(effectCall("annotateLogs", objectLiteral(
                property("requestId", identifier("requestId")),
              ))),
              expressionStatement(effectCall("logError", stringLiteral("save failed"))),
            )),
          ),
        },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchTags",
            identifier("program"),
            arrowCallback(effectCall("logInfo", stringLiteral("save failed"))),
          ),
        },
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "Program:exit", node: {} },
      ]);
      const nonEffectReports = runRuleSequence("no-effect-log-without-structured-context", [
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchAll",
            identifier("program"),
            arrowCallback(effectCall("logError", stringLiteral("save failed"))),
          ),
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(0);
      expect(nonEffectReports).toHaveLength(0);
    });
  });

  describe("require-span-on-public-service-method", () => {
    it("reports exported functions and arrows with explicit Effect return types", () => {
      const reports = runRuleSequence("require-span-on-public-service-method", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ExportNamedDeclaration",
          node: exportedFunctionDeclarationReturningType(effectEffectTypeReference(
            identifier("User"),
            identifier("LoadError"),
            identifier("never"),
          )),
        },
        {
          visitorName: "ExportNamedDeclaration",
          node: {
            type: "ExportNamedDeclaration",
            declaration: {
              type: "VariableDeclaration",
              declarations: [{
                type: "VariableDeclarator",
                id: identifier("loadUsers"),
                init: {
                  ...arrowCallback(effectCall("succeed", identifier("users"))),
                  returnType: tsTypeAnnotation(effectEffectTypeReference(
                    identifier("Users"),
                    identifier("LoadError"),
                    identifier("never"),
                  )),
                },
              }],
            },
          },
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(2);
      expect(reports[0].message).toContain("Effect.withSpan");
    });

    it("allows direct and piped Effect spans on explicit public operations", () => {
      const reports = runRuleSequence("require-span-on-public-service-method", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ExportNamedDeclaration",
          node: {
            type: "ExportNamedDeclaration",
            declaration: {
              ...functionDeclarationReturning(effectCall(
                "withSpan",
                effectCall("succeed", identifier("user")),
                stringLiteral("user.load"),
              )),
              returnType: tsTypeAnnotation(effectEffectTypeReference(
                identifier("User"),
                identifier("LoadError"),
                identifier("never"),
              )),
            },
          },
        },
        {
          visitorName: "ExportNamedDeclaration",
          node: {
            type: "ExportNamedDeclaration",
            declaration: {
              type: "VariableDeclaration",
              declarations: [{
                type: "VariableDeclarator",
                id: identifier("loadUsers"),
                init: {
                  ...arrowCallback(methodPipeCall(
                    effectCall("succeed", identifier("users")),
                    effectCall("withSpan", stringLiteral("users.load")),
                  )),
                  returnType: tsTypeAnnotation(effectEffectTypeReference(
                    identifier("Users"),
                    identifier("LoadError"),
                    identifier("never"),
                  )),
                },
              }],
            },
          },
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("allows untyped and non-Effect public functions", () => {
      const reports = runRuleSequence("require-span-on-public-service-method", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ExportNamedDeclaration",
          node: {
            type: "ExportNamedDeclaration",
            declaration: functionDeclarationReturning(effectCall("succeed", identifier("user"))),
          },
        },
        {
          visitorName: "ExportNamedDeclaration",
          node: exportedFunctionDeclarationReturningType(typeReference("Domain", "User")),
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("reports unspanned Effect.Service methods and allows span-wrapped methods", () => {
      const reports = runRuleSequence("require-span-on-public-service-method", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ClassDeclaration",
          node: serviceClassDeclaration(objectLiteral(
            property("effect", effectCall(
              "gen",
              generatorCallback(blockStatement(returnStatement(objectLiteral(
                property("loadUser", arrowCallback(effectCall("succeed", identifier("user")))),
                property("saveUser", arrowCallback(methodPipeCall(
                  effectCall("succeed", identifier("user")),
                  effectCall("withSpan", stringLiteral("user.save")),
                ))),
              )))),
            )),
          )),
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("Effect.withSpan");
    });

    it("reports exported function values typed through their variable declaration", () => {
      const reports = runRuleSequence("require-span-on-public-service-method", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ExportNamedDeclaration",
          node: {
            type: "ExportNamedDeclaration",
            declaration: {
              type: "VariableDeclaration",
              declarations: [{
                type: "VariableDeclarator",
                id: {
                  ...identifier("loadUser"),
                  typeAnnotation: tsTypeAnnotation({
                    type: "TSFunctionType",
                    params: [],
                    returnType: tsTypeAnnotation(effectEffectTypeReference(
                      identifier("User"),
                      identifier("LoadError"),
                      identifier("never"),
                    )),
                  }),
                },
                init: arrowCallback(effectCall("succeed", identifier("user"))),
              }],
            },
          },
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("reports an operation when any Effect return path lacks a direct span", () => {
      const reports = runRuleSequence("require-span-on-public-service-method", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ExportNamedDeclaration",
          node: {
            type: "ExportNamedDeclaration",
            declaration: {
              ...functionDeclarationReturning(effectCall(
                "withSpan",
                effectCall("succeed", identifier("user")),
                stringLiteral("user.load"),
              )),
              returnType: tsTypeAnnotation(effectEffectTypeReference(
                identifier("User"),
                identifier("LoadError"),
                identifier("never"),
              )),
              body: blockStatement(
                returnStatement(effectCall(
                  "withSpan",
                  effectCall("succeed", identifier("user")),
                  stringLiteral("user.load"),
                )),
                returnStatement(effectCall("succeed", identifier("fallbackUser"))),
              ),
            },
          },
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("ignores helper objects returned from nested functions in service implementations", () => {
      const reports = runRuleSequence("require-span-on-public-service-method", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ClassDeclaration",
          node: serviceClassDeclaration(objectLiteral(
            property("effect", effectCall(
              "gen",
              generatorCallback(blockStatement(
                {
                  type: "FunctionDeclaration",
                  id: identifier("makeHelper"),
                  params: [],
                  body: blockStatement(returnStatement(objectLiteral(
                    property("helper", arrowCallback(effectCall("succeed", identifier("helper")))),
                  ))),
                },
                returnStatement(objectLiteral(
                  property("loadUser", arrowCallback(effectCall("succeed", identifier("user")))),
                )),
              )),
            )),
          )),
        },
        { visitorName: "Program:exit", node: {} },
      ]);

      expect(reports).toHaveLength(1);
    });
  });

  it("catches console calls inside Effect.sync in Effect files", () => {
    const reports = runRuleSequence("no-effect-sync-console", [
      { visitorName: "ImportDeclaration", node: importFrom("@effect-atom/atom-react") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "sync",
          arrowCallback(blockStatement(expressionStatement(memberCall("console", "log")))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid console.* inside Effect.sync");
  });

  it("allows Effect.sync without console calls in Effect files", () => {
    const reports = runRuleSequence("no-effect-sync-console", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "sync",
          arrowCallback(blockStatement(returnStatement(identifier("value")))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("allows console calls outside Effect.sync", () => {
    const reports = runRuleSequence("no-effect-sync-console", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "CallExpression", node: memberCall("console", "log") },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches nested Effect.gen inside Effect.gen generator bodies", () => {
    const reports = runRuleSequence("no-nested-effect-gen", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(expressionStatement(effectCall("gen", identifier("inner"))))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid nested Effect.gen");
  });

  it("allows a single Effect.gen generator body", () => {
    const reports = runRuleSequence("no-nested-effect-gen", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(returnStatement(identifier("value")))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("allows nested Effect.gen outside Effect files", () => {
    const reports = runRule("no-nested-effect-gen", "CallExpression", effectCall(
      "gen",
      generatorCallback(blockStatement(expressionStatement(effectCall("gen", identifier("inner"))))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches true Match branches returning Effect.void in Effect files", () => {
    const reports = runRuleSequence("no-match-void-branch", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: matchWhenCall(booleanLiteral(true), {
          type: "MemberExpression",
          object: identifier("Effect"),
          property: identifier("void"),
          computed: false,
        }),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid void Match branches");
  });

  it("catches Match.orElse branches returning Effect.void in Effect files", () => {
    const reports = runRuleSequence("no-match-void-branch", [
      { visitorName: "ImportDeclaration", node: importFrom("@effect-atom/atom-react") },
      {
        visitorName: "CallExpression",
        node: matchOrElseCall({
          type: "MemberExpression",
          object: identifier("Effect"),
          property: identifier("void"),
          computed: false,
        }),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid void Match branches");
  });

  it("allows void Match branches outside Effect files", () => {
    const reports = runRule("no-match-void-branch", "CallExpression", matchWhenCall(
      booleanLiteral(true),
      {
        type: "MemberExpression",
        object: identifier("Effect"),
        property: identifier("void"),
        computed: false,
      },
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches sequencing Effect calls inside Match.value branches", () => {
    const reports = runRule("no-match-effect-branch", "CallExpression", methodPipeCall(
      {
        type: "CallExpression",
        callee: {
          type: "MemberExpression",
          object: identifier("Match"),
          property: identifier("value"),
          computed: false,
        },
        arguments: [identifier("value")],
      },
      matchWhenCall(identifier("condition"), effectCall(
        "flatMap",
        effectCall("succeed", identifier("value")),
        identifier("next"),
      )),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid multi-step sequencing inside Match branches");
  });

  it("catches sequencing Effect calls inside Option.match branches", () => {
    const reports = runRule("no-match-effect-branch", "CallExpression", {
      type: "CallExpression",
      callee: {
        type: "MemberExpression",
        object: identifier("Option"),
        property: identifier("match"),
        computed: false,
      },
      arguments: [
        identifier("option"),
        objectExpression(effectCall("map", effectCall("succeed", identifier("value")))),
      ],
    });

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid multi-step sequencing inside Option.match branches");
  });

  it("allows simple Effect values inside Match.value branches", () => {
    const reports = runRule("no-match-effect-branch", "CallExpression", methodPipeCall(
      {
        type: "CallExpression",
        callee: {
          type: "MemberExpression",
          object: identifier("Match"),
          property: identifier("value"),
          computed: false,
        },
        arguments: [identifier("value")],
      },
      matchWhenCall(identifier("condition"), effectCall("succeed", identifier("value"))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.sync wrappers around non-console calls in Effect files", () => {
    const reports = runRuleSequence("warn-effect-sync-wrapper", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("sync", arrowCallback(memberCall("Date", "now"))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.sync around side effects");
  });

  it("allows Effect.sync wrappers around console calls for the warning rule", () => {
    const reports = runRuleSequence("warn-effect-sync-wrapper", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("sync", arrowCallback(memberCall("console", "log"))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("allows block-bodied Effect.sync callbacks for the warning rule", () => {
    const reports = runRuleSequence("warn-effect-sync-wrapper", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "sync",
          arrowCallback(blockStatement(expressionStatement(memberCall("Date", "now")))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.as wrappers around side effects", () => {
    const reports = runRule("no-effect-side-effect-wrapper", "CallExpression", effectCall(
      "as",
      memberCall("console", "log"),
      identifier("done"),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.as for side effects");
  });

  it("catches Effect.zipRight wrappers around side effects", () => {
    const reports = runRule("no-effect-side-effect-wrapper", "CallExpression", effectCall(
      "zipRight",
      memberCall("Atom", "set"),
      effectCall("succeed", identifier("done")),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.zipRight for side effects");
  });

  it("allows Effect.as without side-effect operands for the side-effect wrapper rule", () => {
    const reports = runRule("no-effect-side-effect-wrapper", "CallExpression", effectCall(
      "as",
      effectCall("succeed", identifier("value")),
      identifier("done"),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.all concurrency 1 side-effect sequencing", () => {
    const reports = runRule("no-effect-all-step-sequencing", "CallExpression", effectCall(
      "all",
      arrayExpression(memberCall("Ref", "set")),
      {
        type: "ObjectExpression",
        properties: [property("concurrency", numericLiteral(1))],
      },
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.all for sequential side-effect steps");
  });

  it("catches Effect.all side-effect sequencing discarded with Effect.asVoid", () => {
    const reports = runRule("no-effect-all-step-sequencing", "CallExpression", methodPipeCall(
      effectCall("all", arrayExpression(memberCall("Fiber", "interrupt"))),
      {
        type: "MemberExpression",
        object: identifier("Effect"),
        property: identifier("asVoid"),
        computed: false,
      },
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.all for sequential side-effect steps");
  });

  it("allows Effect.all concurrency 1 without side-effect sequencing", () => {
    const reports = runRule("no-effect-all-step-sequencing", "CallExpression", effectCall(
      "all",
      arrayExpression(effectCall("succeed", identifier("value"))),
      {
        type: "ObjectExpression",
        properties: [property("concurrency", numericLiteral(1))],
      },
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches try/catch statements", () => {
    const reports = runRule("no-try-catch", "TryStatement", {
      type: "TryStatement",
      block: blockStatement(expressionStatement(identifier("work"))),
      handler: {
        type: "CatchClause",
        param: identifier("error"),
        body: blockStatement(expressionStatement(identifier("recover"))),
      },
      finalizer: null,
    });

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid try/catch in Effect files");
  });

  it("catches const pipe aliases around Effect calls", () => {
    const reports = runRule("no-effect-wrapper-alias", "VariableDeclaration", variableDeclarationWithInit(
      pipeCall(effectCall("succeed", identifier("value")), identifier("next")),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect wrapper aliases");
  });

  it("allows direct const Effect values for wrapper alias rule", () => {
    const reports = runRule("no-effect-wrapper-alias", "VariableDeclaration", variableDeclarationWithInit(
      effectCall("gen", generatorCallback(blockStatement(returnStatement(identifier("value"))))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches arrow aliases returning Effect calls", () => {
    const reports = runRule("no-effect-wrapper-alias", "VariableDeclaration", variableDeclarationWithInit(
      arrowCallback(effectCall("succeed", identifier("value"))),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect wrapper aliases");
  });

  it("catches function aliases returning Effect calls", () => {
    const reports = runRule("no-effect-wrapper-alias", "FunctionDeclaration", functionDeclarationReturning(
      effectCall("succeed", identifier("value")),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect wrapper aliases");
  });

  it("allows const aliases that return domain values", () => {
    const reports = runRule("no-effect-wrapper-alias", "VariableDeclaration", variableDeclarationWithInit(
      arrowCallback(identifier("value")),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches manual Effect channel type references", () => {
    const reports = runRule("no-manual-effect-channels", "TSTypeReference", typeReference(
      "Effect",
      "Effect",
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid manual Effect channel tuples");
  });

  it("catches manual Layer channel type references", () => {
    const reports = runRule("no-manual-effect-channels", "TSTypeReference", typeReference(
      "Layer",
      "Layer",
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid manual Effect channel tuples");
  });

  it("allows unrelated type references for manual channel rule", () => {
    const reports = runRule("no-manual-effect-channels", "TSTypeReference", typeReference(
      "Option",
      "Option",
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches catchAll after wrapGraphqlCall in Effect files", () => {
    const reports = runRuleSequence("no-wrapgraphql-catchall", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: pipeCall(
          {
            type: "CallExpression",
            callee: identifier("wrapGraphqlCall"),
            arguments: [identifier("request")],
          },
          effectCall("catchAll", identifier("handler")),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid catchAll after wrapGraphqlCall");
  });

  it("catches catchAll after applyResponse in Effect files", () => {
    const reports = runRuleSequence("no-wrapgraphql-catchall", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: pipeCall(
          identifier("program"),
          effectCall("flatMap", identifier("applyResponse")),
          effectCall("catchAll", identifier("handler")),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid catchAll after wrapGraphqlCall");
  });

  it("allows catchAll without GraphQL wrapper context", () => {
    const reports = runRuleSequence("no-wrapgraphql-catchall", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: pipeCall(identifier("program"), effectCall("catchAll", identifier("handler"))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Match.value pipelines used as render-time statements in Effect files", () => {
    const reports = runRuleSequence("no-render-side-effects", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ExpressionStatement",
        node: expressionStatement(methodPipeCall(
          {
            type: "CallExpression",
            callee: {
              type: "MemberExpression",
              object: identifier("Match"),
              property: identifier("value"),
              computed: false,
            },
            arguments: [identifier("condition")],
          },
          matchWhenCall(identifier("condition"), effectCall("succeed", identifier("value"))),
        )),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Match.value(...).pipe(...) as a statement");
  });

  it("allows Match.value pipelines used as expressions for render side effect rule", () => {
    const reports = runRuleSequence("no-render-side-effects", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: methodPipeCall(
          {
            type: "CallExpression",
            callee: {
              type: "MemberExpression",
              object: identifier("Match"),
              property: identifier("value"),
              computed: false,
            },
            arguments: [identifier("condition")],
          },
          matchWhenCall(identifier("condition"), identifier("value")),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Atom operations wrapped in Effect.sync", () => {
    const reports = runRuleSequence("no-atom-registry-effect-sync", [
      { visitorName: "ImportDeclaration", node: importFrom("@effect-atom/atom-react") },
      {
        visitorName: "CallExpression",
        node: effectCall("sync", arrowCallback(blockStatement(expressionStatement(
          callExpression({
            type: "MemberExpression",
            object: identifier("Atom"),
            property: identifier("set"),
            computed: false,
          }, identifier("atom"), identifier("value")),
        )))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("do not wrap Atom/atomRegistry ops in Effect.sync");
  });

  it("catches atomRegistry operations wrapped in Effect.sync", () => {
    const reports = runRuleSequence("no-atom-registry-effect-sync", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("sync", arrowCallback(callExpression({
          type: "MemberExpression",
          object: identifier("atomRegistry"),
          property: identifier("get"),
          computed: false,
        }, identifier("atom")))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("do not wrap Atom/atomRegistry ops in Effect.sync");
  });

  it("allows unrelated Effect.sync callbacks for atom registry rule", () => {
    const reports = runRuleSequence("no-atom-registry-effect-sync", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("sync", arrowCallback(callExpression(identifier("readLocalValue")))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Atom.family reads from collection atoms", () => {
    const reports = runRule("no-family-collection-read", "CallExpression", callExpression(
      {
        type: "MemberExpression",
        object: identifier("Atom"),
        property: identifier("family"),
        computed: false,
      },
      arrowCallback(callExpression(identifier("get"), identifier("UsersCollectionAtom"))),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("Keyed projection atom reads collection atom");
  });

  it("catches Atom.family reads through Atom.get", () => {
    const reports = runRule("no-family-collection-read", "CallExpression", callExpression(
      {
        type: "MemberExpression",
        object: identifier("Atom"),
        property: identifier("family"),
        computed: false,
      },
      arrowCallback(callExpression({
        type: "MemberExpression",
        object: identifier("Atom"),
        property: identifier("get"),
        computed: false,
      }, identifier("SearchResultsAtom"))),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("Keyed projection atom reads collection atom");
  });

  it("allows Atom.family reads from keyed source atoms", () => {
    const reports = runRule("no-family-collection-read", "CallExpression", callExpression(
      {
        type: "MemberExpression",
        object: identifier("Atom"),
        property: identifier("family"),
        computed: false,
      },
      arrowCallback(callExpression(identifier("get"), identifier("UserByKeyAtom"))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches inline runtime Effect.provide calls inside runtime pipe chains", () => {
    const reports = runRuleSequence("no-inline-runtime-provide", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: methodPipeCall(
          identifier("SomeRuntime"),
          effectCall("provide", identifier("SomeRuntimeLive")),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("do not inline runtime provisioning");
  });

  it("allows Effect.provide pipe calls with explicit program arguments", () => {
    const reports = runRuleSequence("no-inline-runtime-provide", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: methodPipeCall(
          identifier("SomeRuntime"),
          effectCall("provide", identifier("SomeRuntimeLive"), identifier("program")),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Ref.update object spread state patches", () => {
    const reports = runRule("no-naked-object-state-update", "CallExpression", callExpression(
      {
        type: "MemberExpression",
        object: identifier("Ref"),
        property: identifier("update"),
        computed: false,
      },
      identifier("stateRef"),
      arrowCallback(objectLiteral(
        spreadElement(identifier("state")),
        property("count", identifier("count")),
      )),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid naked JS state patching");
  });

  it("catches Object.assign state rebuild shortcuts", () => {
    const reports = runRule("no-naked-object-state-update", "CallExpression", callExpression(
      {
        type: "MemberExpression",
        object: identifier("Object"),
        property: identifier("assign"),
        computed: false,
      },
      objectLiteral(),
      identifier("state"),
      identifier("patch"),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid naked JS state patching");
  });

  it("allows Ref.update without object spread state patches", () => {
    const reports = runRule("no-naked-object-state-update", "CallExpression", callExpression(
      {
        type: "MemberExpression",
        object: identifier("Ref"),
        property: identifier("update"),
        computed: false,
      },
      identifier("stateRef"),
      arrowCallback(objectLiteral(property("count", identifier("count")))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.succeed around variables in Effect files", () => {
    const reports = runRuleSequence("no-effect-succeed-variable", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("succeed", identifier("value")),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.succeed(variable)");
  });

  it("allows Effect.succeed around literals, object values, arrays, calls, and conditionals", () => {
    const visits = [
      objectLiteral(property("value", identifier("value"))),
      arrayLiteral(identifier("value")),
      callExpression(identifier("makeValue")),
      conditionalExpr(identifier("flag"), identifier("yes"), identifier("no")),
      numericLiteral(1),
    ].map((argument) => ({
      visitorName: "CallExpression",
      node: effectCall("succeed", argument),
    }));

    const reports = runRuleSequence("no-effect-succeed-variable", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      ...visits,
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.Effect references inside type aliases", () => {
    const reports = runRuleSequence("no-effect-type-alias", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "TSTypeAliasDeclaration",
        node: typeAliasDeclaration(typeReference("Effect", "Effect")),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.Effect type aliases");
  });

  it("allows Effect.Effect type references outside type aliases for the alias rule", () => {
    const reports = runRuleSequence("no-effect-type-alias", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "TSTypeReference",
        node: typeReference("Effect", "Effect"),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches model overlay as assertions in Effect files", () => {
    const reports = runRuleSequence("no-model-overlay-cast", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "VariableDeclaration",
        node: variableDeclarationWithInit(tsAsExpression(
          identifier("decoded"),
          tsTypeReference("DecodedModel"),
        )),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid `as` assertions on decoded model flow");
  });

  it("allows as const assertions for model overlay cast rule", () => {
    const reports = runRuleSequence("no-model-overlay-cast", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "VariableDeclaration",
        node: variableDeclarationWithInit(tsAsExpression(
          objectLiteral(property("tag", stringLiteral("ok"))),
          tsConstKeyword(),
        )),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches unknown boolean coercion helpers paired with Match.orElse null", () => {
    const reports = runRuleSequence("no-unknown-boolean-coercion-helper", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "BinaryExpression",
        node: binaryExpression(
          unaryExpression("typeof", identifier("value")),
          "===",
          stringLiteral("boolean"),
        ),
      },
      {
        visitorName: "CallExpression",
        node: matchOrElseCall(nullLiteral()),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid local unknown-to-boolean coercion helpers");
  });

  it("allows typeof boolean checks without Match.orElse null", () => {
    const reports = runRuleSequence("no-unknown-boolean-coercion-helper", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "BinaryExpression",
        node: binaryExpression(
          unaryExpression("typeof", identifier("value")),
          "===",
          stringLiteral("boolean"),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches nullish coalesce inside Option.fromNullable", () => {
    const reports = runRuleSequence("no-fromnullable-nullish-coalesce", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: callExpression(
          {
            type: "MemberExpression",
            object: identifier("Option"),
            property: identifier("fromNullable"),
            computed: false,
          },
          logicalExpression(identifier("value"), "??", nullLiteral()),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid nullish re-wrap inside Option.fromNullable");
  });

  it("allows direct Option.fromNullable sources", () => {
    const reports = runRuleSequence("no-fromnullable-nullish-coalesce", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: callExpression(
          {
            type: "MemberExpression",
            object: identifier("Option"),
            property: identifier("fromNullable"),
            computed: false,
          },
          identifier("value"),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches repeated Option boolean normalization", () => {
    const reports = runRuleSequence("no-option-boolean-normalization", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: callExpression(
          {
            type: "MemberExpression",
            object: identifier("Option"),
            property: identifier("match"),
            computed: false,
          },
          identifier("input"),
          objectLiteral(
            property("onSome", arrowCallback(binaryExpression(identifier("value"), "===", booleanLiteral(true)))),
            property("onNone", arrowCallback(booleanLiteral(false))),
          ),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid repeated Option boolean normalization");
  });

  it("allows Option.match branches that do not normalize booleans", () => {
    const reports = runRuleSequence("no-option-boolean-normalization", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: callExpression(
          {
            type: "MemberExpression",
            object: identifier("Option"),
            property: identifier("match"),
            computed: false,
          },
          identifier("input"),
          objectLiteral(
            property("onSome", arrowCallback(identifier("value"))),
            property("onNone", arrowCallback(booleanLiteral(false))),
          ),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.succeed string sentinel returns", () => {
    const reports = runRule("no-string-sentinel-return", "CallExpression", effectCall(
      "succeed",
      stringLiteral("done"),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid returning string tokens");
  });

  it("allows Effect.succeed non-string values for string sentinel return rule", () => {
    const reports = runRule("no-string-sentinel-return", "CallExpression", effectCall(
      "succeed",
      objectLiteral(property("status", stringLiteral("done"))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches string status constants", () => {
    const reports = runRule("no-string-sentinel-const", "VariableDeclaration", variableDeclarationWithInit(
      stringLiteral("loading"),
    ));

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid string status constants");
  });

  it("allows non-string constants for string sentinel const rule", () => {
    const reports = runRule("no-string-sentinel-const", "VariableDeclaration", variableDeclarationWithInit(
      objectLiteral(property("status", stringLiteral("loading"))),
    ));

    expect(reports).toHaveLength(0);
  });

  it("catches raw primitive aliases for domain IDs", () => {
    const reports = runRuleSequence("no-raw-domain-id-alias", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "TSTypeAliasDeclaration",
        node: typeAliasDeclaration(tsStringKeyword(), "UserId"),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid raw primitive domain ID aliases");
  });

  it("uses domain paths instead of imports, including empty and Windows path cases", () => {
    const alias = { visitorName: "TSTypeAliasDeclaration", node: typeAliasDeclaration(tsStringKeyword(), "UserId") };
    const withLateImport = [alias, { visitorName: "ImportDeclaration", node: importFrom("effect") }];
    const rule = "no-raw-domain-id-alias";
    expect(runRuleSequence(rule, [alias])).toHaveLength(0);
    expect(runRuleSequence(rule, withLateImport)).toHaveLength(1);
    expect(runRuleSequence(rule, withLateImport, { options: [{ domainPaths: [] }] })).toHaveLength(0);
    expect(runRuleSequence(rule, [alias], {
      filename: "C:\\src\\domain\\order.ts", options: [{ domainPaths: ["src/domain/**/*.ts"] }],
    })).toHaveLength(1);
    expect(runRuleSequence("no-new-date-in-domain-logic", [
      { visitorName: "NewExpression", node: newExpression(identifier("Date")) },
    ], { options: [{ domainPaths: ["**/domain/**"], boundaryPaths: ["**/domain/order.ts"] }] })).toHaveLength(0);
  });

  it("allows non-ID primitive aliases for the domain ID alias rule", () => {
    const reports = runRuleSequence("no-raw-domain-id-alias", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "TSTypeAliasDeclaration",
        node: typeAliasDeclaration(tsStringKeyword(), "StatusLabel"),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches boolean domain flags in function parameters", () => {
    const reports = runRuleSequence("no-boolean-domain-flag", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: functionDeclarationWithParams(
          typedIdentifier("invoiceId", tsStringKeyword()),
          typedIdentifier("shouldNotifyCustomer", tsBooleanKeyword()),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid boolean behavior flags");
  });

  it("allows neutral boolean parameters for the domain flag rule", () => {
    const reports = runRuleSequence("no-boolean-domain-flag", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: functionDeclarationWithParams(typedIdentifier("enabled", tsBooleanKeyword())),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches magic domain string comparisons", () => {
    const reports = runRuleSequence("no-magic-domain-string", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "BinaryExpression",
        node: binaryExpression(
          {
            type: "MemberExpression",
            object: identifier("order"),
            property: identifier("status"),
            computed: false,
          },
          "===",
          stringLiteral("approved"),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid magic domain string comparisons");
  });

  it("allows non-string comparisons for the magic domain string rule", () => {
    const reports = runRuleSequence("no-magic-domain-string", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "BinaryExpression",
        node: binaryExpression(identifier("count"), "===", {
          type: "Literal",
          value: 1,
        }),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches primitive-heavy domain function parameters", () => {
    const reports = runRuleSequence("no-raw-domain-primitive-params", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: functionDeclarationWithParams(
          typedIdentifier("fromAccountId", tsStringKeyword()),
          typedIdentifier("toAccountId", tsStringKeyword()),
          typedIdentifier("transferAmount", tsNumberKeyword()),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid primitive-heavy domain parameters");
  });

  it("allows domain functions with fewer primitive parameters", () => {
    const reports = runRuleSequence("no-raw-domain-primitive-params", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: functionDeclarationWithParams(
          typedIdentifier("accountId", tsStringKeyword()),
          typedIdentifier("amount", tsNumberKeyword()),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches raw time fields in domain interfaces", () => {
    const reports = runRuleSequence("no-raw-time-domain-field", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "TSInterfaceDeclaration",
        node: tsInterfaceDeclaration(
          tsPropertySignature("expiresAt", tsNumberKeyword()),
          tsPropertySignature("renewedAt", tsTypeReference("Date")),
        ),
      },
    ]);

    expect(reports).toHaveLength(2);
    expect(reports[0].message).toContain("avoid raw time fields");
  });

  it("allows non-time primitive fields for the raw time field rule", () => {
    const reports = runRuleSequence("no-raw-time-domain-field", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "TSInterfaceDeclaration",
        node: tsInterfaceDeclaration(tsPropertySignature("retryCount", tsNumberKeyword())),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches overloaded options parameters", () => {
    const reports = runRuleSequence("no-overloaded-options-object", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: functionDeclarationWithParams(typedIdentifier("opts", tsAnyKeyword())),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid overloaded options objects");
  });

  it("allows unknown config parameters for schema decoding", () => {
    const reports = runRuleSequence("no-overloaded-options-object", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: functionDeclarationWithParams(typedIdentifier("config", tsUnknownKeyword())),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches complex domain logic embedded in boolean expressions", () => {
    const reports = runRuleSequence("no-domain-logic-in-conditional", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "LogicalExpression",
        node: logicalExpression(
          logicalExpression(
            binaryExpression(memberExpression("order", "total"), ">", numericLiteral(100)),
            "&&",
            binaryExpression(memberExpression("order", "customerTier"), "===", stringLiteral("premium")),
          ),
          "&&",
          binaryExpression(identifier("currency"), "!==", stringLiteral("test")),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid embedding domain logic in conditionals");
  });

  it("allows simple boolean expressions for the domain conditional rule", () => {
    const reports = runRuleSequence("no-domain-logic-in-conditional", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "LogicalExpression",
        node: logicalExpression(
          binaryExpression(identifier("count"), ">", numericLiteral(0)),
          "&&",
          identifier("enabled"),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches implicit state machines made from boolean flags", () => {
    const reports = runRuleSequence("no-implicit-state-machine-object", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "LogicalExpression",
        node: logicalExpression(
          memberExpression("order", "cancelled"),
          "&&",
          memberExpression("order", "shipped"),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid implicit state machines");
  });

  it("allows unrelated logical expressions for the state machine rule", () => {
    const reports = runRuleSequence("no-implicit-state-machine-object", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "LogicalExpression",
        node: logicalExpression(identifier("left"), "&&", identifier("right")),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches ad hoc string domain failures", () => {
    const reports = runRuleSequence("no-adhoc-domain-error", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("fail", stringLiteral("not allowed")),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid ad hoc domain errors");
  });

  it("catches thrown Error string domain failures", () => {
    const reports = runRuleSequence("no-adhoc-domain-error", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ThrowStatement",
        node: throwStatement(newExpression(identifier("Error"), stringLiteral("not allowed"))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid ad hoc domain errors");
  });

  it("allows structured domain failures", () => {
    const reports = runRuleSequence("no-adhoc-domain-error", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("fail", newExpression(identifier("TransferRejectedError"))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches admin/public meaning encoded only in function names with raw IDs", () => {
    const reports = runRuleSequence("no-domain-meaning-by-folder-only", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: namedFunctionDeclarationWithParams(
          "deleteUserFromAdminPanel",
          typedIdentifier("id", tsStringKeyword()),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid domain meaning by folder or context naming");
  });

  it("allows contextual function names when IDs are branded", () => {
    const reports = runRuleSequence("no-domain-meaning-by-folder-only", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: namedFunctionDeclarationWithParams(
          "deleteUserFromAdminPanel",
          typedIdentifier("id", tsTypeReference("UserId")),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches yield without star inside Effect.gen", () => {
    const reports = runRuleSequence("no-yield-without-star-in-effect-gen", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(expressionStatement(yieldExpression(effectCall("succeed", identifier("value")))))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("use yield* inside Effect.gen");
  });

  it("allows yield star inside Effect.gen", () => {
    const reports = runRuleSequence("no-yield-without-star-in-effect-gen", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(expressionStatement(yieldExpression(effectCall("succeed", identifier("value")), true)))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches repeated piped yields inside Effect.gen", () => {
    const reports = runRuleSequence("no-piped-yield-in-gen", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(
            expressionStatement(yieldExpression(
              methodPipeCall(identifier("loadUser"), effectCall("retry", identifier("policy"))),
              true,
            )),
            expressionStatement(yieldExpression(
              methodPipeCall(identifier("saveUser"), effectCall("timeout", stringLiteral("5 seconds"))),
              true,
            )),
          )),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid repeated piped yields inside Effect.gen");
  });

  it("allows a single piped yield inside Effect.gen", () => {
    const reports = runRuleSequence("no-piped-yield-in-gen", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(
            expressionStatement(yieldExpression(
              methodPipeCall(identifier("loadUser"), effectCall("retry", identifier("policy"))),
              true,
            )),
          )),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.gen used only to map a yielded value", () => {
    const reports = runRuleSequence("no-gen-for-mapping", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(
            {
              type: "VariableDeclaration",
              kind: "const",
              declarations: [
                {
                  type: "VariableDeclarator",
                  id: identifier("user"),
                  init: yieldExpression(callExpression(identifier("getUser"), identifier("id")), true),
                },
              ],
            },
            returnStatement(callExpression(memberExpression("User", "toDto"), identifier("user"))),
          )),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.gen for simple mapping");
  });

  it("allows Effect.gen with workflow branching", () => {
    const reports = runRuleSequence("no-gen-for-mapping", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(
            {
              type: "IfStatement",
              test: identifier("enabled"),
              consequent: blockStatement(returnStatement(yieldExpression(effectCall("succeed", identifier("value")), true))),
              alternate: null,
            },
            returnStatement(yieldExpression(effectCall("succeed", identifier("fallback")), true)),
          )),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches long sequencing pipelines that should become Effect.gen", () => {
    const reports = runRuleSequence("prefer-gen-for-workflow", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: methodPipeCall(
          effectCall("succeed", identifier("value")),
          effectCall("flatMap", identifier("loadUser")),
          effectCall("andThen", identifier("saveUser")),
          effectCall("tap", identifier("auditUser")),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("prefer Effect.gen for workflow sequencing");
  });

  it("allows behavior-only pipelines for the workflow preference rule", () => {
    const reports = runRuleSequence("prefer-gen-for-workflow", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: methodPipeCall(
          effectCall("succeed", identifier("value")),
          effectCall("retry", identifier("policy")),
          effectCall("timeout", stringLiteral("5 seconds")),
          effectCall("withSpan", stringLiteral("loadUser")),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches large anonymous flow expressions", () => {
    const reports = runRuleSequence("no-large-anonymous-flow", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: flowCall(
          identifier("withImage"),
          identifier("withPrice"),
          identifier("withAvailability"),
          identifier("withPromotions"),
          identifier("toCard"),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid large anonymous flow");
  });

  it("allows short named flow expressions", () => {
    const reports = runRuleSequence("no-large-anonymous-flow", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: flowCall(
          identifier("withImage"),
          identifier("toCard"),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect work inside flow expressions", () => {
    const reports = runRuleSequence("no-effect-in-flow", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: flowCall(
          identifier("toCard"),
          effectCall("map", identifier("decorate")),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect work inside flow");
  });

  it("allows pure functions inside flow expressions", () => {
    const reports = runRuleSequence("no-effect-in-flow", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: flowCall(
          identifier("withImage"),
          identifier("withPrice"),
          identifier("toCard"),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches non-trivial flow expressions passed inline as callbacks", () => {
    const reports = runRuleSequence("prefer-named-flow", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "map",
          identifier("loadVehicle"),
          flowCall(
            identifier("withImage"),
            identifier("withPrice"),
            identifier("toCard"),
          ),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("prefer named flow");
  });

  it("allows named or tiny flow expressions for callback use", () => {
    const reports = runRuleSequence("prefer-named-flow", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "map",
          identifier("loadVehicle"),
          flowCall(identifier("toCard")),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches static behavior decorators around existing effects", () => {
    const reports = runRuleSequence("prefer-pipe-for-behavior", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("retry", effectCall("succeed", identifier("value")), identifier("policy")),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("prefer .pipe() for behavior decoration");
  });

  it("allows already-piped behavior decorators", () => {
    const reports = runRuleSequence("prefer-pipe-for-behavior", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: methodPipeCall(
          effectCall("succeed", identifier("value")),
          effectCall("retry", identifier("policy")),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches repeated decorated yields inside Effect.gen", () => {
    const reports = runRuleSequence("prefer-decorated-effect-before-gen", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(
            expressionStatement(yieldExpression(
              methodPipeCall(identifier("loadUser"), effectCall("retry", identifier("policy"))),
              true,
            )),
            expressionStatement(yieldExpression(
              methodPipeCall(identifier("saveUser"), effectCall("withSpan", stringLiteral("saveUser"))),
              true,
            )),
          )),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("extract decorated effects before Effect.gen");
  });

  it("allows a single decorated yield inside Effect.gen", () => {
    const reports = runRuleSequence("prefer-decorated-effect-before-gen", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(
            expressionStatement(yieldExpression(
              methodPipeCall(identifier("loadUser"), effectCall("retry", identifier("policy"))),
              true,
            )),
          )),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches workflow sequencing buried inside behavior pipes", () => {
    const reports = runRuleSequence("no-workflow-in-behavior-pipe", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: methodPipeCall(
          effectCall("succeed", identifier("value")),
          effectCall("retry", identifier("policy")),
          effectCall("flatMap", identifier("loadUser")),
          effectCall("andThen", identifier("saveUser")),
          effectCall("timeout", stringLiteral("5 seconds")),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid workflow sequencing inside behavior pipes");
  });

  it("allows behavior-only decoration pipes", () => {
    const reports = runRuleSequence("no-workflow-in-behavior-pipe", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: methodPipeCall(
          effectCall("succeed", identifier("value")),
          effectCall("retry", identifier("policy")),
          effectCall("timeout", stringLiteral("5 seconds")),
          effectCall("withSpan", stringLiteral("loadUser")),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches functions that mix three style pillars", () => {
    const reports = runRuleSequence("no-mixed-pillar-function", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: functionDeclarationReturning(objectLiteral(
          property("workflow", effectCall("gen", generatorCallback(blockStatement(returnStatement(identifier("value")))))),
          property("shape", flowCall(identifier("toDto"), identifier("withLabel"), identifier("toCard"))),
          property("layer", memberCall("Layer", "mergeAll")),
        )),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid mixing Effect style pillars");
  });

  it("allows functions with one primary style pillar", () => {
    const reports = runRuleSequence("no-mixed-pillar-function", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: functionDeclarationReturning(effectCall("gen", generatorCallback(blockStatement(returnStatement(identifier("value")))))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches clever nested Effect expressions", () => {
    const reports = runRuleSequence("no-clever-effect-expression", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: pipeCall(
          effectCall(
            "map",
            effectCall("gen", generatorCallback(blockStatement(returnStatement(identifier("value"))))),
            flowCall(identifier("toDto"), identifier("withLabel"), identifier("toCard")),
          ),
          arrowIife(callExpression(identifier("decorate"), identifier("value")), identifier("value")),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid clever Effect expressions");
  });

  it("allows shallow single-pillar expressions", () => {
    const reports = runRuleSequence("no-clever-effect-expression", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("map", identifier("program"), identifier("toDto")),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches oversized anonymous concepts", () => {
    const reports = runRuleSequence("prefer-extracted-concept", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "map",
          identifier("program"),
          arrowCallback(blockStatement(
            variableDeclarationWithInit(callExpression(identifier("normalize"), identifier("value"))),
            expressionStatement(callExpression(identifier("decorate"), identifier("value"))),
            returnStatement(callExpression(identifier("toDto"), identifier("value"))),
          )),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("prefer extracting named concepts");
  });

  it("allows small anonymous callbacks", () => {
    const reports = runRuleSequence("prefer-extracted-concept", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("map", identifier("program"), arrowCallback(callExpression(identifier("toDto"), identifier("value")))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Context.Tag service definitions", () => {
    const reports = runRuleSequence("prefer-effect-service", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: memberCall("Context", "Tag"),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("prefer Effect.Service");
  });

  it("allows Effect.Service definitions for the service preference rule", () => {
    const reports = runRuleSequence("prefer-effect-service", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectServiceDefinition(objectLiteral(property("accessors", booleanLiteral(true)))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Layer.provide inside Effect.Service definitions", () => {
    const reports = runRuleSequence("no-layer-provide-in-service-definition", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ClassDeclaration",
        node: serviceClassDeclaration(objectLiteral(
          property("accessors", booleanLiteral(true)),
          property("effect", effectCall(
            "gen",
            generatorCallback(blockStatement(returnStatement(memberCall("Layer", "provide")))),
          )),
        )),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("do not call Layer.provide inside Effect.Service");
  });

  it("allows Layer.provide outside Effect.Service definitions", () => {
    const reports = runRuleSequence("no-layer-provide-in-service-definition", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: memberCall("Layer", "provide"),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.Service definitions without accessors", () => {
    const reports = runRuleSequence("require-service-accessors", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ClassDeclaration",
        node: serviceClassDeclaration(objectLiteral(
          property("effect", effectCall("gen", generatorCallback(blockStatement(returnStatement(objectLiteral()))))),
        )),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("set accessors: true");
  });

  it("allows Effect.Service definitions with accessors enabled", () => {
    const reports = runRuleSequence("require-service-accessors", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ClassDeclaration",
        node: serviceClassDeclaration(objectLiteral(
          property("accessors", booleanLiteral(true)),
          property("effect", effectCall("gen", generatorCallback(blockStatement(returnStatement(objectLiteral()))))),
        )),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.Service definitions that yield services without dependencies", () => {
    const reports = runRuleSequence("require-service-dependencies", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ClassDeclaration",
        node: serviceClassDeclaration(objectLiteral(
          property("accessors", booleanLiteral(true)),
          property("effect", effectCall("gen", generatorCallback(blockStatement(
            variableDeclarationWithInit(yieldExpression(identifier("DatabaseService"), true)),
            returnStatement(objectLiteral()),
          )))),
        )),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("declare service dependencies");
  });

  it("allows Effect.Service definitions that declare yielded dependencies", () => {
    const reports = runRuleSequence("require-service-dependencies", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ClassDeclaration",
        node: serviceClassDeclaration(objectLiteral(
          property("accessors", booleanLiteral(true)),
          property("dependencies", arrayLiteral(memberExpression("DatabaseService", "Default"))),
          property("effect", effectCall("gen", generatorCallback(blockStatement(
            variableDeclarationWithInit(yieldExpression(identifier("DatabaseService"), true)),
            returnStatement(objectLiteral()),
          )))),
        )),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches namespace imports from Effect packages", () => {
    const reports = runRule(
      "no-namespace-effect-import",
      "ImportDeclaration",
      namespaceImportFrom("effect", "Effect"),
    );

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid namespace imports from Effect packages");
  });

  it("allows named imports from Effect packages", () => {
    const reports = runRule("no-namespace-effect-import", "ImportDeclaration", {
      ...importFrom("effect"),
      specifiers: [
        {
          type: "ImportSpecifier",
          imported: identifier("Effect"),
          local: identifier("Effect"),
        },
      ],
    });

    expect(reports).toHaveLength(0);
  });

  it("catches exported manual service object literals", () => {
    const reports = runRuleSequence("no-manual-service-object-export", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ExportNamedDeclaration",
        node: {
          type: "ExportNamedDeclaration",
          declaration: {
            type: "VariableDeclaration",
            declarations: [
              variableDeclaratorWithInit(
                "UserService",
                objectLiteral(property("load", arrowCallbackWithParams([], effectCall("succeed", identifier("id"))))),
              ),
            ],
          },
        },
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid exported manual service objects");
  });

  it("allows exported Effect.Service classes for the manual service object rule", () => {
    const reports = runRuleSequence("no-manual-service-object-export", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ExportNamedDeclaration",
        node: {
          type: "ExportNamedDeclaration",
          declaration: serviceClassDeclaration(objectLiteral(property("accessors", booleanLiteral(true)))),
        },
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Layer composition inside request handlers", () => {
    const reports = runRuleSequence("no-layer-merge-in-request-handler", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: {
          ...functionDeclarationReturning(memberCall("Layer", "mergeAll")),
          id: identifier("userRouteHandler"),
        },
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Layer composition inside request handlers");
  });

  it("allows Layer composition in dedicated layer builders", () => {
    const reports = runRuleSequence("no-layer-merge-in-request-handler", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "FunctionDeclaration",
        node: {
          ...functionDeclarationReturning(memberCall("Layer", "mergeAll")),
          id: identifier("buildApplicationLayer"),
        },
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches nested Layer.provide call towers", () => {
    const reports = runRuleSequence("prefer-layer-pipe", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: callExpression(
          memberExpression("Layer", "provide"),
          callExpression(memberExpression("Layer", "provide"), identifier("BaseLayer"), identifier("DatabaseLive")),
          identifier("HttpLive"),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("prefer Layer.pipe");
  });

  it("allows method pipe Layer provisioning", () => {
    const reports = runRuleSequence("prefer-layer-pipe", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: methodPipeCall(identifier("BaseLayer"), callExpression(memberExpression("Layer", "provide"), identifier("DatabaseLive"))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches inline Effect.provide inside Effect.gen programs", () => {
    const reports = runRuleSequence("no-inline-layer-provide-in-program", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(returnStatement(
            effectCall("provide", identifier("program"), identifier("AppLayer")),
          ))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid inline layer provisioning inside programs");
  });

  it("allows boundary Effect.provide calls outside program bodies", () => {
    const reports = runRuleSequence("no-inline-layer-provide-in-program", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("provide", identifier("program"), identifier("AppLayer")),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches long Layer.merge chains", () => {
    const reports = runRuleSequence("prefer-layer-mergeall-for-infrastructure", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: callExpression(
          memberExpression("Layer", "merge"),
          callExpression(memberExpression("Layer", "merge"), identifier("DatabaseLive"), identifier("CacheLive")),
          identifier("HttpLive"),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("prefer Layer.mergeAll");
  });

  it("allows Layer.mergeAll for grouped infrastructure", () => {
    const reports = runRuleSequence("prefer-layer-mergeall-for-infrastructure", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: callExpression(
          memberExpression("Layer", "mergeAll"),
          identifier("DatabaseLive"),
          identifier("CacheLive"),
          identifier("HttpLive"),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches scattered service layer provisioning constants", () => {
    const reports = runRuleSequence("no-service-layer-scatter", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "VariableDeclaration",
        node: {
          type: "VariableDeclaration",
          declarations: [
            variableDeclaratorWithInit(
              "DatabaseLayer",
              callExpression(memberExpression("Layer", "provide"), identifier("DatabaseBase"), identifier("ConfigLive")),
            ),
          ],
        },
      },
      {
        visitorName: "VariableDeclaration",
        node: {
          type: "VariableDeclaration",
          declarations: [
            variableDeclaratorWithInit(
              "CacheLayer",
              callExpression(memberExpression("Layer", "provide"), identifier("CacheBase"), identifier("ConfigLive")),
            ),
          ],
        },
      },
      {
        visitorName: "VariableDeclaration",
        node: {
          type: "VariableDeclaration",
          declarations: [
            variableDeclaratorWithInit(
              "HttpLayer",
              effectCall("provide", identifier("HttpBase"), identifier("ConfigLive")),
            ),
          ],
        },
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("group service layers by concern");
  });

  it("allows one grouped infrastructure layer constant", () => {
    const reports = runRuleSequence("no-service-layer-scatter", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "VariableDeclaration",
        node: {
          type: "VariableDeclaration",
          declarations: [
            variableDeclaratorWithInit(
              "InfrastructureLive",
              callExpression(
                memberExpression("Layer", "mergeAll"),
                identifier("DatabaseLive"),
                identifier("CacheLive"),
                identifier("HttpLive"),
              ),
            ),
          ],
        },
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.Service methods that return Promise", () => {
    const reports = runRuleSequence("no-service-method-returning-promise", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ClassDeclaration",
        node: serviceClassDeclaration(objectLiteral(
          property("accessors", booleanLiteral(true)),
          property(
            "effect",
            effectCall(
              "gen",
              generatorCallback(blockStatement(returnStatement(objectLiteral(
                property("load", arrowCallbackWithParams(
                  [],
                  callExpression(memberExpression("Promise", "resolve"), identifier("id")),
                )),
              )))),
            ),
          ),
        )),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("return Effect from service methods");
  });

  it("allows Effect.Service methods that return Effect", () => {
    const reports = runRuleSequence("no-service-method-returning-promise", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ClassDeclaration",
        node: serviceClassDeclaration(objectLiteral(
          property("accessors", booleanLiteral(true)),
          property(
            "effect",
            effectCall(
              "gen",
              generatorCallback(blockStatement(returnStatement(objectLiteral(
                property("load", arrowCallbackWithParams([], effectCall("succeed", identifier("id")))),
              )))),
            ),
          ),
        )),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches async callbacks passed to Effect combinators", () => {
    const reports = runRuleSequence("no-async-effect-combinator-callback", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("map", effectCall("succeed", identifier("value")), asyncArrowCallback(identifier("value"))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid async callbacks in Effect combinators");
  });

  it("allows synchronous callbacks passed to Effect combinators", () => {
    const reports = runRuleSequence("no-async-effect-combinator-callback", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("map", effectCall("succeed", identifier("value")), arrowCallback(identifier("value"))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.run calls outside runtime boundaries", () => {
    const reports = runRuleSequence("no-run-effect-outside-boundary", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("runPromise", identifier("program")),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid running Effects outside runtime boundaries");
  });

  it("allows non-run Effect calls for the boundary rule", () => {
    const reports = runRuleSequence("no-run-effect-outside-boundary", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("succeed", identifier("program")),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches throw statements inside Effect.gen", () => {
    const reports = runRuleSequence("no-throw-in-effect-logic", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(throwStatement(newExpression(identifier("Error"), stringLiteral("boom"))))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid throw inside Effect logic");
  });

  it("allows Effect.gen without throw statements", () => {
    const reports = runRuleSequence("no-throw-in-effect-logic", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(returnStatement(yieldExpression(effectCall("succeed", numericLiteral(1)), true)))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.orDie outside boundaries", () => {
    const reports = runRuleSequence("no-or-die-outside-boundary", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("orDie", identifier("program")),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.orDie outside runtime boundaries");
  });

  it("allows non-orDie Effect calls for the orDie boundary rule", () => {
    const reports = runRuleSequence("no-or-die-outside-boundary", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("catchAll", arrowCallback(effectCall("fail", objectLiteral(property("tag", stringLiteral("DomainError")))))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches swallowed catchAll handlers", () => {
    const reports = runRuleSequence("no-swallowed-catch-all", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("catchAll", arrowCallback(effectCall("succeed", objectLiteral(property("fallback", booleanLiteral(true)))))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid swallowing errors in catchAll");
  });

  it("allows catchAll handlers that re-fail structured errors", () => {
    const reports = runRuleSequence("no-swallowed-catch-all", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("catchAll", arrowCallback(effectCall("fail", objectLiteral(property("tag", stringLiteral("DomainError")))))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  describe("error modeling error preservation", () => {
    it("catches Effect.fail(error.message)", () => {
      const reports = runRuleSequence("no-effect-fail-error-message", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall("fail", memberAccess(identifier("error"), "message")),
        },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("preserve structured errors instead of strings");
    });

    it("catches string concatenation from error.message", () => {
      const reports = runRuleSequence("no-effect-fail-error-message", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "fail",
            binaryExpression(stringLiteral("load failed: "), "+", memberAccess(identifier("error"), "message")),
          ),
        },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("allows structured Effect.fail values", () => {
      const reports = runRuleSequence("no-effect-fail-error-message", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall("fail", objectLiteral(
            property("_tag", stringLiteral("UserNotFound")),
            property("userId", identifier("userId")),
          )),
        },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("catches catchAll handlers that create a generic Error", () => {
      const reports = runRuleSequence("no-catchall-generic-rethrow", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchAll",
            arrowCallback(effectCall("fail", newExpression(identifier("Error"), stringLiteral("load failed")))),
          ),
        },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("do not rethrow generic Error from catchAll");
    });

    it("allows catchAll handlers that re-fail a tagged error", () => {
      const reports = runRuleSequence("no-catchall-generic-rethrow", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchAll",
            arrowCallback(effectCall("fail", objectLiteral(
              property("_tag", stringLiteral("UserLoadFailed")),
              property("cause", identifier("error")),
            ))),
          ),
        },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("catches log-only catchAll handlers", () => {
      const reports = runRuleSequence("no-log-only-error-handling", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchAll",
            arrowCallback(effectCall("logError", identifier("error"))),
          ),
        },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("do not stop at logging an Effect error");
    });

    it("catches log-only tapError handlers", () => {
      const reports = runRuleSequence("no-log-only-error-handling", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "tapError",
            identifier("program"),
            arrowCallback(effectCall("logWarning", identifier("error"))),
          ),
        },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("allows logged errors that are mapped or re-failed", () => {
      const reports = runRuleSequence("no-log-only-error-handling", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchAll",
            arrowCallback(blockStatement(
              expressionStatement(effectCall("logError", identifier("error"))),
              returnStatement(effectCall("fail", objectLiteral(
                property("_tag", stringLiteral("UserLoadFailed")),
                property("cause", identifier("error")),
              ))),
            )),
          ),
        },
      ]);

      expect(reports).toHaveLength(0);
    });
  });

  describe("error modeling domain semantics", () => {
    it("catches null recovery in a non-boundary catchAll", () => {
      const reports = runRuleSequence("no-early-catchall-null", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchAll",
            identifier("program"),
            arrowCallback(effectCall("succeed", nullLiteral())),
          ),
        },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("catching errors too early");
    });

    it("catches undefined and named fallback recovery", () => {
      for (const value of [identifier("undefined"), identifier("fallbackValue")]) {
        const reports = runRuleSequence("no-early-catchall-null", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          {
            visitorName: "CallExpression",
            node: effectCall(
              "catchAll",
              arrowCallback(effectCall("succeed", value)),
            ),
          },
        ]);

        expect(reports).toHaveLength(1);
      }
    });

    it("allows catchAll recovery at configured boundaries", () => {
      const reports = runRuleSequence("no-early-catchall-null", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "catchAll",
            identifier("program"),
            arrowCallback(effectCall("succeed", nullLiteral())),
          ),
        },
      ], { filename: "/repo/server/http.ts" });

      expect(reports).toHaveLength(0);
    });

    it("catches expected domain states encoded as string failures", () => {
      for (const state of ["NotFound", "Missing", "Empty", "None"]) {
        const reports = runRuleSequence("no-expected-state-as-error", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          {
            visitorName: "CallExpression",
            node: effectCall("fail", stringLiteral(state)),
          },
        ]);

        expect(reports).toHaveLength(1);
      }
    });

    it("allows structured failures and non-state error strings", () => {
      const structuredReports = runRuleSequence("no-expected-state-as-error", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall("fail", objectLiteral(
            property("_tag", stringLiteral("UserNotFound")),
            property("userId", identifier("userId")),
          )),
        },
      ]);
      const genericStringReports = runRuleSequence("no-expected-state-as-error", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall("fail", stringLiteral("DatabaseUnavailable")),
        },
      ]);

      expect(structuredReports).toHaveLength(0);
      expect(genericStringReports).toHaveLength(0);
    });

    it("catches domain exceptions thrown inside Effect.gen", () => {
      const reports = runRuleSequence("no-exception-domain-error", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "gen",
            generatorCallback(blockStatement(
              throwStatement(newExpression(identifier("ValidationError"), stringLiteral("invalid"))),
            )),
          ),
        },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("exceptions for domain errors");
    });

    it("allows typed Effect failures and throws outside Effect logic", () => {
      const typedReports = runRuleSequence("no-exception-domain-error", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: effectCall(
            "gen",
            generatorCallback(blockStatement(
              returnStatement(effectCall("fail", newExpression(identifier("ValidationError"), stringLiteral("invalid")))),
            )),
          ),
        },
      ]);
      const outsideReports = runRuleSequence("no-exception-domain-error", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ThrowStatement",
          node: throwStatement(newExpression(identifier("ValidationError"), stringLiteral("invalid"))),
        },
      ]);

      expect(typedReports).toHaveLength(0);
      expect(outsideReports).toHaveLength(0);
    });
  });

  it("catches Effect.ignore on failable effects", () => {
    const reports = runRuleSequence("no-effect-ignore", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("ignore", identifier("program")),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.ignore");
  });

  it("allows non-ignore Effect calls for the ignore rule", () => {
    const reports = runRuleSequence("no-effect-ignore", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("catchAll", arrowCallback(effectCall("fail", objectLiteral(property("tag", stringLiteral("DomainError")))))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches try/catch inside Effect.gen", () => {
    const reports = runRuleSequence("no-try-catch-in-effect-logic", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(tryStatement(expressionStatement(effectCall("succeed", numericLiteral(1)))))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid try/catch inside Effect logic");
  });

  it("allows Effect.gen without try/catch statements", () => {
    const reports = runRuleSequence("no-try-catch-in-effect-logic", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(returnStatement(yieldExpression(effectCall("succeed", numericLiteral(1)), true)))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Promise APIs inside Effect.gen", () => {
    const reports = runRuleSequence("no-promise-api-in-effect-logic", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(expressionStatement(callExpression(memberExpression("Promise", "all"), arrayLiteral(identifier("tasks")))))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Promise APIs inside Effect logic");
  });

  it("allows Effect APIs inside Effect.gen for the Promise rule", () => {
    const reports = runRuleSequence("no-promise-api-in-effect-logic", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(expressionStatement(effectCall("all", arrayLiteral(identifier("effects")))))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches public APIs returning Effect with generic Error", () => {
    const reports = runRuleSequence("no-public-generic-effect-error", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ExportNamedDeclaration",
        node: exportedFunctionDeclarationReturningType(effectEffectTypeReference(
          tsTypeReference("User"),
          tsTypeReference("Error"),
          tsTypeReference("UserRepository"),
        )),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid public Effect APIs with generic Error");
  });

  it("allows public APIs returning Effect with tagged domain errors", () => {
    const reports = runRuleSequence("no-public-generic-effect-error", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ExportNamedDeclaration",
        node: exportedFunctionDeclarationReturningType(effectEffectTypeReference(
          tsTypeReference("User"),
          tsTypeReference("UserNotFound"),
          tsTypeReference("UserRepository"),
        )),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  describe("error modeling public Effect channels", () => {
    it("catches generic Error channels with the DDD rule", () => {
      const reports = runRuleSequence("no-error-as-public-effect-error", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ExportNamedDeclaration",
          node: exportedFunctionDeclarationReturningType(effectEffectTypeReference(
            tsTypeReference("User"),
            tsTypeReference("Error"),
            tsTypeReference("UserRepository"),
          )),
        },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("model public errors as tagged Effect failures");
    });

    it("allows tagged error channels with the DDD rule", () => {
      const reports = runRuleSequence("no-error-as-public-effect-error", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ExportNamedDeclaration",
          node: exportedFunctionDeclarationReturningType(effectEffectTypeReference(
            tsTypeReference("User"),
            tsTypeReference("UserNotFound"),
            tsTypeReference("UserRepository"),
          )),
        },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("catches unknown public error channels", () => {
      const reports = runRuleSequence("no-unknown-public-error-channel", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ExportNamedDeclaration",
          node: exportedFunctionDeclarationReturningType(effectEffectTypeReference(
            tsTypeReference("User"),
            tsUnknownKeyword(),
            tsTypeReference("UserRepository"),
          )),
        },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("do not expose unknown as a public Effect error channel");
    });

    it("allows unknown outside public Effect error channels", () => {
      const reports = runRuleSequence("no-unknown-public-error-channel", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "TSTypeReference",
          node: tsTypeReference("unknown"),
        },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("catches mixed primitive and Error error channels", () => {
      const reports = runRuleSequence("no-mixed-effect-error-shapes", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ExportNamedDeclaration",
          node: exportedFunctionDeclarationReturningType(effectEffectTypeReference(
            tsTypeReference("User"),
            tsUnionType(tsTypeReference("Error"), tsStringKeyword()),
            tsTypeReference("UserRepository"),
          )),
        },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("keep the public Effect error channel structurally consistent");
    });

    it("allows a single tagged error shape in a public channel", () => {
      const reports = runRuleSequence("no-mixed-effect-error-shapes", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "ExportNamedDeclaration",
          node: exportedFunctionDeclarationReturningType(effectEffectTypeReference(
            tsTypeReference("User"),
            tsUnionType(tsTypeReference("UserNotFound"), tsTypeReference("UserForbidden")),
            tsTypeReference("UserRepository"),
          )),
        },
      ]);

      expect(reports).toHaveLength(0);
    });
  });

  it("catches explicit unbounded Effect.all over mapped collections", () => {
    const reports = runRuleSequence("no-unbounded-effect-all", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "all",
          callExpression(memberExpression("items", "map"), arrowCallback(effectCall("succeed", identifier("value")))),
          objectLiteral(property("concurrency", stringLiteral("unbounded"))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid unbounded Effect.all");
  });

  it("allows Effect.all over mapped collections with an explicit concurrency limit", () => {
    const reports = runRuleSequence("no-unbounded-effect-all", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "all",
          callExpression(memberExpression("items", "map"), arrowCallback(effectCall("succeed", identifier("value")))),
          objectLiteral(property("concurrency", numericLiteral(4))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("reports an unbounded await of a locally created Deferred", () => {
    const reports = runRuleSequence("no-manual-deferred-coordination", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "VariableDeclarator", node: deferredBinding("ready") },
      { visitorName: "CallExpression", node: deferredAwait("ready") },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("manual Deferred coordination");
  });

  it("reports both supported unsafe Deferred constructor spellings", () => {
    for (const method of ["unsafeMake", "makeUnsafe"]) {
      const reports = runRuleSequence("no-manual-deferred-coordination", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "VariableDeclarator", node: deferredBinding("ready", method) },
        { visitorName: "CallExpression", node: deferredAwait("ready") },
      ]);

      expect(reports).toHaveLength(1);
    }
  });

  it("allows Deferred awaits with explicit bounds and ownership", () => {
    const protectedAwaitCases: Array<(awaitNode: unknown) => unknown> = [
      (awaitNode) => effectCall("timeout", awaitNode, stringLiteral("1 second")),
      (awaitNode) => effectCall("timeoutOption", awaitNode, stringLiteral("1 second")),
      (awaitNode) => effectCall("timeoutFail", awaitNode, stringLiteral("1 second")),
      (awaitNode) => effectCall("timeoutFailCause", awaitNode, stringLiteral("1 second")),
      (awaitNode) => effectCall("timeoutTo", awaitNode, stringLiteral("1 second")),
      (awaitNode) => effectCall("race", awaitNode, effectCall("sleep", stringLiteral("1 second"))),
      (awaitNode) => effectCall("raceFirst", awaitNode, effectCall("sleep", stringLiteral("1 second"))),
      (awaitNode) => effectCall("interruptible", awaitNode),
      (awaitNode) => effectCall("scoped", awaitNode),
      (awaitNode) => methodPipeCall(awaitNode, memberAccess(identifier("Effect"), "scoped")),
    ];

    for (const makeProtectedAwait of protectedAwaitCases) {
      const awaitNode = deferredAwait("ready");
      const protectedAwait = makeProtectedAwait(awaitNode);
      Object.assign(awaitNode, { parent: protectedAwait });

      const reports = runRuleSequence("no-manual-deferred-coordination", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "VariableDeclarator", node: deferredBinding("ready") },
        { visitorName: "CallExpression", node: awaitNode },
      ]);

      expect(reports).toHaveLength(0);
    }
  });

  it("allows a Deferred await with a matching finalizer", () => {
    const awaitNode = deferredAwait("ready");
    const finalizer = effectCall(
      "addFinalizer",
      arrowCallback(deferredCall("succeed", identifier("ready"))),
    );
    const body = blockStatement(
      expressionStatement(finalizer),
      expressionStatement(awaitNode),
    );
    const generator = effectCall("gen", generatorCallback(body));
    const functionNode = generator.arguments[0];
    Object.assign(awaitNode, { parent: body.body[1] });
    Object.assign(body.body[1] as object, { parent: body });
    Object.assign(body, { parent: functionNode });
    Object.assign(functionNode as object, { parent: generator });

    const reports = runRuleSequence("no-manual-deferred-coordination", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "VariableDeclarator", node: deferredBinding("ready") },
      { visitorName: "CallExpression", node: awaitNode },
      { visitorName: "CallExpression", node: generator },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("ignores unrelated Deferred bindings and separate function scopes", () => {
    const functionNode = { type: "FunctionDeclaration" };
    const reports = runRuleSequence("no-manual-deferred-coordination", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "VariableDeclarator", node: deferredBinding("ready") },
      { visitorName: "CallExpression", node: deferredAwait("other") },
      { visitorName: "FunctionDeclaration", node: functionNode },
      { visitorName: "CallExpression", node: deferredAwait("ready") },
      { visitorName: "FunctionDeclaration:exit", node: functionNode },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("requires an Effect ecosystem import and reports each unprotected await once", () => {
    const awaitNode = deferredAwait("ready");
    const reports = runRuleSequence("no-manual-deferred-coordination", [
      { visitorName: "VariableDeclarator", node: deferredBinding("ready") },
      { visitorName: "CallExpression", node: awaitNode },
      { visitorName: "CallExpression", node: awaitNode },
    ]);
    expect(reports).toHaveLength(0);

    const importedReports = runRuleSequence("no-manual-deferred-coordination", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "VariableDeclarator", node: deferredBinding("ready") },
      { visitorName: "CallExpression", node: deferredAwait("ready") },
      { visitorName: "CallExpression", node: deferredAwait("ready") },
    ]);
    expect(importedReports).toHaveLength(2);
  });

  describe("no-manual-resource-close", () => {
    it("reports resource-like manual cleanup calls", () => {
      const cases = [
        objectMethodCall(identifier("client"), "close"),
        objectMethodCall(identifier("fileHandle"), "dispose"),
        objectMethodCall(identifier("database"), "destroy"),
        objectMethodCall(identifier("connection"), "cleanup"),
        objectMethodCall(memberAccess(identifier("client"), "connection"), "close"),
      ];

      for (const node of cases) {
        const reports = runRuleSequence("no-manual-resource-close", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node },
        ]);

        expect(reports).toHaveLength(1);
        expect(reports[0].node).toBe(node);
        expect(reports[0].message).toContain("manual resource cleanup");
      }

      const unrelated = runRuleSequence("no-manual-resource-close", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: objectMethodCall(identifier("logger"), "close") },
      ]);

      expect(unrelated).toHaveLength(0);
    });

    it("requires an Effect import and respects boundary paths", () => {
      const cleanup = objectMethodCall(identifier("client"), "close");
      const withoutImport = runRuleSequence("no-manual-resource-close", [
        { visitorName: "CallExpression", node: cleanup },
      ]);
      expect(withoutImport).toHaveLength(0);

      const boundaryReports = runRuleSequence(
        "no-manual-resource-close",
        [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node: cleanup },
        ],
        { filename: "/repo/server/route.ts" },
      );
      expect(boundaryReports).toHaveLength(0);
    });

    it("allows cleanup owned by release and finalizer callbacks", () => {
      const cases = [
        effectCall(
          "acquireRelease",
          identifier("acquireClient"),
          arrowCallback(objectMethodCall(identifier("client"), "close")),
        ),
        effectCall(
          "acquireUseRelease",
          identifier("acquireClient"),
          identifier("useClient"),
          arrowCallback(objectMethodCall(identifier("client"), "dispose")),
        ),
        effectCall(
          "acquireReleaseInterruptible",
          identifier("acquireClient"),
          arrowCallback(objectMethodCall(identifier("client"), "destroy")),
        ),
        effectCall(
          "addFinalizer",
          arrowCallback(objectMethodCall(identifier("client"), "cleanup")),
        ),
        objectMethodCall(
          identifier("Scope"),
          "addFinalizer",
          identifier("scope"),
          arrowCallback(objectMethodCall(identifier("client"), "close")),
        ),
        objectMethodCall(
          identifier("Scope"),
          "addFinalizerExit",
          identifier("scope"),
          arrowCallback(objectMethodCall(identifier("client"), "close")),
        ),
      ];

      for (const owner of cases) {
        const cleanup = findCallByMethod(owner, ["close", "destroy", "dispose", "cleanup"]);
        linkParents(owner);

        const reports = runRuleSequence("no-manual-resource-close", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node: cleanup },
        ]);

        expect(reports).toHaveLength(0);
      }
    });

    it("does not treat Effect.ensuring as release ownership", () => {
      const cleanup = objectMethodCall(identifier("client"), "close");
      const owner = effectCall("ensuring", identifier("program"), arrowCallback(cleanup));
      linkParents(owner);

      const reports = runRuleSequence("no-manual-resource-close", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: cleanup },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("does not infer resource ownership from computed members", () => {
      const cleanup = objectMethodCall(
        computedMemberAccess(identifier("client"), "value"),
        "close",
      );
      const reports = runRuleSequence("no-manual-resource-close", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: cleanup },
      ]);

      expect(reports).toHaveLength(0);
    });
  });

  describe("no-unbound-scope", () => {
    it("reports Scope.make without an Effect-owned lifecycle", () => {
      const scopeMake = objectMethodCall(identifier("Scope"), "make");
      const reports = runRuleSequence("no-unbound-scope", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: scopeMake },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].node).toBe(scopeMake);
      expect(reports[0].message).toContain("bind Scope.make");
    });

    it("requires an Effect import and respects boundary paths", () => {
      const scopeMake = objectMethodCall(identifier("Scope"), "make");
      const withoutImport = runRuleSequence("no-unbound-scope", [
        { visitorName: "CallExpression", node: scopeMake },
      ]);
      expect(withoutImport).toHaveLength(0);

      const boundaryReports = runRuleSequence(
        "no-unbound-scope",
        [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node: scopeMake },
        ],
        { filename: "/repo/server/route.ts" },
      );
      expect(boundaryReports).toHaveLength(0);
    });

    it("allows scopes enclosed by Effect.scoped and Layer.scoped", () => {
      const owners = [
        effectCall("scoped", objectMethodCall(identifier("Scope"), "make")),
        objectMethodCall(identifier("Layer"), "scoped", objectMethodCall(identifier("Scope"), "make")),
      ];

      for (const owner of owners) {
        const scopeMake = findCallByMethod(owner, ["make"]);
        linkParents(owner);
        const reports = runRuleSequence("no-unbound-scope", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node: scopeMake },
        ]);

        expect(reports).toHaveLength(0);
      }
    });

    it("allows a local scope with a matching Scope.close", () => {
      const scopeMake = objectMethodCall(identifier("Scope"), "make");
      const scopeBinding = variableDeclaratorWithInit("scope", yieldExpression(scopeMake, true));
      const scopeDeclaration = {
        type: "VariableDeclaration",
        kind: "const",
        declarations: [scopeBinding],
      };
      const scopeClose = objectMethodCall(
        identifier("Scope"),
        "close",
        identifier("scope"),
        memberAccess(identifier("Exit"), "void"),
      );
      const generator = effectCall(
        "gen",
        generatorCallback(blockStatement(
          scopeDeclaration,
          expressionStatement(yieldExpression(scopeClose, true)),
        )),
      );
      linkParents(generator);

      const reports = runRuleSequence("no-unbound-scope", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: scopeMake },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("allows a direct acquire/release scope with a matching callback parameter", () => {
      const scopeMake = objectMethodCall(identifier("Scope"), "make");
      const scopeClose = objectMethodCall(
        identifier("Scope"),
        "close",
        identifier("scope"),
        memberAccess(identifier("Exit"), "void"),
      );
      const owner = effectCall(
        "acquireRelease",
        scopeMake,
        arrowCallbackWithParams([identifier("scope")], scopeClose),
      );
      linkParents(owner);

      const reports = runRuleSequence("no-unbound-scope", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: scopeMake },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("does not use a shadowed release callback binding as ownership evidence", () => {
      const scopeMake = objectMethodCall(identifier("Scope"), "make");
      const shadowedScopeDeclaration = {
        type: "VariableDeclaration",
        kind: "const",
        declarations: [variableDeclaratorWithInit("scope", identifier("otherScope"))],
      };
      const shadowedScopeClose = objectMethodCall(
        identifier("Scope"),
        "close",
        identifier("scope"),
        memberAccess(identifier("Exit"), "void"),
      );
      const owner = effectCall(
        "acquireRelease",
        scopeMake,
        arrowCallbackWithParams(
          [identifier("scope")],
          blockStatement(
            shadowedScopeDeclaration,
            expressionStatement(yieldExpression(shadowedScopeClose, true)),
          ),
        ),
      );
      linkParents(owner);

      const reports = runRuleSequence("no-unbound-scope", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: scopeMake },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("does not use a catch binding as release callback ownership evidence", () => {
      const scopeMake = objectMethodCall(identifier("Scope"), "make");
      const catchScopeClose = objectMethodCall(
        identifier("Scope"),
        "close",
        identifier("scope"),
        memberAccess(identifier("Exit"), "void"),
      );
      const owner = effectCall(
        "acquireRelease",
        scopeMake,
        arrowCallbackWithParams(
          [identifier("scope")],
          blockStatement({
            type: "TryStatement",
            block: blockStatement(),
            handler: {
              type: "CatchClause",
              param: identifier("scope"),
              body: blockStatement(expressionStatement(yieldExpression(catchScopeClose, true))),
            },
            finalizer: null,
          }),
        ),
      );
      linkParents(owner);

      const reports = runRuleSequence("no-unbound-scope", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: scopeMake },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("does not use other block bindings as release callback ownership evidence", () => {
      const shadowedDeclarations = [
        {
          type: "VariableDeclaration",
          kind: "const",
          declarations: [
            {
              type: "VariableDeclarator",
              id: {
                type: "ObjectPattern",
                properties: [
                  {
                    type: "Property",
                    key: identifier("scope"),
                    value: identifier("scope"),
                    computed: false,
                    shorthand: true,
                    kind: "init",
                  },
                ],
              },
              init: identifier("otherValue"),
            },
          ],
        },
        {
          type: "ClassDeclaration",
          id: identifier("scope"),
          body: { type: "ClassBody", body: [] },
        },
        {
          type: "FunctionDeclaration",
          id: identifier("scope"),
          params: [],
          body: blockStatement(),
        },
      ];

      for (const shadowedDeclaration of shadowedDeclarations) {
        const scopeMake = objectMethodCall(identifier("Scope"), "make");
        const scopeClose = objectMethodCall(
          identifier("Scope"),
          "close",
          identifier("scope"),
          memberAccess(identifier("Exit"), "void"),
        );
        const owner = effectCall(
          "acquireRelease",
          scopeMake,
          arrowCallbackWithParams(
            [identifier("scope")],
            blockStatement(
              shadowedDeclaration,
              expressionStatement(yieldExpression(scopeClose, true)),
            ),
          ),
        );
        linkParents(owner);

        const reports = runRuleSequence("no-unbound-scope", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node: scopeMake },
        ]);

        expect(reports).toHaveLength(1);
      }
    });

    it("does not treat Scope.addFinalizer as closing a created scope", () => {
      const scopeMake = objectMethodCall(identifier("Scope"), "make");
      const scopeBinding = variableDeclaratorWithInit("scope", yieldExpression(scopeMake, true));
      const scopeDeclaration = {
        type: "VariableDeclaration",
        kind: "const",
        declarations: [scopeBinding],
      };
      const finalizer = objectMethodCall(
        identifier("Scope"),
        "addFinalizer",
        identifier("scope"),
        arrowCallback(identifier("finalizer")),
      );
      const generator = effectCall(
        "gen",
        generatorCallback(blockStatement(scopeDeclaration, expressionStatement(finalizer))),
      );
      linkParents(generator);

      const reports = runRuleSequence("no-unbound-scope", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: scopeMake },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("requires a direct Scope.make initializer for local close ownership", () => {
      const scopeMake = objectMethodCall(identifier("Scope"), "make");
      const scopeBinding = variableDeclaratorWithInit("scope", namedCall("wrap", scopeMake));
      const scopeDeclaration = {
        type: "VariableDeclaration",
        kind: "const",
        declarations: [scopeBinding],
      };
      const scopeClose = objectMethodCall(
        identifier("Scope"),
        "close",
        identifier("scope"),
        memberAccess(identifier("Exit"), "void"),
      );
      const generator = effectCall(
        "gen",
        generatorCallback(blockStatement(
          scopeDeclaration,
          expressionStatement(yieldExpression(scopeClose, true)),
        )),
      );
      linkParents(generator);

      const reports = runRuleSequence("no-unbound-scope", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: scopeMake },
      ]);

      expect(reports).toHaveLength(1);
    });

    it("does not use a shadowed close binding as ownership evidence", () => {
      const scopeMake = objectMethodCall(identifier("Scope"), "make");
      const outerScopeDeclaration = {
        type: "VariableDeclaration",
        kind: "const",
        declarations: [variableDeclaratorWithInit("scope", yieldExpression(scopeMake, true))],
      };
      const shadowedScopeDeclaration = {
        type: "VariableDeclaration",
        kind: "const",
        declarations: [variableDeclaratorWithInit("scope", identifier("otherScope"))],
      };
      const shadowedScopeClose = objectMethodCall(
        identifier("Scope"),
        "close",
        identifier("scope"),
        memberAccess(identifier("Exit"), "void"),
      );
      const generator = effectCall(
        "gen",
        generatorCallback(blockStatement(
          outerScopeDeclaration,
          blockStatement(
            shadowedScopeDeclaration,
            expressionStatement(yieldExpression(shadowedScopeClose, true)),
          ),
        )),
      );
      linkParents(generator);

      const reports = runRuleSequence("no-unbound-scope", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: scopeMake },
      ]);

      expect(reports).toHaveLength(1);
    });
  });

  describe("no-resource-succeed-escape", () => {
    it("reports resource-like values returned through Effect.succeed", () => {
      const cases = [
        effectCall("succeed", identifier("client")),
        effectCall("succeed", memberAccess(identifier("database"), "pool")),
        effectCall("succeed", identifier("fileHandle")),
      ];

      for (const node of cases) {
        const reports = runRuleSequence("no-resource-succeed-escape", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node },
        ]);

        expect(reports).toHaveLength(1);
        expect(reports[0].node).toBe(node);
        expect(reports[0].message).toContain("resources escape");
      }
    });

    it("allows ordinary success values and non-resource domains", () => {
      const cases = [
        effectCall("succeed", stringLiteral("ok")),
        effectCall("succeed", identifier("order")),
        effectCall("succeed", objectLiteral(property("client", booleanLiteral(true)))),
      ];

      for (const node of cases) {
        const reports = runRuleSequence("no-resource-succeed-escape", [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node },
        ]);

        expect(reports).toHaveLength(0);
      }
    });

    it("does not infer resource values from computed members", () => {
      const escape = effectCall(
        "succeed",
        computedMemberAccess(identifier("client"), "value"),
      );
      const reports = runRuleSequence("no-resource-succeed-escape", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: escape },
      ]);

      expect(reports).toHaveLength(0);
    });

    it("requires an Effect import and respects boundary paths", () => {
      const escaped = effectCall("succeed", identifier("client"));
      const withoutImport = runRuleSequence("no-resource-succeed-escape", [
        { visitorName: "CallExpression", node: escaped },
      ]);
      expect(withoutImport).toHaveLength(0);

      const boundaryReports = runRuleSequence(
        "no-resource-succeed-escape",
        [
          { visitorName: "ImportDeclaration", node: importFrom("effect") },
          { visitorName: "CallExpression", node: escaped },
        ],
        { filename: "/repo/server/route.ts" },
      );
      expect(boundaryReports).toHaveLength(0);
    });
  });

  it("reports resource-like acquisition inside concurrent Effect work", () => {
    const positiveCases = [
      concurrentWork("fork", resourceAcquire("openConnection")),
      concurrentWork("forkScoped", resourceAcquire("createClient")),
      concurrentWork("forkDaemon", resourceAcquire("connectToDatabase")),
      concurrentWork("all", arrayLiteral(resourceAcquire("openFile"))),
      concurrentWork("forEach", identifier("items"), arrowCallback(resourceAcquire("acquireHandle"))),
      concurrentWork("race", resourceAcquire("listenServer"), identifier("fallback")),
      concurrentWork("raceFirst", resourceAcquire("subscribeStream"), identifier("fallback")),
      concurrentWork("raceAll", arrayLiteral(resourceAcquire("openSocket"))),
      concurrentWork("fork", effectCall("promise", arrowCallback(resourceAcquire("openConnection")))),
    ];

    for (const work of positiveCases) {
      const reports = runRuleSequence("no-acquire-without-scoped-release", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: work },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].message).toContain("scoped release");
    }
  });

  it("reports the acquisition node rather than the concurrent combinator", () => {
    const acquisition = resourceAcquire("openConnection");
    const reports = runRuleSequence("no-acquire-without-scoped-release", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "CallExpression", node: concurrentWork("fork", acquisition) },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].node).toBe(acquisition);
  });

  it("allows acquisition with scoped release evidence", () => {
    const connectionBinding = variableDeclaratorWithInit(
      "connection",
      yieldExpression(resourceAcquire("openConnection")),
    );
    const connectionDeclaration = {
      type: "VariableDeclaration",
      kind: "const",
      declarations: [connectionBinding],
    };
    const finalizer = effectCall(
      "addFinalizer",
      arrowCallback(objectMethodCall(identifier("connection"), "close")),
    );
    const generator = effectCall(
      "gen",
      generatorCallback(blockStatement(
        connectionDeclaration,
        expressionStatement(finalizer),
        expressionStatement(objectMethodCall(identifier("connection"), "query", stringLiteral("select 1"))),
      )),
    );
    const safeCases = [
      concurrentWork(
        "fork",
        effectCall(
          "acquireRelease",
          resourceAcquire("openConnection"),
          arrowCallback(effectCall("succeed", identifier("closed"))),
        ),
      ),
      concurrentWork(
        "fork",
        effectCall(
          "acquireUseRelease",
          resourceAcquire("createClient"),
          identifier("use"),
          identifier("release"),
        ),
      ),
      concurrentWork("fork", effectCall("scoped", resourceAcquire("openFile"))),
      concurrentWork(
        "fork",
        methodPipeCall(resourceAcquire("openSocket"), memberAccess(identifier("Effect"), "scoped")),
      ),
      concurrentWork("fork", generator),
    ];

    for (const work of safeCases) {
      const reports = runRuleSequence("no-acquire-without-scoped-release", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: work },
      ]);

      expect(reports).toHaveLength(0);
    }
  });

  it("ignores generic factories, existing resource methods, and non-concurrent acquisition", () => {
    const cases = [
      concurrentWork("fork", namedCall("makeClient")),
      concurrentWork("fork", objectMethodCall(identifier("client"), "connect")),
      resourceAcquire("openConnection"),
    ];

    for (const node of cases) {
      const reports = runRuleSequence("no-acquire-without-scoped-release", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node },
      ]);

      expect(reports).toHaveLength(0);
    }
  });

  it("requires an Effect ecosystem import and deduplicates nested concurrent roots", () => {
    const acquisition = resourceAcquire("openConnection");
    const inner = concurrentWork("fork", acquisition);
    const outer = concurrentWork("all", arrayLiteral(inner));

    const withoutImport = runRuleSequence("no-acquire-without-scoped-release", [
      { visitorName: "CallExpression", node: outer },
    ]);
    expect(withoutImport).toHaveLength(0);

    const reports = runRuleSequence("no-acquire-without-scoped-release", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "CallExpression", node: outer },
      { visitorName: "CallExpression", node: inner },
    ]);
    expect(reports).toHaveLength(1);
  });

  it("catches high-risk work inside a held semaphore permit", () => {
    const reports = runRuleSequence("no-yield-with-held-semaphore-permit", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: curriedMethodCall(
          identifier("semaphore"),
          "withPermits",
          [numericLiteral(1)],
          effectCall("sleep", stringLiteral("1 second")),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("suspension while holding a semaphore permit");
  });

  it("allows synchronous work inside a held semaphore permit", () => {
    const reports = runRuleSequence("no-yield-with-held-semaphore-permit", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: curriedMethodCall(
          identifier("semaphore"),
          "withPermits",
          [numericLiteral(1)],
          effectCall("sync", arrowCallback(stringLiteral("ok"))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches the direct TSemaphore namespace form", () => {
    const reports = runRuleSequence("no-yield-with-held-semaphore-permit", [
      { visitorName: "ImportDeclaration", node: importFrom("effect/TSemaphore") },
      {
        visitorName: "CallExpression",
        node: objectMethodCall(
          identifier("TSemaphore"),
          "withPermit",
          effectCall("await", identifier("deferred")),
          identifier("semaphore"),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
  });

  it("catches nested Queue and Effect.gen suspension while holding a permit", () => {
    const reports = runRuleSequence("no-yield-with-held-semaphore-permit", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: curriedMethodCall(
          identifier("semaphore"),
          "withPermit",
          [],
          effectCall(
            "gen",
            generatorCallback(blockStatement(
              expressionStatement(objectMethodCall(identifier("Queue"), "take", identifier("queue"))),
            )),
          ),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
  });

  it("catches Deferred.await while holding a semaphore permit", () => {
    const reports = runRuleSequence("no-yield-with-held-semaphore-permit", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: curriedMethodCall(
          identifier("semaphore"),
          "withPermit",
          [],
          objectMethodCall(identifier("Deferred"), "await", identifier("deferred")),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
  });

  it("does not classify held semaphore permits without an Effect import", () => {
    const reports = runRule(
      "no-yield-with-held-semaphore-permit",
      "CallExpression",
      curriedMethodCall(
        identifier("semaphore"),
        "withPermits",
        [numericLiteral(1)],
        effectCall("sleep", stringLiteral("1 second")),
      ),
    );

    expect(reports).toHaveLength(0);
  });

  it("catches effectful SynchronizedRef modifiers", () => {
    const reports = runRuleSequence("no-yield-with-held-mutable-ref", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: objectMethodCall(
          identifier("SynchronizedRef"),
          "modifyEffect",
          identifier("ref"),
          arrowCallback(effectCall("sleep", stringLiteral("1 second"))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("suspension while holding synchronized reference coordination");
  });

  it("catches all supported effectful modifier names", () => {
    const modifierNames = ["modifySomeEffect", "updateEffect", "updateAndGetEffect"];

    for (const modifierName of modifierNames) {
      const reports = runRuleSequence("no-yield-with-held-mutable-ref", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        {
          visitorName: "CallExpression",
          node: objectMethodCall(
            identifier("SynchronizedRef"),
            modifierName,
            identifier("ref"),
            arrowCallback(effectCall("forkScoped", identifier("program"))),
          ),
        },
      ]);

      expect(reports).toHaveLength(1);
    }
  });

  it("catches method-style SynchronizedRef modifiers", () => {
    const reports = runRuleSequence("no-yield-with-held-mutable-ref", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: objectMethodCall(
          identifier("ref"),
          "modifyEffect",
          arrowCallback(effectCall("await", identifier("deferred"))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
  });

  it("reports only the outer curried SynchronizedRef modifier application", () => {
    const inner = objectMethodCall(
      identifier("SynchronizedRef"),
      "updateEffect",
      arrowCallback(effectCall("sleep", stringLiteral("1 second"))),
    );
    const outer = callExpression(inner, identifier("ref"));

    const reports = runRuleSequence("no-yield-with-held-mutable-ref", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: inner,
      },
      {
        visitorName: "CallExpression",
        node: outer,
      },
    ]);

    expect(reports).toHaveLength(1);
  });

  it("allows synchronous reference updates and ordinary Ref methods", () => {
    const reports = runRuleSequence("no-yield-with-held-mutable-ref", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: objectMethodCall(
          identifier("SynchronizedRef"),
          "update",
          identifier("ref"),
          arrowCallback(identifier("value")),
        ),
      },
      {
        visitorName: "CallExpression",
        node: objectMethodCall(
          identifier("ref"),
          "update",
          arrowCallback(identifier("value")),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("does not classify held mutable references without an Effect import", () => {
    const reports = runRule(
      "no-yield-with-held-mutable-ref",
      "CallExpression",
      objectMethodCall(
        identifier("SynchronizedRef"),
        "modifyEffect",
        identifier("ref"),
        arrowCallback(effectCall("sleep", stringLiteral("1 second"))),
      ),
    );

    expect(reports).toHaveLength(0);
  });

  it("catches direct daemon fibers", () => {
    const reports = runRuleSequence("no-unscoped-background-fiber", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("forkDaemon", identifier("program")),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("unscoped background fiber");
  });

  it("allows scoped and explicitly supervised fiber forms", () => {
    const reports = runRuleSequence("no-unscoped-background-fiber", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "CallExpression", node: effectCall("forkScoped", identifier("program")) },
      {
        visitorName: "CallExpression",
        node: effectCall("forkIn", identifier("program"), identifier("scope")),
      },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "forkDaemon",
          effectCall("supervised", identifier("program"), identifier("supervisor")),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("leaves ordinary Effect.fork to the existing fork rules", () => {
    const reports = runRuleSequence("no-unscoped-background-fiber", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      { visitorName: "CallExpression", node: effectCall("fork", identifier("program")) },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches direct fire-and-forget Effect.fork statements", () => {
    const reports = runRuleSequence("no-fire-and-forget-fork", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ExpressionStatement",
        node: expressionStatement(effectCall("fork", identifier("program"))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid fire-and-forget Effect.fork");
  });

  it("allows scoped fork APIs for the fire-and-forget rule", () => {
    const reports = runRuleSequence("no-fire-and-forget-fork", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ExpressionStatement",
        node: expressionStatement(effectCall("forkScoped", identifier("program"))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Effect.fork inside loops", () => {
    const reports = runRuleSequence("no-fork-in-loop", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ForOfStatement",
        node: forOfStatement(blockStatement(expressionStatement(effectCall("fork", identifier("program"))))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Effect.fork inside loops");
  });

  it("allows Effect.fork outside loops for the loop rule", () => {
    const reports = runRuleSequence("no-fork-in-loop", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "ExpressionStatement",
        node: expressionStatement(effectCall("fork", identifier("program"))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("allows opaque Effect.race operands without redundant cleanup", () => {
    const reports = runRuleSequence("no-race-without-cleanup", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("race", identifier("fast"), identifier("slow")),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("allows Effect.race calls with explicit ensuring cleanup", () => {
    const reports = runRuleSequence("no-race-without-cleanup", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "race",
          effectCall("ensuring", identifier("fast"), identifier("cleanup")),
          identifier("slow"),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches forked fiber variables that are never observed", () => {
    const reports = runRuleSequence("no-unobserved-fiber", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "VariableDeclarator",
        node: variableDeclaratorWithInit("fiber", effectCall("fork", identifier("program"))),
      },
      { visitorName: "Program:exit", node: { type: "Program" } },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid unobserved forked fibers");
  });

  it("allows forked fibers that are joined", () => {
    const reports = runRuleSequence("no-unobserved-fiber", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "VariableDeclarator",
        node: variableDeclaratorWithInit("fiber", effectCall("fork", identifier("program"))),
      },
      {
        visitorName: "CallExpression",
        node: callExpression(memberExpression("Fiber", "join"), identifier("fiber")),
      },
      { visitorName: "Program:exit", node: { type: "Program" } },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches retry inside unbounded concurrent collection effects", () => {
    const reports = runRuleSequence("no-unbounded-concurrent-retry", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "all",
          callExpression(
            memberExpression("items", "map"),
            arrowCallback(effectCall("retry", effectCall("succeed", identifier("value")))),
          ),
          objectLiteral(property("concurrency", stringLiteral("unbounded"))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid unbounded concurrent retry");
  });

  it("allows retry inside bounded concurrent collection effects", () => {
    const reports = runRuleSequence("no-unbounded-concurrent-retry", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "all",
          callExpression(
            memberExpression("items", "map"),
            arrowCallback(effectCall("retry", effectCall("succeed", identifier("value")))),
          ),
          objectLiteral(property("concurrency", numericLiteral(4))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches blocking sync calls inside Effect.sync", () => {
    const reports = runRuleSequence("no-blocking-call-in-effect", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "sync",
          arrowCallback(callExpression(memberExpression("fs", "readFileSync"), identifier("path"))),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid blocking sync calls inside Effect logic");
  });

  it("allows non-blocking calls inside Effect.sync", () => {
    const reports = runRuleSequence("no-blocking-call-in-effect", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("sync", arrowCallback(callExpression(memberExpression("logger", "info"), identifier("path")))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches Promise concurrency APIs inside Effect logic", () => {
    const reports = runRuleSequence("no-promise-concurrency-in-effect", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "gen",
          generatorCallback(blockStatement(
            expressionStatement(callExpression(memberExpression("Promise", "allSettled"), arrayLiteral())),
          )),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid Promise concurrency APIs inside Effect logic");
  });

  it("allows Effect concurrency APIs for the Promise concurrency rule", () => {
    const reports = runRuleSequence("no-promise-concurrency-in-effect", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("all", arrayLiteral(effectCall("succeed", identifier("value")))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches shared mutable state mutations inside forked work", () => {
    const reference = identifier("completed");
    const mutation = updateExpression(reference);
    const task = effectCall("sync", arrowCallback(mutation));
    Object.assign(reference, { parent: mutation });
    Object.assign(mutation, { parent: task });
    const reports = runRuleSequence("no-shared-mutable-state-across-fibers", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "VariableDeclaration",
        node: {
          type: "VariableDeclaration",
          kind: "let",
          declarations: [{ type: "VariableDeclarator", id: identifier("completed"), init: numericLiteral(0) }],
        },
      },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "fork",
          task,
        ),
      },
      { visitorName: "Program:exit", node: { type: "Program" } },
    ], { sourceCode: { getDeclaredVariables: () => [{ name: "completed", identifiers: [identifier("completed")], references: [{ identifier: reference }] }] } });

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid mutating shared state across fibers");
  });

  it("allows local mutable state inside non-concurrent Effect logic", () => {
    const reports = runRuleSequence("no-shared-mutable-state-across-fibers", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "VariableDeclaration",
        node: {
          type: "VariableDeclaration",
          kind: "let",
          declarations: [{ type: "VariableDeclarator", id: identifier("completed"), init: numericLiteral(0) }],
        },
      },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "sync",
          arrowCallback(blockStatement(expressionStatement(assignmentExpression(identifier("completed"), numericLiteral(1))))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches timeout around noninterruptible Effect.promise", () => {
    const reports = runRuleSequence("no-timeout-with-noninterruptible-promise", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "timeout",
          effectCall("promise", arrowCallback(callExpression(identifier("loadUser")))),
          stringLiteral("1 second"),
        ),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid timeout around noninterruptible Promise effects");
  });

  it("allows timeout around Effect.tryPromise with an abort signal parameter", () => {
    const reports = runRuleSequence("no-timeout-with-noninterruptible-promise", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "timeout",
          effectCall("tryPromise", objectLiteral(
            property("try", arrowCallbackWithParams([identifier("signal")], callExpression(identifier("fetchUser")))),
          )),
          stringLiteral("1 second"),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches uninterruptible regions around concurrent work", () => {
    const reports = runRuleSequence("no-uninterruptible-concurrent-region", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("uninterruptible", effectCall("all", arrayLiteral(identifier("work")))),
      },
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid uninterruptible concurrent regions");
  });

  it("allows uninterruptible regions around non-concurrent work", () => {
    const reports = runRuleSequence("no-uninterruptible-concurrent-region", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: effectCall("uninterruptible", effectCall("succeed", identifier("value"))),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches unbounded Queue and PubSub constructors", () => {
    const reports = runRuleSequence("no-unbounded-queue-or-pubsub", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: callExpression(memberExpression("Queue", "unbounded")),
      },
      {
        visitorName: "CallExpression",
        node: callExpression(memberExpression("PubSub", "unbounded")),
      },
    ]);

    expect(reports).toHaveLength(2);
    expect(reports[0].message).toContain("avoid unbounded Queue or PubSub");
  });

  it("allows bounded Queue constructors", () => {
    const reports = runRuleSequence("no-unbounded-queue-or-pubsub", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "CallExpression",
        node: callExpression(memberExpression("Queue", "bounded"), numericLiteral(64)),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  it("catches global mutable state touched from concurrent Effect work", () => {
    const reference = identifier("cache");
    const callee = { type: "MemberExpression", object: reference, property: identifier("set"), computed: false };
    const mutation = callExpression(callee, identifier("value"), identifier("value"));
    const task = effectCall("sync", arrowCallback(mutation));
    Object.assign(reference, { parent: callee });
    Object.assign(callee, { parent: mutation });
    Object.assign(mutation, { parent: task });
    const work = arrayLiteral(task);
    Object.assign(task, { parent: work });
    const reports = runRuleSequence("no-global-mutable-concurrency-state", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "VariableDeclaration",
        node: {
          type: "VariableDeclaration",
          kind: "let",
          declarations: [{ type: "VariableDeclarator", id: identifier("cache"), init: callExpression(identifier("Map")) }],
        },
      },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "all",
          work,
          objectLiteral(property("concurrency", numericLiteral(4))),
        ),
      },
      { visitorName: "Program:exit", node: { type: "Program" } },
    ], { sourceCode: { getDeclaredVariables: () => [{ name: "cache", scope: { type: "module" }, identifiers: [identifier("cache")], references: [{ identifier: reference }] }] } });

    expect(reports).toHaveLength(1);
    expect(reports[0].message).toContain("avoid global mutable concurrency state");
  });

  it("allows immutable module state in concurrent Effect work", () => {
    const reports = runRuleSequence("no-global-mutable-concurrency-state", [
      { visitorName: "ImportDeclaration", node: importFrom("effect") },
      {
        visitorName: "VariableDeclaration",
        node: {
          type: "VariableDeclaration",
          kind: "const",
          declarations: [{ type: "VariableDeclarator", id: identifier("cache"), init: callExpression(identifier("Map")) }],
        },
      },
      {
        visitorName: "CallExpression",
        node: effectCall(
          "all",
          callExpression(memberExpression("items", "map"), arrowCallback(effectCall("succeed", identifier("value")))),
          objectLiteral(property("concurrency", numericLiteral(4))),
        ),
      },
    ]);

    expect(reports).toHaveLength(0);
  });

  describe("v1 roadmap completion rules", () => {
    it("reports empty tagged error shapes but allows payloads", () => {
      const emptyTag = {
        type: "TSTypeAliasDeclaration",
        id: identifier("EmptyError"),
        typeAnnotation: {
          type: "TSTypeLiteral",
          members: [{ type: "TSPropertySignature", key: identifier("_tag") }],
        },
      };
      const richTag = {
        type: "TSTypeAliasDeclaration",
        id: identifier("RichError"),
        typeAnnotation: {
          type: "TSTypeLiteral",
          members: [
            { type: "TSPropertySignature", key: identifier("_tag") },
            { type: "TSPropertySignature", key: identifier("reason") },
          ],
        },
      };

      const reports = runRuleSequence("no-empty-error-tag", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "TSTypeAliasDeclaration", node: emptyTag },
        { visitorName: "TSTypeAliasDeclaration", node: richTag },
      ]);

      expect(reports).toHaveLength(1);
      expect(reports[0].node).toBe(emptyTag);
    });

    it("reports business workflow inside pipe and deep pure call towers", () => {
      const businessPipe = methodPipeCall(
        effectCall("succeed", identifier("value")),
        effectCall("flatMap", arrowCallback(blockStatement({
          type: "IfStatement",
          test: identifier("condition"),
          consequent: blockStatement(),
          alternate: null,
        }))),
      );
      linkParents(businessPipe);
      const businessReports = runRuleSequence("no-business-logic-in-pipe", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: businessPipe },
      ]);

      const pureTower = namedCall(
        "toSummary",
        namedCall("toLabel", namedCall("toDto", identifier("value"))),
      );
      linkParents(pureTower);
      const pureReports = runRuleSequence("prefer-flow-for-pure-pipeline", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: pureTower },
      ]);

      expect(businessReports).toHaveLength(1);
      expect(pureReports).toHaveLength(1);
    });

    it("reports unowned resource lifetimes and allows managed acquisition", () => {
      const unowned = resourceAcquire("openConnection");
      const unownedReports = runRuleSequence("no-resource-without-acquire-release", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: unowned },
      ]);

      const managed = effectCall(
        "acquireRelease",
        resourceAcquire("openConnection"),
        arrowCallback(effectCall("void")),
      );
      const managedAcquisition = managed.arguments[0];
      linkParents(managed);
      const managedReports = runRuleSequence("no-resource-without-acquire-release", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: managedAcquisition },
      ]);

      expect(unownedReports).toHaveLength(1);
      expect(managedReports).toHaveLength(0);
    });

    it("reports request-scoped resources, global resources, and open resources at run", () => {
      const requestResource = resourceAcquire("connectClient");
      const requestHandler = {
        type: "FunctionDeclaration",
        id: identifier("requestHandler"),
        body: blockStatement(expressionStatement(requestResource)),
      };
      linkParents(requestHandler);
      const requestReports = runRuleSequence("no-request-scoped-long-lived-resource", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "FunctionDeclaration", node: requestHandler },
      ]);

      const globalResource = {
        type: "NewExpression",
        callee: identifier("DatabasePool"),
        arguments: [],
      };
      const globalReports = runRuleSequence("no-global-resource-singleton", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "NewExpression", node: globalResource },
      ]);

      const openResource = resourceAcquire("connectClient");
      const runCall = effectCall("runPromise", effectCall("succeed", identifier("client")));
      const runScope = {
        type: "FunctionDeclaration",
        id: identifier("runWithOpenResource"),
        body: blockStatement(
          variableDeclarationWithInit(openResource),
          returnStatement(runCall),
        ),
      };
      linkParents(runScope);
      const runReports = runRuleSequence("no-run-with-open-resource", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: runCall },
      ]);

      expect(requestReports).toHaveLength(1);
      expect(globalReports).toHaveLength(1);
      expect(runReports).toHaveLength(1);
    });

    it("reports nested acquisition and missing layer provision", () => {
      const nested = effectCall(
        "acquireRelease",
        effectCall(
          "acquireRelease",
          effectCall("acquireRelease", effectCall("succeed", identifier("resource"))),
        ),
      );
      linkParents(nested);
      const nestedReports = runRuleSequence("no-nested-acquire-release", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: nested },
      ]);

      const missingProvision = effectCall(
        "runPromise",
        effectCall(
          "gen",
          generatorCallback(blockStatement(yieldExpression(identifier("UserService"), true))),
        ),
      );
      const provisionReports = runRuleSequence("no-missing-layer-provision-at-run", [
        { visitorName: "ImportDeclaration", node: importFrom("effect") },
        { visitorName: "CallExpression", node: missingProvision },
      ]);

      expect(nestedReports).toHaveLength(1);
      expect(provisionReports).toHaveLength(1);
    });
  });
});
