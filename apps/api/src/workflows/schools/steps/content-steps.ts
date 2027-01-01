import { revalidateCourseContent } from "@zoonk/core/cache/revalidate-course-content";
import { type WritingKey } from "@zoonk/core/library/official-units/claim-writing";
import {
  endWriting,
  listQuietRuns,
  saveWriting,
} from "@zoonk/core/library/official-units/writing-rows";
import { type TakenContent } from "@zoonk/core/schools/content/claim-owed-content";
import { type HomeTranslation } from "@zoonk/core/schools/content/home-idea";
import { takeContentWork } from "@zoonk/core/schools/content/take-content-work";
import { translateHomeIdea } from "@zoonk/core/schools/content/translate-home-idea";
import {
  type LanguageRun,
  type LevelTestRun,
  type OwnLessonRun,
  type WritingRun,
  beginWriting,
} from "@zoonk/core/schools/content/writing-run";
import { type WrittenUnit, storeSchoolUnit } from "@zoonk/core/schools/library/store-unit";

/** What schools need now, and what a run that died left behind. */
export async function takeContentWorkStep(): Promise<TakenContent> {
  "use step";

  const now = new Date();
  const quiet = await listQuietRuns(now);
  const { home, runs } = await takeContentWork(now);
  return { home, runs: [...quiet, ...runs] };
}

export async function translateHomeIdeaStep(translation: HomeTranslation): Promise<void> {
  "use step";
  await translateHomeIdea(translation);
}

export async function beginWritingStep(
  key: WritingKey,
): Promise<LanguageRun | LevelTestRun | OwnLessonRun | WritingRun | null> {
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
