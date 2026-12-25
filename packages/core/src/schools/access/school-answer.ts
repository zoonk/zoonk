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

/** What a page makes of an answer. Null stays null, and what isn't ready is said as it came. */
export async function answerWith<Seen, Made>(
  answer: SchoolAnswer<Seen | null>,
  make: (seen: Seen) => Made | Promise<Made>,
): Promise<SchoolAnswer<Made | null>> {
  if (answer.status !== "ready") {
    return answer;
  }

  return { data: answer.data === null ? null : await make(answer.data), status: "ready" };
}

export type Outcome = SchoolAnswer<unknown>;

export const NOT_FOUND: Outcome = { status: "notFound" };

/** The same key came before with something else in it. */
export const ALREADY_SENT: Outcome = { reason: "alreadySent", status: "refused" };
