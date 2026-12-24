import { readOwedWriting, takeWritingToRead } from "@zoonk/core/schools/writing/read-writing";

type Owed = { rowId: string; schoolId: string; tries: number };

export async function takeSchoolWritingStep(): Promise<Owed[]> {
  "use step";

  const taken = await takeWritingToRead(new Date());
  return taken.map(({ rowId, schoolId, tries }) => ({ rowId, schoolId, tries }));
}

/** Ids alone go in and nothing comes out, since a run's log keeps both: never a word a student wrote. */
export async function readSchoolWritingStep(owed: Owed): Promise<void> {
  "use step";

  await readOwedWriting(owed);
}
