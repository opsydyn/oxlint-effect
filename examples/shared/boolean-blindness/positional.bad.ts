const submit = (order: string, notify: boolean, expedite = false) => ({ order, notify, expedite });

// EXPECT: linteffect/no-positional-boolean-literal
export const notified = submit("order-1", true);
// EXPECT: linteffect/no-positional-boolean-literal
export const silent = submit("order-2", false);

// EXPECT: linteffect/no-positional-boolean-literal
export const submitLater = (send?: typeof submit) => send?.("order-3", true);

class Submission {
  constructor(readonly order: string, readonly notify: boolean) {}
}

// EXPECT: linteffect/no-positional-boolean-literal
export const submission = new Submission("order-4", false);
