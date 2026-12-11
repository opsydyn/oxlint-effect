import { Match } from "effect";
import { type Access, type Review, label } from "./states.good";

// @ts-expect-error An approval requires its payload.
label({ _tag: "Approved" });
// @ts-expect-error Opposite flags cannot both be true.
const invalid: Access = { active: true, inactive: true };
void invalid;
const partial = Match.type<Review>().pipe(Match.tag("Approved", () => 1));
// @ts-expect-error Pending and Rejected must be handled before exhaustive.
Match.exhaustive(partial);
