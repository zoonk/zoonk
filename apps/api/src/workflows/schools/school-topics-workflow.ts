import { settle } from "../_shared/workflow-report";
import { nameSchoolTopicsStep, takeSchoolTopicsStep } from "./steps/school-topic-steps";

/** One that fails is taken again by the night's sweep, and its topics show their own words until then. */
export async function nameOwedTopics(): Promise<number> {
  const batches = await takeSchoolTopicsStep();

  await settle(
    "nameSchoolTopics",
    batches.map((batch) => nameSchoolTopicsStep(batch)),
  );

  return batches.length;
}

/** Short names and pictures for the topics of a curriculum a school just brought. */
export async function schoolTopicsWorkflow(): Promise<{ batches: number }> {
  "use workflow";

  return { batches: await nameOwedTopics() };
}
