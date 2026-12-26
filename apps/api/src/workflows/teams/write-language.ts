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
import { closeWorkStep } from "./steps/writing-steps";
import { writeNamedLessons } from "./write-named-lessons";

/** People keep the lessons they have until every one is written and says every rule. */
export async function writeLanguage(
  job: Extract<TeamsJob, { job: "writeLanguage" }>,
): Promise<void> {
  const { courseId, holdId, requestId } = job;
  const { workflowRunId } = getWorkflowMetadata();
  const analytics: ContentAnalytics | undefined = holdId ? { holdId } : undefined;
  const course = await findPointCourseStep(courseId);

  if (!course) {
    return;
  }

  try {
    const isNamed = await nameLanguageStep({ analytics, course, workflowRunId });

    if (holdId && isNamed) {
      await settleHoldStep(holdId, { isMade: true });
    }

    const beside = await openStaleLessonsStep(course);

    if (await writeNamedLessons({ ...job, beside })) {
      const untold = await findUntoldStep({ analytics, course, workflowRunId });
      await finishLanguageStep({ course, untold });
    }
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }

    await closeWorkStep({ ...course, by: requestId });
  }
}
