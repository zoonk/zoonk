import { type LanguageRun } from "@zoonk/core/schools/content/writing-run";
import { start } from "workflow/api";
import { waitForRun } from "../_shared/run-token";
import { listUntaggedCourseSkillsStep } from "../courses/steps/course-outline-steps";
import { skillLevelsWorkflow } from "../language/skill-levels-workflow";
import { storeSchoolBandStep, writeSchoolBandStep } from "./steps/language-steps";

/** Which beginner chapters are A2 says where a student past the first set phrases starts, so it's known before the course opens. */
async function tagBeginnerLevels({
  courseId,
  schoolId,
  writingId,
}: Pick<LanguageRun, "schoolId" | "writingId"> & { courseId: string }) {
  const skillIds = await listUntaggedCourseSkillsStep(courseId);
  const analytics = { schoolId, writingId };
  const run = await start(skillLevelsWorkflow, [{ analytics, skillIds, wait: "soon" }]);
  await waitForRun(run.runId);
}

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
    const { chapters, courseId } = await storeSchoolBandStep({ input, outline });
    otherLevelChapters.push(...chapters);

    if (level === "beginner") {
      // oxlint-disable-next-line no-await-in-loop -- The last band opens the course.
      await tagBeginnerLevels({ courseId, schoolId, writingId });
    }
  }
}
