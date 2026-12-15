import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type OpeningStart } from "@zoonk/core/goals/goal-opening";
import {
  type CurriculumScope,
  getGraphCourseScope,
} from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { type GoalOpeningSkill } from "@zoonk/core/library/curriculum/opening-graph";
import { deliverCourseContent } from "../_shared/course-content-notification";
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

  const claim = await deliverCourseContent(claimCourseOutlineStep({ courseId, workflowRunId }));

  if (claim !== "claimed") {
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
