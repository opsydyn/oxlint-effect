import { submit } from "./domain/submit.good";
import { save } from "./infrastructure/store";
import type { SubmitBody } from "./transport/body";

declare const body: SubmitBody;
// @ts-expect-error A transport record is not a domain command.
submit(body, save);
// @ts-expect-error The ID must be decoded before entering the domain.
submit(body.order_id, save);
