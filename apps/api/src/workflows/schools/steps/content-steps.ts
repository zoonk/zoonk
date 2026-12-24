import { revalidateCourseContent } from "@zoonk/core/cache/revalidate-course-content";
import { type WritingKey } from "@zoonk/core/library/official-units/claim-writing";
import {
  endWriting,
  listQuietRuns,
  saveWriting,
} from "@zoonk/core/library/official-units/writing-rows";
import { takeContentWork } from "@zoonk/core/schools/content/take-content-work";
import { type WritingRun, beginWriting } from "@zoonk/core/schools/content/writing-run";
import { type WrittenUnit, storeSchoolUnit } from "@zoonk/core/schools/library/store-unit";

/** What schools need now, and what a run that died left behind. */
export async function takeContentWorkStep(): Promise<WritingKey[]> {
  "use step";

  const now = new Date();
  const quiet = await listQuietRuns(now);
  return [...quiet, ...(await takeContentWork(now))];
}

export async function beginWritingStep(key: WritingKey): Promise<WritingRun | null> {
  "use step";
  return beginWriting(key);
}

export async function saveWritingStep(input: Parameters<typeof saveWriting>[0]): Promise<void> {
  "use step";
  await saveWriting(input);
}

export async function endWritingStep(input: Parameters<typeof endWriting>[0]): Promise<void> {
  "use step";
  await endWriting(input);
}

/** Schools see a piece from here on. Saving the same one twice saves it once. */
export async function storeWrittenStep(written: WrittenUnit): Promise<void> {
  "use step";
  const { tags } = await storeSchoolUnit(written);
  revalidateCourseContent(tags);
}
