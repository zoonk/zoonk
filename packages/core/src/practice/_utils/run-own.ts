import { type z } from "zod";
import { type OwnCapability } from "../../teams/access/define-teams-capability";
import { runOwnCapability } from "../../teams/access/run-own-capability";
import { type TeamsAnswer } from "../../teams/access/teams-answer";
import { runVisitorCapability } from "../../teams/try/run-visitor";
import { VISITOR_PLACE } from "../../teams/try/visitor";

/** Runs one of theirs in the middle of a practice, whose page keeps what's on the screen. */
export async function runOwn<Output extends z.ZodType>({
  capability,
  company,
  sent,
}: {
  capability: OwnCapability & { output: Output };
  company: string;
  sent: unknown;
}): Promise<TeamsAnswer<z.output<Output>>> {
  if (company === VISITOR_PLACE) {
    return runVisitorCapability({ capability, sent });
  }

  const outcome = await runOwnCapability({ capability, company, sent });

  return outcome.status === "ready"
    ? { data: capability.output.parse(outcome.data), status: "ready" }
    : outcome;
}
