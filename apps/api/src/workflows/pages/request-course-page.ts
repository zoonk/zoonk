import { MASTERY_LEVELS } from "@zoonk/core/library/courses/course-levels";
import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type PageRequest } from "@zoonk/db";
import { start } from "workflow/api";
import { courseOutlineWorkflow } from "../courses/course-outline-workflow";
import { waitForOutline } from "../courses/wait-for-outline";
import {
  findGoalCourseStep,
  writeGoalCourseSearchTermsStep,
} from "../goals/steps/goal-course-steps";
import { type PageRunContext, writePageDetails } from "./page-details";
import {
  findInstrumentPageStep,
  findLanguagePageStep,
  getStaffProvenanceStep,
  publishPageStep,
} from "./steps/page-request-steps";

type NamedCourse = { courseId: string; targetLanguage: string | null };

async function findCourse({
  context: { workflowRunId },
  request: { country, language, name },
}: {
  context: PageRunContext;
  request: PageRequest;
}): Promise<NamedCourse> {
  const named = await findLanguagePageStep({ language, name, runId: workflowRunId });

  if (named) {
    return named;
  }

  const course = {
    analytics: { contentScope: "shared" as const, traceId: workflowRunId },
    format: "core" as const,
    scope: { audience: null, country, language, ownerId: null, targetLanguage: null },
    title: name,
  };

  const [provenance, searchTerms] = await Promise.all([
    getStaffProvenanceStep(workflowRunId),
    writeGoalCourseSearchTermsStep(course),
  ]);

  return {
    courseId: await findGoalCourseStep({ ...course, provenance, searchTerms }),
    targetLanguage: null,
  };
}

/**
 * A course whole enough to start: with every level on the way to mastery outlined, a visitor's plan
 * comes straight from it. A level someone's plan already opened keeps its chapters.
 */
export async function makeCoursePage({
  context,
  request,
}: {
  context: PageRunContext;
  request: PageRequest;
}): Promise<string> {
  const instrumentCourseId = await findInstrumentPageStep(request);

  if (instrumentCourseId) {
    return instrumentCourseId;
  }

  const { courseId, targetLanguage } = await findCourse({ context, request });

  const scope: CurriculumScope = {
    audience: null,
    country: request.country,
    generalGoal: null,
    language: request.language,
    ownerId: null,
    targetLanguage,
    teamId: null,
  };

  // One at a time: a level written beside another can't see its chapters, and repeats them.
  for (const level of MASTERY_LEVELS) {
    const bands = [{ level, skills: [] }];

    // oxlint-disable-next-line no-await-in-loop -- Each level is outlined after the one before it.
    const outline = await start(courseOutlineWorkflow, [
      { ahead: true, background: true, bands, courseId, scope },
    ]);

    // oxlint-disable-next-line no-await-in-loop -- The next level reads the chapters this one saved.
    await waitForOutline(outline.runId);
  }

  await writePageDetails(courseId);
  // An earlier outline can have died between its last chapter and publishing it.
  await publishPageStep(courseId);

  return courseId;
}
