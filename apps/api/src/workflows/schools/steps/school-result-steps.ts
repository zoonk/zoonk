import {
  oweAllTallies,
  takeResultsToTally,
  tallyResults,
} from "@zoonk/core/schools/results/tally-results";
import { listSchoolsToCount } from "@zoonk/core/schools/staff/count-school-use";

type Owed = Awaited<ReturnType<typeof takeResultsToTally>>[number];

export async function takeResultsToTallyStep(): Promise<Owed[]> {
  "use step";

  return takeResultsToTally(new Date());
}

export async function tallyResultsStep(owed: Owed): Promise<void> {
  "use step";

  await tallyResults(owed);
}

export async function oweAllTalliesStep(): Promise<void> {
  "use step";

  const now = new Date();
  await oweAllTallies({ now, schoolIds: await listSchoolsToCount(now) });
}
