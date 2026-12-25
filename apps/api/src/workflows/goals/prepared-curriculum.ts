import {
  pinGraphToCourse,
  toStartedCourseIds,
} from "@zoonk/core/library/curriculum/course-start-graph";
import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { orderGoalCourses } from "@zoonk/core/library/curriculum/goal-course-bands";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import {
  type GoalOpeningSkill,
  openCurriculum,
} from "@zoonk/core/library/curriculum/opening-graph";
import { chunk } from "@zoonk/utils/chunk";
import { findGoalCourses } from "./goal-courses";
import { type BuiltCurriculum } from "./goal-curriculum";
import { type BuiltGraph, buildGraph } from "./goal-graph";
import { type GoalRunContext } from "./goal-run-context";
import { linkSkillPrerequisitesStep, saveGoalSkillsStep } from "./steps/goal-curriculum-steps";
import { goalProgressStep } from "./steps/goal-progress-step";
import { claimLanguageGraphStep, reuseCurriculumStep } from "./steps/stored-plan-steps";

const SKILL_SLICE = 12;

export function toSlices<T>(items: readonly T[]): T[][] {
  return chunk(items, SKILL_SLICE);
}

function pinStartedCourse({
  built,
  startedCourse,
}: {
  built: BuiltGraph;
  startedCourse: GoalCurriculumInputs["startedCourse"];
}): BuiltGraph {
  return startedCourse
    ? { ...built, graph: pinGraphToCourse({ course: startedCourse, graph: built.graph }) }
    : built;
}

export type SavedCurriculum = Pick<BuiltCurriculum, "courseIdsByKey" | "idsByKey">;

async function saveBuiltGraph({
  built,
  context,
  inputs,
  scope,
}: {
  built: BuiltGraph;
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}): Promise<SavedCurriculum> {
  const { goal, startedCourse } = inputs;
  const { graph, provenance, savedSkillIds = {} } = built;

  const toSave = [...graph.skills, ...(graph.extraSkills ?? [])].filter(
    (skill) => !savedSkillIds[skill.key],
  );

  const [slices, courseIdsByKey] = await Promise.all([
    Promise.all(
      toSlices(toSave).map((skills) =>
        saveGoalSkillsStep({ courses: graph.courses, ...context, provenance, scope, skills }),
      ),
    ),
    startedCourse
      ? toStartedCourseIds({ course: startedCourse, graph })
      : findGoalCourses({
          ...context,
          courses: orderGoalCourses(graph),
          examCourseStart: inputs.sourceCourse?.format === "exam",
          goal,
          product: inputs.product,
          provenance,
          resolved: built.courseIdsByKey,
          scope,
        }),
  ]);

  const idsByKey = Object.fromEntries(
    [...slices, savedSkillIds].flatMap((slice) => Object.entries(slice)),
  );

  await linkSkillPrerequisitesStep({ idsByKey, skills: graph.skills });

  return { courseIdsByKey, idsByKey };
}

type PreparedCurriculum = { built: BuiltGraph; reused: boolean; saved: SavedCurriculum };

export async function openPrepared({
  prepared,
  readOwnOpening,
}: {
  prepared: PreparedCurriculum;
  readOwnOpening?: () => Promise<GoalOpeningSkill | null>;
}): Promise<PreparedCurriculum & { primaryCourseId?: string }> {
  const first = await readOwnOpening?.();

  if (!first) {
    return prepared;
  }

  const { built, saved } = prepared;
  const [primary] = orderGoalCourses(built.graph);
  const opened = openCurriculum({ curriculum: { ...built, ...saved }, opening: first });

  return {
    ...prepared,
    built: opened,
    primaryCourseId: primary && saved.courseIdsByKey[primary.key],
    saved: opened,
  };
}

function toReused(curriculum: BuiltCurriculum): PreparedCurriculum {
  return { built: curriculum, reused: true, saved: curriculum };
}

export async function prepareCurriculum({
  context,
  inputs,
  opening,
  rebuild,
  researchId,
  scope,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  opening: Promise<GoalOpeningSkill | null>;
  rebuild: boolean;
  researchId?: string | null;
  scope: CurriculumScope;
}): Promise<PreparedCurriculum> {
  const reused = rebuild ? null : await reuseCurriculumStep({ inputs, scope });

  if (reused) {
    await goalProgressStep({ entityId: inputs.goal.id, status: "started", step: "saveSkills" });
    return toReused(reused);
  }

  const built = pinStartedCourse({
    built: await buildGraph({ context, inputs, opening, researchId, scope }),
    startedCourse: inputs.startedCourse,
  });

  await goalProgressStep({ entityId: inputs.goal.id, status: "started", step: "saveSkills" });

  const saved = await saveBuiltGraph({ built, context, inputs, scope });

  // Claimed before the plan, so learners who answered the same at once plan from one graph.
  const kept = await claimLanguageGraphStep({
    ...saved,
    graph: built.graph,
    inputs,
    provenance: built.provenance,
    scope,
  });

  return kept ? toReused(kept) : { built, reused: false, saved };
}
