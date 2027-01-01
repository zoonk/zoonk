import { type LanguageRun } from "@zoonk/core/schools/content/writing-run";
import { storeSchoolBandStep, writeSchoolBandStep } from "./steps/language-steps";

export async function writeLanguageOutline({
  language,
  schoolId,
  stage,
  targetLanguage,
  writingId,
}: Omit<LanguageRun, "kind" | "lessonId">) {
  const otherLevelChapters: string[] = [];

  for (const level of ["beginner", "intermediate", "advanced"] as const) {
    const input = {
      language,
      level,
      otherLevelChapters: [...otherLevelChapters],
      schoolId,
      stage,
      targetLanguage,
      writingId,
    };
    // oxlint-disable-next-line no-await-in-loop -- A band sees the previous bands' chapters.
    const outline = await writeSchoolBandStep(input);
    // oxlint-disable-next-line no-await-in-loop -- Keep each band before starting the next.
    const titles = await storeSchoolBandStep({ input, outline });
    otherLevelChapters.push(...titles);
  }
}
