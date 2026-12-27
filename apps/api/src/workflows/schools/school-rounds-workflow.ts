import { splitEvenly } from "@zoonk/utils/split-evenly";
import { settle } from "../_shared/workflow-report";
import { followSchoolRoundsStep, takeSchoolRoundsStep } from "./steps/school-round-steps";

const SCHOOLS_A_STEP = 10;

/** A town's own part owes each of its schools theirs, so it's asked again until nothing is owed now. */
async function followOwed(): Promise<number> {
  const owed = await takeSchoolRoundsStep();

  if (owed.length === 0) {
    return 0;
  }

  await settle(
    "followSchoolRounds",
    splitEvenly({ items: owed, size: SCHOOLS_A_STEP }).map((some) => followSchoolRoundsStep(some)),
  );

  return owed.length + (await followOwed());
}

/** Makes every class's copy of a test many classes take match it: new, moved or put right. */
export async function schoolRoundsWorkflow(): Promise<{ followed: number }> {
  "use workflow";

  return { followed: await followOwed() };
}
