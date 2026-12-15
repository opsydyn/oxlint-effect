// EXPECT: linteffect/require-deep-readonly
export function count(items: number[]) {
  // EXPECT: linteffect/no-reassignment
  let total = 0;
  // EXPECT: linteffect/no-imperative-control-flow
  try {
    // EXPECT: linteffect/no-imperative-control-flow
    for (const item of items) {
      // EXPECT: linteffect/no-imperative-control-flow
      // EXPECT: linteffect/no-reassignment
      if (item > 0) total += item;
    }
  // EXPECT: linteffect/no-reassignment
  } catch { total = -1; }
  // EXPECT: linteffect/no-imperative-control-flow
  return total > 0 ? total : 0;
}

// EXPECT: linteffect/require-deep-readonly
// EXPECT: linteffect/require-deep-readonly
export function edit(state: Readonly<{ child: { values: Array<number> } }>) {
  // EXPECT: linteffect/no-mutable-collections
  state.child.values.push(1);
  // EXPECT: linteffect/no-reassignment
  state.child.values[0]++;
  // EXPECT: linteffect/no-mutable-collections
  const ids = new Set<number>();
  // EXPECT: linteffect/no-mutable-collections
  ids.add(1);
  // EXPECT: linteffect/no-mutable-collections
  const lookup = new Map<number, string>();
  // EXPECT: linteffect/no-mutable-collections
  lookup.set(1, "one");
}

// EXPECT: linteffect/require-deep-readonly
export type Team = { readonly roster: readonly { name: string }[] };
