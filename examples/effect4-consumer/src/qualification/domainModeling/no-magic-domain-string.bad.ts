import { Effect } from "effect";
// linteffect/no-magic-domain-string: all four equality operators and either side.
export const strict = (status: string) => status === "approved";
export const loose = (status: string) => status == "approved";
export const different = (status: string) => status !== "approved";
export const looseDifferent = (status: string) => status != "approved";
export const reversed = (status: string) => "approved" === status;
// Ordinary raw strings still warn inside the configured domain.
export const label = (text: string) => text === "hello";
export const task = Effect.succeed(42);
