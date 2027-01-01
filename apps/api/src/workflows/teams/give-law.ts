import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { settle } from "../_shared/workflow-report";
import { endGivingLawStep, giveLawStep, listWhoWaitsForLawStep } from "./steps/law-steps";

/** To everybody who waited for it, in every company that gave it. */
export async function giveLaw(job: Extract<TeamsJob, { job: "giveLaw" }>): Promise<void> {
  try {
    const waiting = await listWhoWaitsForLawStep(job);

    await settle(
      "lawCourseGiving",
      waiting.map((company) => giveLawStep(company)),
    );
  } finally {
    await endGivingLawStep(job);
  }
}
