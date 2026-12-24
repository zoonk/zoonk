import { type CompanyRefusal } from "../../companies/company-caller";

/**
 * `notFound` is one answer for what isn't there, what isn't theirs and a company they aren't in. `refused`
 * names a reason the screen has words for.
 */
export type TeamsAnswer<Data> =
  | CompanyRefusal
  | { data: Data; status: "ready" }
  | { message: string; status: "invalid" }
  | { reason: string; status: "refused" };

export type Outcome = TeamsAnswer<unknown>;

export const NOT_FOUND = { status: "notFound" } as const satisfies Outcome;

class TeamsStopError extends Error {
  readonly outcome: Outcome;

  constructor(outcome: Outcome) {
    super(`Stopped: ${JSON.stringify(outcome)}`);
    this.name = "TeamsStopError";
    this.outcome = outcome;
  }
}

/** Ends a capability with nothing saved, and says why in a word the screen knows. */
export function refuse(reason: string): never {
  throw new TeamsStopError({ reason, status: "refused" });
}

/** The same for something that isn't there, or isn't theirs. */
export function notThere(): never {
  throw new TeamsStopError(NOT_FOUND);
}

/** Ends a write because another one inside it was refused. */
export function stopWith(outcome: Outcome): never {
  throw new TeamsStopError(outcome);
}

export function toOutcome(error: unknown): Outcome {
  if (error instanceof TeamsStopError) {
    return error.outcome;
  }

  throw error;
}
