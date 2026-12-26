import { settle } from "../_shared/workflow-report";
import { takeSchoolDraftsStep, writeSchoolDraftStep } from "./steps/school-draft-steps";

/** One call for each draft, all at once: a teacher reads the first while the others are written. */
export async function writeOwedDrafts(): Promise<number> {
  const drafts = await takeSchoolDraftsStep();

  await settle(
    "writeSchoolDraft",
    drafts.map((draft) => writeSchoolDraftStep(draft)),
  );

  return drafts.length;
}

/** Writes the report comments teachers asked for a first draft of. */
export async function schoolDraftsWorkflow(): Promise<{ written: number }> {
  "use workflow";

  return { written: await writeOwedDrafts() };
}
