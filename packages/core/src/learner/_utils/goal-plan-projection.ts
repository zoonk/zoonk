import { getSkillArea } from "../../plans/path/graph-areas";
import { type PlanGraph, parsePlanGraph, parsePlanSettings } from "../../plans/path/plan-state";

export type ProjectedPlanItem = {
  chapterId: string | null;
  id: string;
  lessonId: string | null;
  skillId: string | null;
};

export type SkillEntry = { areaId: string; planItemId: string; round: number; skillId: string };

/** Chapter lessons and their skills must be in teaching order. */
export type ItemSkillRows = {
  chapterLessons: readonly {
    chapterId: string;
    lesson: { skills: readonly { skillId: string }[] };
  }[];
  lessonSkills: readonly {
    lesson: { homeChapterId: string | null };
    lessonId: string;
    skillId: string;
  }[];
};

export function unique<TValue>(values: readonly (TValue | null)[]): TValue[] {
  return [...new Set(values.filter((value) => value !== null))];
}

const TOPIC_AREA = "skill:";

/** The area of a topic whose lessons have no chapter yet. */
export function getTopicAreaId(skillId: string): string {
  return `${TOPIC_AREA}${skillId}`;
}

export function isTopicArea(areaId: string): boolean {
  return areaId.startsWith(TOPIC_AREA);
}

export function expandItems({
  graph,
  items,
  skills,
}: {
  graph: PlanGraph;
  items: readonly ProjectedPlanItem[];
  skills: ItemSkillRows;
}): SkillEntry[] {
  const lessonRows = Map.groupBy(skills.lessonSkills, (row) => row.lessonId);
  const chapterRows = Map.groupBy(skills.chapterLessons, (row) => row.chapterId);
  const rounds = new Map(graph.skills.map((skill) => [skill.skillId, skill.round]));

  return items.flatMap((item) => {
    const toEntry = ({
      areaId,
      skillId,
    }: {
      areaId: string | null;
      skillId: string;
    }): SkillEntry => ({
      areaId: areaId ?? getTopicAreaId(skillId),
      planItemId: item.id,
      round: rounds.get(skillId) ?? 0,
      skillId,
    });

    if (item.skillId) {
      return [toEntry({ areaId: item.chapterId, skillId: item.skillId })];
    }

    if (item.lessonId) {
      return (lessonRows.get(item.lessonId) ?? []).map((row) =>
        toEntry({ areaId: item.chapterId ?? row.lesson.homeChapterId, skillId: row.skillId }),
      );
    }

    return (item.chapterId === null ? [] : (chapterRows.get(item.chapterId) ?? []))
      .flatMap((row) => row.lesson.skills)
      .map((row) => toEntry({ areaId: item.chapterId, skillId: row.skillId }));
  });
}

export function firstPerSkill(entries: readonly SkillEntry[]): SkillEntry[] {
  const seen = new Set<string>();

  return entries.filter((entry) => {
    if (seen.has(entry.skillId)) {
      return false;
    }

    seen.add(entry.skillId);
    return true;
  });
}

/** Empty plans still need graph skills for mocks and review when no teaching fits. */
export function toGraphEntries(graph: unknown): SkillEntry[] {
  return parsePlanGraph(graph).skills.map((skill) => ({
    areaId: getTopicAreaId(skill.skillId),
    planItemId: "",
    round: skill.round,
    skillId: skill.skillId,
  }));
}

/**
 * A skill is out only when every subject it's in was taken out. A graph skill is in its graph
 * areas, and any skill is also in the areas of the plan items that teach it with a graph skill.
 */
export function listRemovedSkillIds({
  entries,
  graph,
  settings,
  survivorOf,
}: {
  entries: readonly SkillEntry[];
  graph: PlanGraph;
  settings: unknown;
  survivorOf: (skillId: string) => string;
}): Set<string> {
  const skipped = new Set(parsePlanSettings(settings).skippedAreas);

  const graphAreas = Map.groupBy(
    graph.skills.map((skill) => ({
      area: getSkillArea(skill),
      skillId: survivorOf(skill.skillId),
    })),
    (row) => row.skillId,
  );

  const areasOf = (skillId: string) => (graphAreas.get(skillId) ?? []).map((row) => row.area);

  const itemAreas = Map.groupBy(
    entries.flatMap((entry) =>
      entry.planItemId
        ? areasOf(entry.skillId).map((area) => ({ area, planItemId: entry.planItemId }))
        : [],
    ),
    (row) => row.planItemId,
  );

  const skillAreas = Map.groupBy(
    entries.flatMap((entry) =>
      [
        ...areasOf(entry.skillId),
        ...(itemAreas.get(entry.planItemId) ?? []).map((row) => row.area),
      ].map((area) => ({ area, skillId: entry.skillId })),
    ),
    (row) => row.skillId,
  );

  return new Set(
    [...skillAreas].flatMap(([skillId, rows]) =>
      rows.every((row) => skipped.has(row.area)) ? [skillId] : [],
    ),
  );
}
