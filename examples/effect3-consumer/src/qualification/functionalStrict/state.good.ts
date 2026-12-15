export function count(items: readonly number[]) {
  return items.filter(item => item > 0).reduce((sum, item) => sum + item, 0);
}

export function edit(state: Readonly<{ child: Readonly<{ values: readonly number[] }> }>) {
  return { ...state, child: { values: [...state.child.values, 1] } } as const;
}

export type Team = { readonly roster: readonly { readonly name: string }[] };
