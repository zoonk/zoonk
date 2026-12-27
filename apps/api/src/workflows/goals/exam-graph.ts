import {
  groupGoalCourseBands,
  toGoalCourses,
} from "@zoonk/core/library/curriculum/goal-course-bands";
import { start } from "workflow/api";
import { waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { courseOutlineWorkflow } from "../courses/course-outline-workflow";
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
 * someone to pick one.
 */
export async function prepareExamAhead({
  context,
  examBlueprintId,
  language,
}: {
  context: GoalRunContext;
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

  const everyones = {
    ...graph,
    skills: graph.skills.filter((skill) => !skill.area || !options.has(skill.area)),
  };

  const levels = await readSkillLevelsStep(Object.values(saved.idsByKey));

  const needs = groupGoalCourseBands({ graph: everyones, idsByKey: saved.idsByKey, levels }).map(
    (need) => ({ ...need, bands: need.bands.slice(0, 1) }),
  );

  const courses = toGoalCourses({
    courseIdsByKey: saved.courseIdsByKey,
    graph: everyones,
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
