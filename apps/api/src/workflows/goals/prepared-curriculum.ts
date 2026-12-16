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
import { type GoalRunContext, type SavedSlice } from "./goal-run-context";
import { linkSkillPrerequisitesStep, saveGoalSkillsStep } from "./steps/goal-curriculum-steps";
import { goalProgressStep } from "./steps/goal-progress-step";
import { claimLanguageGraphStep, reuseCurriculumStep } from "./steps/stored-plan-steps";

/** Skills go to the Library in slices, so every step stays short and retries alone. */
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

async function saveCurriculum({
  courseIds,
  graph,
  slices,
}: {
  courseIds: Promise<Record<string, string>>;
  graph: BuiltGraph["graph"];
  slices: SavedSlice[];
}): Promise<SavedCurriculum> {
  const [saved, courseIdsByKey] = await Promise.all([Promise.all(slices), courseIds]);
  const idsByKey = Object.fromEntries(saved.flatMap((slice) => Object.entries(slice)));
  await linkSkillPrerequisitesStep({ idsByKey, skills: graph.skills });

  return { courseIdsByKey, idsByKey };
}

type SavingCurriculum = { saved: Promise<SavedCurriculum> };

function saveBuiltGraph({
  built,
  context,
  inputs,
  scope,
}: {
  built: BuiltGraph;
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}): SavingCurriculum {
  const { goal, startedCourse } = inputs;
  const { graph, provenance, savedSkillIds = {} } = built;

  const toSave = [...graph.skills, ...(graph.extraSkills ?? [])].filter(
    (skill) => !savedSkillIds[skill.key],
  );

  const slices = [
    ...toSlices(toSave).map((skills) =>
      saveGoalSkillsStep({ courses: graph.courses, ...context, provenance, scope, skills }),
    ),
    Promise.resolve(savedSkillIds),
  ];

  const courseIds = startedCourse
    ? Promise.resolve(toStartedCourseIds({ course: startedCourse, graph }))
    : findGoalCourses({
        ...context,
        courses: orderGoalCourses(graph),
        examCourseStart: inputs.sourceCourse?.format === "exam",
        goal,
        product: inputs.product,
        provenance,
        resolved: built.courseIdsByKey,
        scope,
      });

  return { saved: saveCurriculum({ courseIds, graph, slices }) };
}

type PreparedCurriculum = SavingCurriculum & { built: BuiltGraph; reused: boolean };

/** After a shared graph is claimed, so only this goal's plan starts where its learner does. */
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

  const ids = await prepared.saved;
  const [primary] = orderGoalCourses(prepared.built.graph);
  const opened = openCurriculum({ curriculum: { ...prepared.built, ...ids }, opening: first });

  return {
    ...prepared,
    built: opened,
    primaryCourseId: primary && ids.courseIdsByKey[primary.key],
    saved: Promise.resolve(opened),
  };
}

function toReused(curriculum: BuiltCurriculum): PreparedCurriculum {
  return { built: curriculum, reused: true, saved: Promise.resolve(curriculum) };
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

  const saving = saveBuiltGraph({ built, context, inputs, scope });
  const { courseIdsByKey, idsByKey } = await saving.saved;

  // Claimed before the plan, so learners who answered the same at once plan from one graph.
  const kept = await claimLanguageGraphStep({
    courseIdsByKey,
    graph: built.graph,
    idsByKey,
    inputs,
    provenance: built.provenance,
    scope,
  });

  return kept ? toReused(kept) : { built, reused: false, ...saving };
}
