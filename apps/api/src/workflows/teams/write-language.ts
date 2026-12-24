import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { settleHoldStep } from "../brands/steps/hold-steps";
import {
  findUntoldStep,
  finishLanguageStep,
  nameLanguageStep,
  openStaleLessonsStep,
} from "./steps/language-steps";
import { findPointCourseStep } from "./steps/point-steps";
import { writeNamedLessons } from "./write-named-lessons";

/**
 * Says a course in one more language, or writes again only the lessons its first language changed since. People
 * keep what they have until all of it is written and says every rule.
 */
export async function writeLanguage(
  job: Extract<TeamsJob, { job: "writeLanguage" }>,
): Promise<void> {
  const { courseId, holdId } = job;
  const { workflowRunId } = getWorkflowMetadata();
  const analytics: ContentAnalytics | undefined = holdId ? { holdId } : undefined;

  try {
    const course = await findPointCourseStep(courseId);

    if (!course) {
      return;
    }

    await nameLanguageStep({ analytics, course, workflowRunId });
    await writeNamedLessons({ ...job, beside: await openStaleLessonsStep(course) });
    const untold = await findUntoldStep({ analytics, course, workflowRunId });
    await finishLanguageStep({ course, untold });
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}
