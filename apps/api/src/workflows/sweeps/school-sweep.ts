import { splitEvenly } from "@zoonk/utils/split-evenly";
import { countSchoolsUseStep, listSchoolsToCountStep } from "./steps/sweep-steps";

const SCHOOLS_A_STEP = 50;

/** The counts our team sees of each school, once a night. */
export async function countSchools(): Promise<number> {
  const schoolIds = await listSchoolsToCountStep();
  const batches = splitEvenly({ items: schoolIds, size: SCHOOLS_A_STEP });

  // One batch after another: each school is a transaction of its own.
  await batches.reduce(
    (earlier, batch) => earlier.then(() => countSchoolsUseStep(batch)),
    Promise.resolve(),
  );

  return schoolIds.length;
}
