import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { settle } from "../_shared/workflow-report";
import { endGivingLawStep, giveLawStep, listWhoWaitsForLawStep } from "./steps/law-steps";

/**
 * To everybody who waited for it, in every company that gave it. One that fails has it from its own next day, which
 * looks for whoever should have it and doesn't.
 */
export async function giveLaw(job: Extract<TeamsJob, { job: "giveLaw" }>): Promise<void> {
  const waiting = await listWhoWaitsForLawStep(job);

  const given = await settle(
    "lawCourseGiving",
    waiting.map((company) => giveLawStep(company)),
  );

  if (given.every(({ status }) => status === "fulfilled")) {
    await endGivingLawStep(job);
  }
}
