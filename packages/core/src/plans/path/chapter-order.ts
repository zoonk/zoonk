import { type GoalKind } from "@zoonk/db";
import { type ChapterOrder } from "./chapter-turns";
import { type ExamOrder } from "./exam-order";
import { getSkillArea } from "./graph-areas";
import { type PlanGraph, type PlanSettings } from "./plan-state";
import { getLessonKey } from "./plan-units";
import { findSeparateSubjects } from "./separate-subjects";
import { type RankedSkill, type TeachingInput, getSteer } from "./teaching-queue";

type Planned = {
  graph: PlanGraph;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  settings: PlanSettings;
};

export function mixSubjects({
  graph,
  prerequisites,
  settings,
}: Planned): Extract<ChapterOrder, { kind: "mixed" }> | null {
  // A course's plan keeps the course's own order.
  const subjects = graph.courseOutline
    ? null
    : findSeparateSubjects({ prerequisites, skills: graph.skills });

  return (
    subjects && {
      kind: "mixed",
      skills: graph.skills.map((skill) => {
        const { skillId } = skill;
        const area = getSkillArea(skill);

        return {
          skillId,
          subject: subjects.get(skillId) ?? area,
          ...getSteer({ area, settings, skillId }),
        };
      }),
    }
  );
}

function getExamOrder({
  exam,
  lessonOrders = new Map(),
  scoredAreas,
  settings,
  skills,
}: Pick<TeachingInput, "exam" | "lessonOrders" | "scoredAreas" | "settings"> & {
  skills: readonly RankedSkill[];
}): ExamOrder {
  return {
    asked: new Set(
      (settings.deepenings ?? []).flatMap(({ lessonIds }) =>
        lessonIds.map((id) => getLessonKey(id)),
      ),
    ),
    kind: "exam",
    lessonOrders,
    named: settings.focusParts.flatMap((part) =>
      settings.focusAreas.includes(part.area) ? [part.skillIds] : [],
    ),
    proven: exam?.proven ?? new Set(),
    topics: new Map(
      skills.map(({ area, missed, skillId, value }) => [
        skillId,
        { missed, subject: scoredAreas?.has(area) ? area : null, value },
      ]),
    ),
  };
}

export function getChapterOrder({
  goal,
  skills,
  ...planned
}: Planned &
  Pick<TeachingInput, "exam" | "lessonOrders" | "scoredAreas"> & {
    goal: { kind: GoalKind };
    skills: readonly RankedSkill[];
  }): ChapterOrder {
  if (goal.kind === "exam") {
    return getExamOrder({ ...planned, skills });
  }

  const mixed = goal.kind === "learn" ? mixSubjects(planned) : null;
  return mixed ?? { kind: goal.kind, plays: Boolean(planned.graph.courseOutline?.instrument) };
}
