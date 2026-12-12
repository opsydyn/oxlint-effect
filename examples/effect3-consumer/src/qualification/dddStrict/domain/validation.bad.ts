import { Effect as E, Schema as S } from "effect";

const Item = S.Struct({ label: S.String });
type Item = typeof Item.Type;

export const trust = (raw: unknown) =>
  // EXPECT: linteffect/no-unvalidated-domain-input
  raw as Item;

export function load(raw: any) {
  // EXPECT: linteffect/no-unvalidated-domain-input
  return <Item>raw;
}

export const unsafe = (raw: unknown) => E.sync(() =>
  // EXPECT: linteffect/no-throwing-decoder-in-effect
  S.decodeUnknownSync(Item)(raw));

const decode = S.decodeUnknownSync(Item);
export const unsafeGenerator = (input: E.Effect<unknown>) => E.gen(function* () {
  const raw = yield* input;
  // EXPECT: linteffect/no-throwing-decoder-in-effect
  return decode(raw);
});

export const parse = (text: string): Item =>
  // EXPECT: linteffect/no-schema-import-as-validation
  JSON.parse(text);

export function accept(text: string) {
  // EXPECT: linteffect/no-schema-import-as-validation
  return JSON.parse(text) as Item;
}
