import { type z } from "zod";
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

/** Only for what the capability's runner answered, which is already what its `output` parsed. */
export function typed<Output extends z.ZodType>(
  _capability: { output: Output },
  outcome: Outcome,
): TeamsAnswer<z.output<Output>> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability's own `output` parsed it.
  return outcome as TeamsAnswer<z.output<Output>>;
}

class TeamsStopError extends Error {
  readonly outcome: Outcome;

  constructor(outcome: Outcome) {
    super(`Stopped: ${JSON.stringify(outcome)}`);
    this.name = "TeamsStopError";
    this.outcome = outcome;
  }
}

export function refuse(reason: string): never {
  throw new TeamsStopError({ reason, status: "refused" });
}

export function notThere(): never {
  throw new TeamsStopError(NOT_FOUND);
}

export function stopWith(outcome: Outcome): never {
  throw new TeamsStopError(outcome);
}

export function toOutcome(error: unknown): Outcome {
  if (error instanceof TeamsStopError) {
    return error.outcome;
  }

  throw error;
}
