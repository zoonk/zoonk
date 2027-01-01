import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type OpeningStart } from "@zoonk/core/goals/goal-opening";
import {
  type CurriculumScope,
  getGraphCourseScope,
} from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { type GoalOpeningSkill } from "@zoonk/core/library/curriculum/opening-graph";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { claimCourseWhenFree } from "../courses/claim-course-when-free";
import {
  claimCourseOutlineStep,
  finishCourseOutlineStep,
} from "../courses/steps/course-outline-steps";
import { findGoalCourses } from "./goal-courses";
import { type GoalRunContext } from "./goal-run-context";
import { saveGoalSkillsStep } from "./steps/goal-curriculum-steps";
import {
  type WrittenOpening,
  findOpeningStartStep,
  saveOpeningChapterStep,
  withOpeningBandStep,
  writeGoalOpeningStep,
} from "./steps/goal-opening-steps";

const LEARNER_TIER = chooseServiceTier({ wait: "learner" });

const BUSY_POLL = "2s";
const BUSY_TRIES = 30;

/**
 * Another learner's opening holds a course for seconds, so a language's waits its turn: its graph is
 * written meanwhile, and giving up would leave lesson 1 to the whole plan, minutes later. Any other
 * goal's graph waits for its opening, so that one leaves a busy course to the plan at once.
 */
async function claimForOpening({
  courseId,
  isLanguage,
  workflowRunId,
}: {
  courseId: string;
  isLanguage: boolean;
  workflowRunId: string;
}): Promise<boolean> {
  if (isLanguage) {
    const input = { courseId, tries: BUSY_TRIES, wait: BUSY_POLL, workflowRunId } as const;
    const { claimed } = await claimCourseWhenFree(input);
    return claimed;
  }

  const claim = await deliverCourseContent(claimCourseOutlineStep({ courseId, workflowRunId }));
  return claim === "claimed";
}

export type Written = { opening: GoalOpeningSkill; written: WrittenOpening };

export async function writeOpening({
  context,
  inputs,
  scope,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}): Promise<Written> {
  const written = await writeGoalOpeningStep({ ...context, inputs, scope });
  const { graph, provenance, skill } = written;
  const [course] = graph.courses;

  if (!course) {
    throw new Error("The goal's opening names no course.");
  }

  const [skillIds, courseIds] = await Promise.all([
    saveGoalSkillsStep({
      courses: graph.courses,
      ...context,
      provenance,
      scope,
      serviceTier: LEARNER_TIER,
      skills: graph.skills,
    }),
    findGoalCourses({
      ...context,
      courses: [course],
      goal: inputs.goal,
      product: inputs.product,
      provenance,
      scope,
      serviceTier: LEARNER_TIER,
    }),
  ]);

  const skillId = skillIds[skill.key];
  const courseId = courseIds[course.key];

  if (!skillId || !courseId) {
    throw new Error("The goal's opening wasn't saved to the Library.");
  }

  const opening = await withOpeningBandStep({
    inputs,
    opening: {
      course: {
        countrySpecific: course.countrySpecific,
        id: courseId,
        key: course.key,
        practitioner: course.practitioner,
        title: course.title,
      },
      skill: {
        area: skill.area,
        description: skill.description,
        estimatedLessons: skill.estimatedLessons,
        id: skillId,
        key: skill.key,
        level: skill.level,
        name: skill.name,
      },
    },
    scope,
  });

  return { opening, written };
}

/** Under the course's outline claim, as an outline writes its chapters, so two never write one band at once. */
async function writeOpeningChapter({
  context,
  opening,
  scope,
  userId,
}: {
  context: GoalRunContext;
  opening: Written;
  scope: CurriculumScope;
  userId: string;
}): Promise<OpeningStart | null> {
  const courseId = opening.opening.course.id;
  const { workflowRunId } = context;

  const isLanguage = scope.targetLanguage !== null;
  const claimed = await claimForOpening({ courseId, isLanguage, workflowRunId });

  if (!claimed) {
    return null;
  }

  try {
    const written = await deliverCourseContent(
      saveOpeningChapterStep({
        ...context,
        chapter: opening.written.chapter,
        opening: opening.opening,
        provenance: opening.written.provenance,
        scope: getGraphCourseScope({ course: opening.opening.course, scope }),
        serviceTier: LEARNER_TIER,
        startsSubject: opening.written.startsSubject,
        userId,
      }),
    );

    await deliverCourseContent(
      finishCourseOutlineStep({ courseId, status: "completed", workflowRunId }),
    );

    return written;
  } catch (error) {
    await deliverCourseContent(
      finishCourseOutlineStep({ courseId, status: "failed", workflowRunId }),
    );

    throw error;
  }
}

export async function findOrWriteOpeningStart({
  context,
  opening,
  scope,
  userId,
}: {
  context: GoalRunContext;
  opening: Written;
  scope: CurriculumScope;
  userId: string;
}): Promise<OpeningStart | null> {
  const found = await findOpeningStartStep({
    opening: opening.opening,
    startsSubject: opening.written.startsSubject,
    userId,
  });

  return found ?? writeOpeningChapter({ context, opening, scope, userId });
}
