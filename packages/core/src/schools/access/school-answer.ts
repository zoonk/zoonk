/**
 * `notFound` is one answer for what isn't there and what isn't theirs. `held` is kept for the office, and
 * `refused` names a reason the screen has words for, with what's there `now` when somebody else changed it, and
 * whose `name` those words say.
 */
export type SchoolAnswer<Data> =
  | { data: Data; status: "ready" }
  | { message: string; status: "invalid" }
  | { name?: string; now?: unknown; reason: string; status: "refused" }
  | { status: "held" | "notFound" | "secondStepNeeded" | "signedOut" };

export type Outcome = SchoolAnswer<unknown>;

export const NOT_FOUND: Outcome = { status: "notFound" };

/** The same key came before with something else in it. */
export const ALREADY_SENT: Outcome = { reason: "alreadySent", status: "refused" };
