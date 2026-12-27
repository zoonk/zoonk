import {
  groupGoalCourseBands,
  toGoalCourses,
} from "@zoonk/core/library/curriculum/goal-course-bands";
import { start } from "workflow/api";
import { waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { courseOutlineWorkflow } from "../courses/course-outline-workflow";
import { readPageOpeningsStep } from "../pages/steps/page-request-steps";
import { type GoalRunContext } from "./goal-run-context";
import { prepareCurriculum } from "./prepared-curriculum";
import {
  loadExamCurriculumStep,
  readSkillLevelsStep,
  saveExamSkillGraphStep,
} from "./steps/goal-curriculum-steps";

/**
 * A shared exam's skill graph in a language, and how each subject everyone sits opens, written
 * before any learner: the first one's plan then starts from both. A choice's options wait for
 * someone to pick one, except what the exam's page opens on when nobody sits the same subject.
 */
export async function prepareExamAhead({
  context,
  courseId,
  examBlueprintId,
  language,
}: {
  context: GoalRunContext;
  /** The exam's page. */
  courseId: string;
  examBlueprintId: string;
  language: string;
}): Promise<void> {
  const exam = await loadExamCurriculumStep({ examBlueprintId, language });

  if (!exam) {
    return;
  }

  const { inputs, scope } = exam;

  const { built, reused, saved } = await prepareCurriculum({
    context,
    inputs,
    opening: Promise.resolve(null),
    rebuild: false,
    scope,
  });

  const { graph, provenance } = built;

  if (!reused) {
    await saveExamSkillGraphStep({ ...saved, graph, inputs, provenance, scope });
  }

  const options = new Set(
    inputs.graphPrompt.examBlueprint?.subjects.flatMap((subject) =>
      subject.choiceGroup ? [subject.name] : [],
    ),
  );

  const opening = new Set(
    (await readPageOpeningsStep(courseId)).flatMap(({ skillId }) => skillId ?? []),
  );

  const opensPlan = (skillId: string | undefined) => skillId !== undefined && opening.has(skillId);

  const ahead = {
    ...graph,
    skills: graph.skills.filter(
      ({ area, key }) => !area || !options.has(area) || opensPlan(saved.idsByKey[key]),
    ),
  };

  const levels = await readSkillLevelsStep(Object.values(saved.idsByKey));

  const needs = groupGoalCourseBands({ graph: ahead, idsByKey: saved.idsByKey, levels }).map(
    (need) => ({
      ...need,
      bands: need.bands.filter(
        (band, index) => index === 0 || band.skills.some((skill) => opensPlan(skill.id)),
      ),
    }),
  );

  const courses = toGoalCourses({
    courseIdsByKey: saved.courseIdsByKey,
    graph: ahead,
    idsByKey: saved.idsByKey,
    needs,
    scope,
    withToolChapters: inputs.usesTools,
  });

  // The page shows a subject without its lesson, and a learner's plan outlines one this run couldn't.
  await settle(
    "examSubjectOutlines",
    courses.map(async (course) => {
      const run = await start(courseOutlineWorkflow, [
        { ...course, analytics: context.analytics, background: true },
      ]);

      await waitForRun(run.runId);
    }),
  );
}
