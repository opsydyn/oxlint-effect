import { Runtime, Effect as E } from "effect";
import { runSync as execute } from "effect/Effect";

export function approve() {
  // EXPECT: linteffect/no-domain-ambient-io
  const region = process.env.REGION;
  // EXPECT: linteffect/no-domain-ambient-io
  console.log(region);
  // EXPECT: linteffect/no-domain-ambient-io
  const response = fetch("/rates");
  // EXPECT: linteffect/no-domain-nondeterminism
  const at = Date.now();
  // EXPECT: linteffect/no-domain-nondeterminism
  const sample = Math.random();
  // EXPECT: linteffect/no-domain-nondeterminism
  const reference = crypto.randomUUID();
  // EXPECT: linteffect/no-runtime-in-domain
  const fee = execute(E.succeed(250));
  // EXPECT: linteffect/no-runtime-in-domain
  const total = Runtime.runSync(Runtime.defaultRuntime)(E.succeed(fee));
  // EXPECT: linteffect/no-runtime-in-domain
  const receipt = E.runPromise(E.succeed({ total, reference }));
  return { at, sample, response, receipt };
}
