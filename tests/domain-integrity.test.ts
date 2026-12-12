import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import * as current from "../src/index";

const root = resolve(import.meta.dir, "..");
const aggregates = ["no-direct-aggregate-mutation", "no-aggregate-state-overlay", "no-public-aggregate-setter"];
const contexts = ["no-cross-context-internal-import", "no-infrastructure-in-domain", "no-transport-model-in-domain"];
const additions = [
  "no-domain-brand-assertion", "no-raw-schema-domain-id", "no-primitive-domain-return",
  "no-optional-state-payload", "no-state-boolean-cluster", "require-exhaustive-domain-match",
  ...aggregates, ...contexts,
  "no-domain-ambient-io", "no-domain-nondeterminism", "no-runtime-in-domain",
  "no-untyped-service-error-channel", "no-generic-error-union-member", "no-domain-defect-for-expected-failure",
  "no-command-boolean-mode", "no-unstructured-domain-event", "no-write-in-query",
  "no-unvalidated-domain-input", "no-throwing-decoder-in-effect", "no-schema-import-as-validation",
];
const rules = Object.fromEntries(additions.map(id => [`linteffect/${id}`, "error"]));

function inspect(source: string, selected: object = rules, filename = "domain.ts") {
  const directory = mkdtempSync(join(tmpdir(), "domain-integrity-"));
  try {
    const config = join(directory, "oxlint.json");
    const file = join(directory, filename);
    mkdirSync(dirname(file), { recursive: true });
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

describe("strict domain models", () => {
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

    it.each([
      ["integrity", 9], ["states", 11], ["aggregates", 12], ["contexts/orders/domain/submit", 6],
      ["domain/approval", 9],
      ["domain/lookup", 7],
      ["domain/messages", 6],
      ["domain/validation", 6],
    ] as const)(`reports only annotated %s sites on Effect ${major}`, (pair, count) => {
      const read = (file: string) => readFileSync(join(root, `examples/effect${major}-consumer/src/qualification/dddStrict`, file), "utf8");
      const bad = read(`${pair}.bad.ts`);
      const expected = bad.split("\n").flatMap((line, index) => {
        const id = line.match(/EXPECT: linteffect\/(.*)/)?.[1];
        return id ? [`${index + 2}:linteffect(${id})`] : [];
      });
      expect(expected).toHaveLength(count);
      expect(inspect(bad, policy.dddStrictRules, `${pair}.bad.ts`)).toEqual(expected.sort());
      expect(inspect(read(`${pair}.good.ts`), policy.dddStrictRules, `${pair}.good.ts`)).toEqual([]);
      expect(inspect(read("main.ts"), policy.dddStrictRules, "main.ts")).toEqual([]);
      expect(inspect(bad, policy.dddRules, `${pair}.bad.ts`)).toEqual([]);
    });
  }

  it("distinguishes synchronous execution from construction, recovery and shadowing", () => {
    const source = `import * as Fx from "effect";
import { decodeSync as read } from "effect/Schema";
const factory = read(Model);
Fx.Effect.sync(() => factory(data));
Fx.Effect.map(work, value => read(Model)(value));
Fx.Effect.try(() => read(Model)(data));
Fx.Effect.sync(() => read(Model));
Fx.Effect.sync(() => () => read(Model)(data));
Fx.Effect.sync(() => { try { return factory(data); } catch { return fallback; } });
const shadow = (read: any) => Fx.Effect.sync(() => read(Model)(data));
const foreign = (Fx: any) => Fx.Effect.sync(() => factory(data));
factory(data);`;
    expect(inspect(source, rules, "domain/decode.ts")).toEqual([
      "4:linteffect(no-throwing-decoder-in-effect)", "5:linteffect(no-throwing-decoder-in-effect)",
    ]);
    expect(inspect(source, rules, "domain/main.ts")).toEqual([]);
    expect(inspect(source, rules, "adapter.ts")).toEqual([]);
  });

  it("checks decoder callbacks and eager success construction without flagging guarded decoding", () => {
    const source = `import { Effect as E, Schema as S } from "effect";
const decode = S.decodeUnknownSync(Model);
E.map(task, decode);
E.map(S.decodeSync(Model));
E.succeed(decode(raw));
E.fn("load")(function* () { return decode(raw); });
E.try({ try: () => decode(raw), catch: cause => ({ cause }) });
E.succeed(decode);
const rawJson = (text: string): unknown => JSON.parse(text);
function stage(text: string): unknown { return JSON.parse(text); }
E.succeed(JSON.parse(text));
const label = JSON.parse(text).label;
export const data = JSON.parse(text);
const factory = E.sync(() => S.decodeUnknownSync(Model));
const other = { decodeSync: (model: any) => (value: any) => value };
E.sync(() => other.decodeSync(Model)(raw));`;
    expect(inspect(source, rules, "domain/input.ts")).toEqual([
      "11:linteffect(no-schema-import-as-validation)", "12:linteffect(no-schema-import-as-validation)",
      "13:linteffect(no-schema-import-as-validation)", "3:linteffect(no-throwing-decoder-in-effect)",
      "4:linteffect(no-throwing-decoder-in-effect)", "5:linteffect(no-throwing-decoder-in-effect)",
      "6:linteffect(no-throwing-decoder-in-effect)",
    ]);
  });

  it("checks actual JSON uses, not decoder presence elsewhere or unrelated bindings", () => {
    const source = `import { Schema as S } from "effect";
interface Item { label: string }
const staged: unknown = JSON.parse(text);
const checked = S.decodeUnknownEffect(Model)(JSON.parse(text));
const unrelated = S.decodeUnknownEffect(Model)(other);
const unsafe: Item = JSON.parse(text);
const local = (JSON: any) => JSON.parse(text);
const passthrough = (raw: unknown) => raw as unknown;
const typed = (item: Item) => item as Item;
const asserted = (value: unknown) => value as Item;`;
    expect(inspect(source, rules, "domain/input.ts")).toEqual([
      "10:linteffect(no-unvalidated-domain-input)", "6:linteffect(no-schema-import-as-validation)",
    ]);
    const selected = { "linteffect/no-unvalidated-domain-input": ["error", { domainPaths: ["models/**"] }] };
    expect(inspect(source.split("\n").slice(1).join("\n"), selected, "models/input.ts")).toEqual([
      "9:linteffect(no-unvalidated-domain-input)",
    ]);
  });

  it("distinguishes applied Ref writes from factories and rejects empty event contracts", () => {
    const source = `import { Ref, Schema, pipe } from "effect";
/** @domainEvent */
interface Blank {}
/** @domainEvent */
const Empty = Schema.Struct({});
/** @domainEvent */
type PartialEvent = { kind?: "Paid" };
/** @domainEvent */
const Open = Schema.Struct({ ...fields });
/** @query */
function read() {
  Ref.set(0)(count);
  count.pipe(Ref.update(increment));
  pipe(count, Ref.set(1));
  return Ref.update(increment);
}`;
    const selected = { ...rules, "linteffect/no-write-in-query": ["error", { domainPaths: ["model/**"] }] };
    expect(inspect(source, rules, "domain/summary.ts")).toEqual([
      "12:linteffect(no-write-in-query)", "13:linteffect(no-write-in-query)", "14:linteffect(no-write-in-query)",
      "3:linteffect(no-unstructured-domain-event)", "5:linteffect(no-unstructured-domain-event)",
      "7:linteffect(no-unstructured-domain-event)",
    ]);
    expect(inspect(source, selected, "model/summary.ts")).toHaveLength(3);
  });

  it("requires explicit roles and respects shadowing, opaque records and deferred work", () => {
    const source = `import { Ref as R, Schema as S } from "effect";
import { set as replace } from "effect/Ref";
/** @command */
type Options = { force?: boolean; verified: boolean };
interface OtherCommand { force: boolean }
/** @domainEvent */
type Event = { _tag: "Created"; name: string };
/** @domainEvent */
interface Open { type: string }
/** @domainEvent */
const Closed = S.Struct({ type: S.Literal("Closed") });
/** @domainEvent */
type Imported = External;
/** @query */
const inspect = () => {
  const deferred = () => R.set(count, 0);
  const shadow = (R: any) => R.update(count, fn);
  const partial = R.set(0);
  cache.set(key, value);
  return replace(count, 0);
};
function query() { return R.set(count, 0); }`;
    expect(inspect(source, rules, "domain/orders.ts")).toEqual([
      "20:linteffect(no-write-in-query)", "4:linteffect(no-command-boolean-mode)",
      "9:linteffect(no-unstructured-domain-event)",
    ]);
    expect(inspect(source, rules, "domain/main.ts")).toEqual([]);
    expect(inspect(source, rules, "adapter.ts")).toEqual([]);
  });

  it("reports a shared service shape once and ignores unrelated shapes and channels", () => {
    const source = `import { Context as C, Effect as E } from "effect";
interface Shape { read(): E.Effect<string, Error> }
class A extends C.Service<A, Shape>()("A") {}
class B extends C.Service<B, Shape>()("B") {}
interface Other { read(): E.Effect<string, unknown> }
type Input = E.Effect<string, never, Error>;
export interface Wire { source: Promise<Error> }`;
    expect(inspect(source, rules, "domain/service.ts")).toEqual(["2:linteffect(no-untyped-service-error-channel)"]);
  });

  it("resolves error bindings and leaves unrelated defects and payloads alone", () => {
    const source = `import { Effect as E, Data as D } from "effect";
import type { Effect as Program } from "effect/Effect";
class Denied extends D.TaggedError("Denied")<{ key: string }> {}
type Failures = Denied | Error;
export type API = { check: Program<void, unknown> };
type Task = Program<void, Failures>;
const escalate = E.fail(new Denied({ key })).pipe(E.orDie);
type Payload = Program<Denied | Error, never>;
type Other<Error> = Program<void, Denied | Error>;
const local = (E: any) => E.die(new Denied({ key }));
const defect = E.die(new Error());
const opaque = E.orDie(work);
class Fake {}
const foreign = E.die(new Fake());`;
    expect(inspect(source, rules, "domain/check.ts")).toEqual([
      "5:linteffect(no-untyped-service-error-channel)", "6:linteffect(no-generic-error-union-member)",
      "7:linteffect(no-domain-defect-for-expected-failure)",
    ]);
    expect(inspect(source, rules, "domain/main.ts")).toEqual([]);
    expect(inspect(source, rules, "adapter.ts")).toEqual([]);
  });

  it("distinguishes ambient decisions from injected lookalikes and deferred runners", () => {
    const source = `import * as Fx from "effect";
import * as E from "effect/Effect";
const run = E.runSyncWith(ctx);
function injected(Date: any, Math: any, fetch: any, process: any, E: any) {
  return [Date.now(), Math.random(), fetch(url), process.env, E.runSync(task)];
}
const adapter = { runSync: work, fetch: request };
adapter.runSync(adapter.fetch(url));
Fx.Effect.runSyncWith(ctx)(task);
E["runFork"](task);
globalThis.fetch(url);
Date();
performance.now();
crypto.getRandomValues(bytes);
localStorage.getItem(key);
setTimeout(work, 10);
new Date(0);
import { Runtime as R } from "effect";
const legacy = R.runSync(runtime);
R.runSync(runtime)(task);`;
    expect(inspect(source, rules, "domain/decision.ts")).toEqual([
      "10:linteffect(no-runtime-in-domain)", "11:linteffect(no-domain-ambient-io)",
      "12:linteffect(no-domain-nondeterminism)", "13:linteffect(no-domain-nondeterminism)",
      "14:linteffect(no-domain-nondeterminism)", "15:linteffect(no-domain-ambient-io)",
      "16:linteffect(no-domain-ambient-io)", "20:linteffect(no-runtime-in-domain)",
      "9:linteffect(no-runtime-in-domain)",
    ]);
    expect(inspect(source, rules, "domain/main.ts")).toEqual([]);
    expect(inspect(source, rules, "adapter.ts")).toEqual([]);
    const pure = "const decide = () => Math.random();";
    expect(inspect(pure, rules, "domain/decision.ts")).toEqual([]);
    const selected = { "linteffect/no-domain-nondeterminism": ["error", { domainPaths: ["model/**"] }] };
    expect(inspect(pure, selected, "model/decision.ts")).toEqual(["1:linteffect(no-domain-nondeterminism)"]);
  });

  it("normalizes relative paths and checks module edges, not arbitrary strings or similarly named folders", () => {
    const source = `import { Effect } from "effect";
import type { Item } from "../internal/item";
export * from "../../catalog/public";
import "../../catalog/internalized/foo";
export * from "../../catalog/./internal/price";
import "../infrastructure/../domain/query";
const store = import("../infrastructure/store");
import { type Payload } from "../transport/body";
const load = (path: string) => import(path);
const text = "../infrastructure/store";
import "third-party/transport/protocol";
import "@vendor/contexts/catalog/internal/helpers";
import "../transporter/client";
export * as catalog from "../../catalog/internal";`;
    expect(inspect(source, rules, "contexts/orders/domain/submit.ts")).toEqual([
      "14:linteffect(no-cross-context-internal-import)", "5:linteffect(no-cross-context-internal-import)",
      "7:linteffect(no-infrastructure-in-domain)", "8:linteffect(no-transport-model-in-domain)",
    ]);
    expect(inspect(source, rules, "app/orders/handler.ts")).toEqual([]);
    expect(inspect(source, rules, "contexts/orders/domain/main.ts")).toEqual([]);
    expect(inspect(source.slice(source.indexOf("\n")), rules, "contexts/orders/domain/submit.ts")).toEqual([]);
  });

  it("protects directory entry points but ignores shared ancestor names and resolved public paths", () => {
    const source = `import { Effect } from "effect";
import "./local";
import "../infrastructure";
import "../transport";
import "../../billing/internal/../public";
import "../../billing/internal";
import "../internal/public";
import type { Entity } from "../domain/transport-types";`;
    expect(inspect(source, rules, "infrastructure/apps/contexts/orders/domain/model.ts")).toEqual([
      "3:linteffect(no-infrastructure-in-domain)", "4:linteffect(no-transport-model-in-domain)",
      "6:linteffect(no-cross-context-internal-import)",
    ]);
  });

  it("supports configured context roots, adapter and wire modules in pure models", () => {
    const source = `import "@shop/orders/internal/discounts";
import "@shop/billing/internal/rates";
import "@shop/billing";
import { db } from "@company/sql";
import type { Request } from "@api/messages/v1";
export * from "../adapters/store";
export * from "../infrastructure/store";
export * from "../transport/body";
import "@company/sqlite";
import type { TransportDTO } from "./types";`;
    const selected = (domainPaths: string[], boundaryPaths: string[] = [], disabled = false) => {
      const options = {
        contextRoots: ["modules", "@shop"],
        infrastructurePaths: ["@company/sql", "modules/*/adapters/**"],
        transportPaths: ["@api/messages/**"],
      };
      return Object.fromEntries(contexts.map((id, index) => {
        const [key, paths] = Object.entries(options)[index]!;
        return [`linteffect/${id}`, ["error", { domainPaths, boundaryPaths, [key]: disabled ? [] : paths }]];
      }));
    };
    const file = "modules/orders/model/submit.ts";
    const include = ["modules/*/model/**"];
    expect(inspect(source, selected(include), file)).toEqual([
      "2:linteffect(no-cross-context-internal-import)", "4:linteffect(no-infrastructure-in-domain)",
      "5:linteffect(no-transport-model-in-domain)", "6:linteffect(no-infrastructure-in-domain)",
    ]);
    expect(inspect(source, selected([]), file)).toEqual([]);
    expect(inspect(source, selected(include, ["**/submit.ts"]), file)).toEqual([]);
    expect(inspect(source, selected(include, [], true), file)).toEqual([]);
    expect(inspect(source, selected(include), "modules/orders/adapters/store.ts")).toEqual([]);
  });

  it("uses local aggregate bindings and respects domain and boundary scope", () => {
    const source = `import type { Entity as Account } from "./models";
class Wallet {
  balance = 1;
  setBalance(next: number) { this.balance = next; }
}
function update(account: Account, patch: Partial<Account>, wallet: Wallet) {
  account.details.name = "new";
  wallet.balance -= 1;
  return { ...account, ...patch };
}
function nested() {
  interface Wallet { balance: number }
  const wallet: Wallet = { balance: 0 };
  wallet.balance++;
}`;
    const configured = (domainPaths: string[]) => Object.fromEntries(aggregates.map(id =>
      [`linteffect/${id}`, ["error", { aggregateTypes: ["Account", "Wallet"], domainPaths }]]));
    expect(inspect(source, configured(["*.ts"]))).toEqual([
      "4:linteffect(no-public-aggregate-setter)",
      "7:linteffect(no-direct-aggregate-mutation)",
      "8:linteffect(no-direct-aggregate-mutation)",
      "9:linteffect(no-aggregate-state-overlay)",
    ]);
    expect(inspect(source, configured([]))).toEqual([]);
    expect(inspect(source, configured(["*.ts"]), "main.ts")).toEqual([]);
    expect(inspect(source, rules)).toEqual([]);
  });

  it("keeps owned transitions, drafts, projections and shadowed helpers clean", () => {
    const source = `import { Effect } from "effect";
/** @aggregate */
class Wallet {
  balance = 1;
  private setBalance(next: number) { this.balance = next; }
  protected set amount(next: number) { this.balance = next; }
  setLimit(next: number) { if (next > 0) this.balance = next; }
  static reset(wallet: Wallet) { wallet.balance = 0; }
  add() { this.balance++; }
}
/** A draft of the @aggregate Wallet. */
class Draft {
  balance = 1;
  setBalance(next: number) { this.balance = next; }
}
function project(wallet: Wallet, draft: Draft, Object: any) {
  wallet.add();
  draft.balance++;
  Object.assign(wallet, draft);
  const clone = { ...wallet };
  const view = { ...wallet, label: "Available" };
  const defaults = { balance: 0, ...wallet };
  const copy = { ...draft, balance: 1 };
  const shadow = (wallet: Draft) => wallet.balance++;
  wallet["balance"]++;
  return { ...wallet, ["balance"]: 0 };
}`;
    expect(inspect(source)).toEqual(["25:linteffect(no-direct-aggregate-mutation)", "26:linteffect(no-aggregate-state-overlay)"]);
  });

  it("checks constructor properties and setter fields without flagging additive literals", () => {
    const source = `import { Effect } from "effect";
/**
 * @aggregate
 */
export class Basket {
  constructor(public quantity = 0) {}
  setQuantity = (next: number) => this.quantity = next;
  #setValue(next: number) { this.quantity = next; }
  set validated(next: number) { this.quantity = Math.max(0, next); }
}
const basket: Basket = new Basket();
const display = { ...basket, ...{ label: "Quantity" } };
const copy = Object.assign({}, basket);
const replacement = { ...basket, quantity: 0 };
const override = Object.assign({}, basket, { quantity: 10 });
const key = "x";
const unproven = { ...basket, [key]: "y" };`;
    expect(inspect(source)).toEqual([
      "14:linteffect(no-aggregate-state-overlay)", "15:linteffect(no-aggregate-state-overlay)",
      "7:linteffect(no-public-aggregate-setter)",
    ]);
  });

  it("reports the actual overwrite once, not each wrapper that copies it", () => {
    const source = `import { Effect } from "effect";
/** @aggregate */
type Invoice = { amount: number };
const review = (invoice: Invoice) => ({
  ...{ ...invoice, amount: 0 }
});
const copy = (invoice: Invoice) => Object.assign({},
  { ...invoice, amount: 0 }
);`;
    expect(inspect(source)).toEqual(["5:linteffect(no-aggregate-state-overlay)", "8:linteffect(no-aggregate-state-overlay)"]);
  });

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

  it("checks pure declarations only in configured paths; excludes boundaries and independent flags", () => {
    const source = `
type Review = { state: "Open" | "Closed"; closedBy?: string; note?: string };
interface Dialog { isOpen: boolean; isClosed: boolean }
type Permissions = { canApprove: boolean; canReject: boolean; enabled: boolean };
type Fact = { status: string; error?: string; data?: string };
type Approved = { _tag: "Approved"; approvedBy?: string };
`;
    const scoped = Object.fromEntries(Object.keys(rules).map(id => [id, ["error", { domainPaths: ["**/*.ts"] }]]));
    expect(inspect(source)).toEqual([]);
    expect(inspect(source, scoped)).toEqual([
      "2:linteffect(no-optional-state-payload)", "3:linteffect(no-state-boolean-cluster)",
    ]);
    expect(inspect(source, scoped, "main.ts")).toEqual([]);
  });

  it("resolves imported APIs without guessing open, partial or shadowed decisions", () => {
    const source = `
import { Match, Schema } from "elsewhere";
import * as Fx from "effect";
import { Struct, Boolean as Flag } from "effect/Schema";
import { value, tag, orElse } from "effect/Match";
type State = { _tag: "Open" } | { _tag: "Closed" };
const direct = (state: State) => value(state).pipe(tag("Open", yes), orElse(no));
const nested = Fx.Match.type<State>().pipe(Fx.Match.tag("Closed", yes), Fx.Match.orElse(no));
const flags = Struct({ enabled: Flag, disabled: Flag });
const open = (s: State | { _tag: string }) => value(s).pipe(tag("Open", yes), orElse(no));
const partial = (s: State) => value(s).pipe(Fx.Match.when(predicate, yes), orElse(no));
const local = (value: any, s: State) => value(s).pipe(tag("Open", yes), orElse(no));
const foreign = Match.type<State>().pipe(Match.tag("Open", yes), Match.orElse(no));
const foreignSchema = Schema.Struct({ enabled: Schema.Boolean, disabled: Schema.Boolean });
const unrelated = (s: State) => value(s).pipe(tag("Open", yes), other.orElse(no));
const notFlags = Struct({ enabled: Flag, disabled: Fx.Schema.Literal(false) });
`;
    expect(inspect(source)).toEqual([
      "7:linteffect(require-exhaustive-domain-match)", "8:linteffect(require-exhaustive-domain-match)",
      "9:linteffect(no-state-boolean-cluster)",
    ]);
  });

  it("requires the real pipe binding and skips opaque schema members and optional tags", () => {
    const source = `
import { Match as M, Schema as S, pipe as run } from "effect";
const yes = S.TaggedStruct("Yes", {});
const no = S.TaggedStruct("No", {});
const Known = S.Union([yes, no]);
const Open = S.Union([yes, no, other]);
type Answer = typeof Known.Type;
const bad = (s: Answer) => run(M.value(s), M.tag("Yes", ok), M.orElse(reject));
const local = (run: any, s: Answer) => run(M.value(s), M.tag("Yes", ok), M.orElse(reject));
const unknown = (s: typeof Open.Type) => M.value(s).pipe(M.tag("Yes", ok), M.orElse(reject));
const optional = M.type<{ _tag?: "Yes" } | { _tag: "No" }>().pipe(M.tag("Yes", ok), M.orElse(reject));
const opaque = S.Struct({ ...input, active: S.Boolean, inactive: S.Boolean });
const boundary = S.Struct({ state: S.String, data: S.optional(S.String) });
`;
    expect(inspect(source)).toEqual(["8:linteffect(require-exhaustive-domain-match)"]);
  });
});
