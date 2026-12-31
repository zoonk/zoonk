import { splitEvenly } from "@zoonk/utils/split-evenly";
import { settleEach } from "../_shared/workflow-report";
import { forgetSchoolLists } from "../schools/forget-school-lists";
import { writeOwedDrafts } from "../schools/school-drafts-workflow";
import { nameOwedTopics } from "../schools/school-topics-workflow";
import { oweAllTalliesStep } from "../schools/steps/school-result-steps";
import { tellTrialsEnding, tendSchoolBills } from "../schools/tend-school-bills";
import { tendRecords } from "../schools/tend-school-records";
import {
  countSchoolsUseStep,
  listSchoolsToCountStep,
  tellCostlySchoolsStep,
} from "./steps/sweep-steps";

const SCHOOLS_A_STEP = 50;

/** The counts our team sees of each school, once a night. */
async function countSchools(): Promise<number> {
  const schoolIds = await listSchoolsToCountStep();
  const batches = splitEvenly({ items: schoolIds, size: SCHOOLS_A_STEP });

  // One batch after another: each school is a transaction of its own.
  await batches.reduce(
    (earlier, batch) => earlier.then(() => countSchoolsUseStep(batch)),
    Promise.resolve(),
  );

  return schoolIds.length;
}

/** One failing doesn't stop the others. */
export async function sweepSchools(): Promise<void> {
  await settleEach({
    aiCosts: tellCostlySchoolsStep(),
    bills: tendSchoolBills(),
    counts: countSchools(),
    drafts: writeOwedDrafts(),
    lists: forgetSchoolLists(),
    records: tendRecords(),
    results: oweAllTalliesStep(),
    topics: nameOwedTopics(),
    trials: tellTrialsEnding(),
  });
}
