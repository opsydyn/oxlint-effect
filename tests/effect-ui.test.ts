import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import * as presets from "../src/index";

const root = resolve(import.meta.dir, "..");
const id = "linteffect/no-effect-ui-io-in-pure-callbacks";
const escape = "linteffect/no-effect-ui-runtime-escape";
const fixtures = join(root, "examples/effect-ui-consumer/src");

function inspect(source: string, legacy = false, rule = id) {
  const dir = mkdtempSync(join(tmpdir(), "oxlint-effect-ui-"));
  try {
    const file = join(dir, "fixture.ts");
    const config = join(dir, "oxlint.json");
    writeFileSync(file, source);
    writeFileSync(config, JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [{ name: "linteffect", specifier: join(root, "src/index.ts") }],
      rules: legacy ? { [rule]: ["error", { effectVersion: 3 }] } : presets.effectUiStrict.rules,
    }));
    const result = spawnSync(join(root, "node_modules/.bin/oxlint"), ["--format", "json", "--config", config, file], { cwd: root, encoding: "utf8" });
    const parsed = JSON.parse(result.stdout);
    expect(result.status).toBe(parsed.diagnostics.length ? 1 : 0);
    return parsed.diagnostics.map((item: { code: string; labels: [{ span: { line: number } }] }) => {
      expect(item.code).toBe(`linteffect(${rule.slice(11)})`);
      return item.labels[0].span.line;
    }).sort((a: number, b: number) => a - b);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const lintedLines = (source: string) => source.split("\n").flatMap((line, index) => line.includes("// EXPECT:") ? [index + 2] : []);

describe("Effect UI strict purity", () => {
  it("reports the exact eager sites in the pinned API fixture, not its managed boundaries", () => {
    const bad = readFileSync(join(fixtures, "pure-callbacks.bad.ts"), "utf8");
    expect(lintedLines(bad)).toHaveLength(5);
    expect(inspect(bad)).toEqual(lintedLines(bad));
    expect(inspect(readFileSync(join(fixtures, "pure-callbacks.good.ts"), "utf8"))).toEqual([]);
    expect(inspect(bad, true)).toEqual([]);
  });

  it("resolves namespace and aliased factories, direct chains, tagged updates, and fragments", () => {
    const source = `
import * as Ui from "@effect/ui";
import * as Web from "@effect/ui/html";
import { Component as C } from "@effect/ui";
const Def = Ui.Component.define({});
Def.update(() => {
  // EXPECT:
  window.addEventListener("resize", resize);
});

Def.fragment(h => {
  // EXPECT:
  document.querySelector("body");
  return h.div();
});
C.define({}).make({ update: { Go() {
  // EXPECT:
  new WebSocket("wss://example.invalid");
} } });
Web.Html.component({}).view(h => {
  // EXPECT:
  window.sessionStorage.clear();
  return h.div();
});
Late.component({}).make({ head: () => {
  // EXPECT:
  globalThis["fetch"]("/meta");
  return [];
} });
import { Html as Late } from "@effect/ui/html";`;
    expect(inspect(source)).toEqual(lintedLines(source));
  });

  it("does not infer permission or impurity through names, shadows, and opaque callbacks", () => {
    expect(inspect(`
import { Html, BrowserHost } from "@effect/ui/html";
import { Effect } from "effect";
import type { Component } from "@effect/ui";
const Def = Html.component({});
const other = fake.component({});
other.make({ init: () => fetch("/") });
const { Other } = Html.component({});
Other.make({ init: () => fetch("/") });
Component.define({}).make({ init: () => fetch("/") });
function nonEffectUi(Def, Html) {
  Def.view(() => fetch("/"));
  Html.component({}).view(() => fetch("/"));
}
function shadows(fetch, document, window, setTimeout) {
  Def.view(h => {
    fetch("/");
    document.querySelector("body");
    window.localStorage.clear();
    setTimeout();
    return h.div();
  });
}
Def.make({ view: () => fetch("/"), ...other });
Def.make({ view: () => fetch("/"), view: h => h.div() });
Def.view(h => {
  const later = Effect.tryPromise(() => fetch("/"));
  opaque.on("click", () => fetch("/"));
  { const h = opaque; h.button.on("click", () => fetch("/")); }
  class Deferred { field = fetch("/"); }
  return h.canvas.onMount(DrawChart({ later }));
});
BrowserHost.mount(App, {}, document.getElementById("app"));
`)).toEqual([]);
  });

  it("keeps the new preset out of both default policies and the legacy all-rules map", () => {
    expect(presets.effectUiStrict.rules).toEqual({
      [id]: ["error", { effectVersion: 4 }],
      [escape]: ["error", { effectVersion: 4 }],
    });
    expect(presets.effectUiStrictRules).toBe(presets.effectUiStrict.rules);
    expect(presets.effectUiStrict.jsPlugins).toBe(presets.jsPlugins);
    for (const config of [presets.recommended, presets.typeAware, presets.effect3.recommended, presets.effect3.typeAware, presets.effect3]) {
      expect("allRules" in config ? config.allRules : config.rules).not.toHaveProperty(id);
      expect("allRules" in config ? config.allRules : config.rules).not.toHaveProperty(escape);
    }
    expect(presets.allRules).toHaveProperty(id);
    expect(presets.allRules).toHaveProperty(escape);
  });
});

describe("Effect UI runtime ownership", () => {
  it("reports direct, contextual and piped runner invocations in the typed fixture", () => {
    const bad = readFileSync(join(fixtures, "runtime-escape.bad.ts"), "utf8");
    expect(lintedLines(bad)).toHaveLength(5);
    expect(inspect(bad, false, escape)).toEqual(lintedLines(bad));
    expect(inspect(bad, true, escape)).toEqual([]);
    expect(inspect(readFileSync(join(fixtures, "pure-callbacks.good.ts"), "utf8"), false, escape)).toEqual([]);
  });

  it("follows actual Effect bindings and only treats executed runner forms as escapes", () => {
    const source = `
import * as Fx from "effect";
import { pipe as apply } from "effect";
import { runSyncExit as runExit, runPromiseWith as withEnv } from "effect/Effect";
import * as Ops from "effect/Effect";
import * as Other from "./runtime";
import { Html } from "@effect/ui/html";
const Def = Html.component({});
Def.update($ => {
  const factory = withEnv(env);
  unknown.pipe(Fx.Effect.runPromise);
  opaque(() => Ops.runCallback(task));
  const reference = Ops.runFork;
  Other.runPromise(task);
  // EXPECT:
  Fx.Effect.runCallback(task);
  // EXPECT:
  runExit(task);
  // EXPECT:
  apply(task, withEnv(env));
  // EXPECT:
  Fx.pipe(task, Fx.Effect.runFork);
  return $.run(Command.make({}));
});
function shadows(Fx, Ops, runExit, withEnv, apply) {
  Def.view(h => {
    Fx.Effect.runCallback(task);
    Ops.runFork(task);
    runExit(task);
    withEnv(env)(task);
    apply(task, Effect.runPromise);
    return h.div();
  });
}`;
    expect(inspect(source, false, escape)).toEqual(lintedLines(source));
  });
});
