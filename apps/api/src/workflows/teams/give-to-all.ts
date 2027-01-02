import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { giveOneLotStep, listLotsToGiveStep } from "./steps/giving-steps";

/** A lot after another: they share the company's rows, and nobody waits on the page for the last one. */
export async function giveToAll({
  assignmentId,
  isRedated,
  isRescheduled,
  organizationId,
}: Extract<TeamsJob, { job: "giveToAll" }>): Promise<void> {
  const lots = await listLotsToGiveStep({ assignmentId, organizationId });

  await lots.reduce<Promise<void>>(async (earlier, personIds) => {
    await earlier;
    await giveOneLotStep({ assignmentId, isRedated, isRescheduled, organizationId, personIds });
  }, Promise.resolve());
}
