import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import * as current from "../src/index";

const root = resolve(import.meta.dir, "..");
const additions = ["no-domain-brand-assertion", "no-raw-schema-domain-id", "no-primitive-domain-return"];
const rules = Object.fromEntries(additions.map(id => [`linteffect/${id}`, "error"]));

function inspect(source: string, selected: object = rules, filename = "domain.ts") {
  const directory = mkdtempSync(join(tmpdir(), "domain-integrity-"));
  try {
    const config = join(directory, "oxlint.json");
    const file = join(directory, filename);
    writeFileSync(file, source);
    writeFileSync(config, JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [{ name: "linteffect", specifier: join(root, "src/index.ts") }],
      rules: selected,
    }));
    const run = spawnSync(join(root, "node_modules/.bin/oxlint"), ["--format", "json", "--config", config, file], {
      cwd: root, encoding: "utf8",
    });
    expect(run.stdout, run.stderr).toContain('"diagnostics"');
    const { diagnostics } = JSON.parse(run.stdout);
    expect(run.status).toBe(diagnostics.length ? 1 : 0);
    return diagnostics.map((d: { code: string; labels: { span: { line: number } }[] }) =>
      `${d.labels[0]!.span.line}:${d.code}`).sort();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe("strict domain integrity", () => {
  for (const [major, policy] of [[4, current], [3, current.effect3]] as const) {
    it(`extends only the opt-in DDD preset for Effect ${major}`, () => {
      expect(Object.entries(policy.dddStrictRules)).toEqual(Object.entries({ ...policy.dddRules, ...rules }));
      expect(policy.dddStrict.rules).toBe(policy.dddStrictRules);
      expect(policy.dddStrict.jsPlugins).toBe(policy.jsPlugins);
      for (const id of Object.keys(rules)) {
        expect(policy.allRules).toHaveProperty(id, "error");
        for (const preset of [policy.ddd, policy.domainModeling, policy.recommended, policy.typeAware]) {
          expect(preset.rules).not.toHaveProperty(id);
        }
      }
    });

    it(`reports only the annotated sites and respects wire boundaries on Effect ${major}`, () => {
      const read = (file: string) => readFileSync(join(root, `examples/effect${major}-consumer/src/qualification/dddStrict`, file), "utf8");
      const bad = read("integrity.bad.ts");
      const expected = bad.split("\n").flatMap((line, index) => {
        const id = line.match(/EXPECT: linteffect\/(.*)/)?.[1];
        return id ? [`${index + 2}:linteffect(${id})`] : [];
      });
      expect(expected).toHaveLength(9);
      expect(inspect(bad, policy.dddStrictRules)).toEqual(expected.sort());
      expect(inspect(read("integrity.good.ts"), policy.dddStrictRules)).toEqual([]);
      expect(inspect(read("main.ts"), policy.dddStrictRules, "main.ts")).toEqual([]);
      expect(inspect(bad, policy.dddRules)).toEqual([]);
    });
  }

  it("distinguishes local declarations from shadowed names and unproven brands", () => {
    const source = `
import { Schema as S } from "effect";
import { Brand, Schema } from "another-library";
const Key = S.String.pipe(S.brand("Key"));
type Key = typeof Key.Type;
type Other = string & Brand.Brand<"Other">;
type Label = typeof S.String.Type;
const label = "a" as Label;
const unrelated = "a" as Other;
const foreign = Schema.Struct({ customerId: Schema.String });
const local = (S: any) => S.Struct({ id: S.String });
function inner() {
  type Key = string;
  return "a" as Key;
}
export const key = (input: string) => input as Key;
export const shown = (input: Key): string => input.toUpperCase();
export function publicText(input: Key): string { const nested = () => input; return "text"; }
`;
    expect(inspect(source)).toEqual(["16:linteffect(no-domain-brand-assertion)"]);
  });

  it("recognises direct subpath imports, static ID keys, and aliases before imports", () => {
    const source = `
const schema = model({ "orderId": text, valid: text, [dynamic]: text });
const Id = text.pipe(mark("Id"));
const cast = "id" as typeof Id.Type;
export const id = (value: typeof Id.Type): string => value;
import { String as text, Struct as model, brand as mark } from "effect/Schema";
`;
    expect(inspect(source)).toEqual([
      "2:linteffect(no-raw-schema-domain-id)", "4:linteffect(no-domain-brand-assertion)",
      "5:linteffect(no-primitive-domain-return)",
    ]);
  });

  it("uses domainPaths as an allowlist and boundaryPaths as independent exclusions", () => {
    const source = readFileSync(join(root, "examples/effect4-consumer/src/qualification/dddStrict/integrity.bad.ts"), "utf8");
    const scoped = (domainPaths: string[], boundaryPaths: string[]) =>
      Object.fromEntries(Object.keys(rules).map(id => [id, ["error", { domainPaths, boundaryPaths }]]));
    expect(inspect(source, scoped([], []))).toEqual([]);
    expect(inspect(source, scoped(["**/domain.ts"], []), "dto.ts")).toEqual([]);
    expect(inspect(source, scoped(["**/*.ts"], ["domain.ts"]))).toEqual([]);
    expect(inspect(source, scoped(["**/main.ts"], []), "main.ts")).toHaveLength(9);
  });

  it("uses type imports as brand evidence, never as schema values", () => {
    const source = `
import type { Brand as B } from "effect/Brand";
import type { Schema as Types } from "effect";
import * as Fx from "effect";
type Serial = bigint & B<"Serial">;
const record = Fx.Schema.Struct({ serial_id: Fx.Schema.BigInt, label: Fx.Schema.String });
const serial: Serial = 1n as Serial;
export default function read(): bigint { return serial; }
const privateRead = (): bigint => serial;
const typeOnly = Types.Struct({ id: Types.String });
`;
    expect(inspect(source)).toEqual([
      "6:linteffect(no-raw-schema-domain-id)", "7:linteffect(no-domain-brand-assertion)",
      "8:linteffect(no-primitive-domain-return)",
    ]);
  });
});
