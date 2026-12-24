import { countTry, takeTriesToCount } from "@zoonk/core/schools/tests/count-try";

type Try = Awaited<ReturnType<typeof takeTriesToCount>>[number];

export async function takeSchoolTriesStep(): Promise<Try[]> {
  "use step";

  return takeTriesToCount(new Date());
}

/** Ids alone go in, since a run's log keeps them. */
export async function countSchoolTryStep(owed: Try): Promise<void> {
  "use step";

  await countTry(owed);
}
