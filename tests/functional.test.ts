import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import * as current from "../src/index";

function lint(source: string) {
  const folder = mkdtempSync(join(tmpdir(), "functional-strict-"));
  try {
    const config = join(folder, "config.json");
    const file = join(folder, "fixture.ts");
    writeFileSync(file, source);
    writeFileSync(
      config,
      JSON.stringify({
        categories: { correctness: "off" },
        jsPlugins: [{ name: "linteffect", specifier: resolve("src/index.ts") }],
        rules: current.functionalStrictRules,
      }),
    );
    const run = spawnSync(resolve("node_modules/.bin/oxlint"), ["-c", config, "-f", "json", file], {
      encoding: "utf8",
    });
    const { diagnostics } = JSON.parse(run.stdout);
    expect(run.status, run.stderr).toBe(diagnostics.length ? 1 : 0);
    return diagnostics
      .map((d: { labels: { span: { line: number } }[] }) => d.labels[0]!.span.line)
      .sort((a: number, b: number) => a - b);
  } finally {
    rmSync(folder, { force: true, recursive: true });
  }
}

test("functional strict is opt-in on both versions", () => {
  for (const policy of [current, current.effect3]) {
    expect(policy.functionalStrict.rules).toBe(policy.functionalStrictRules);
    for (const id of Object.keys(policy.functionalStrictRules)) {
      expect(policy.allRules).toHaveProperty(id, "error");
      expect(policy.recommendedRules).not.toHaveProperty(id);
      expect(policy.dddStrictRules).not.toHaveProperty(id);
    }
  }
});

test("checks nested types through shallow wrappers and across containers", () => {
  expect(
    lint(`type A = Readonly<{ dog: { name: string } }>;
type B = readonly [string, number[]];
type C = ReadonlyMap<string, { tags: readonly string[] }>;
type D = Readonly<{ roster: ReadonlyArray<{ readonly id: string }> }>;
type E = { readonly [key: string]: readonly [number, string] };
type F = { -readonly [K in keyof D]: D[K] };
class G { constructor(public value: string) {} }
class H { readonly id = 1; count = 2; }
type I = Readonly<Record<string, { readonly names: readonly string[] }>>;`),
  ).toEqual([1, 2, 3, 6, 7, 8]);
});

test("rejects writes and guards without imports and leaves unrelated receivers alone", () => {
  expect(
    lint(`function run(map: Map<string, number>, list: readonly number[]) {
  map["set"]("x", 2);
  list["push"](3);
  Object.assign(map, {});
  delete state.user.name;
  state.user.name ??= "A";
  for (const x of list) consume(x);
  if (list.length) return;
  try { open(); } catch { close(); }
  HashMap.set(map, "a", 1);
  { const map = service; map.set("k", 2); }
  return list.toSorted();
}`),
  ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
});
