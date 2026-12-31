import { type Goal, asc, db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import "server-only";
import { type GoalPlan } from "../../learner/_utils/goal-skill-graph";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readGoalPlan } from "../../learner/_utils/read-goal-plan";
import { toSkillStatus } from "../../learner/_utils/skill-status";
import { readActiveLearnBlocks } from "../../learner/facts/active-learn-blocks";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type SavedPlan, readSavedPlan } from "../../learner/facts/saved-plan";
import { getDayEndRecall } from "../../learner/fsrs-scheduler";
import { type ActiveLearnBlock } from "../../plans/_utils/up-next-item";
import { holdsPlace } from "../../plans/path/chapter-moves";
import { readPathItems } from "../../plans/path/path-items";
import { isPathFinished } from "../../plans/path/path-stages";
import { parsePlanSettings } from "../../plans/path/plan-state";
import { type MapArea } from "../map/map-contract";
import { type MapItem, type MapNode, buildGoalMapAreas } from "./goal-map-areas";

export type GoalMap = {
  areas: MapArea[];
  /** Each chapter's displayed course comes first. */
  courseIds: string[];
  /** Recall by skill as the learner's day ends, for an order that holds all day. */
  dayEndRecall: ReadonlyMap<string, number | null>;
  finished: boolean;
  plan: GoalPlan;
  items: MapItem[];
  savedPlan: SavedPlan | null;
  /** Lessons the learner started and hasn't finished, latest first. */
  activeBlocks: ActiveLearnBlock[];
  /** Shared next-item identity across screens. */
  upNextItemId: string | null;
};

function pickCourseId({
  chapter,
  primaryCourseId,
}: {
  chapter: { courses: { courseId: string }[]; homeCourseId: string | null };
  primaryCourseId: string | null;
}) {
  const courseIds = chapter.courses.map((placement) => placement.courseId);

  if (primaryCourseId && courseIds.includes(primaryCourseId)) {
    return primaryCourseId;
  }

  return chapter.homeCourseId ?? courseIds[0] ?? null;
}

async function loadAreaDetails({
  chapterIds,
  primaryCourseId,
}: {
  chapterIds: string[];
  primaryCourseId: string | null;
}) {
  const chapters = await db.query.chapters.findMany({
    columns: { homeCourseId: true, id: true, title: true },
    where: { id: { in: [...chapterIds] } },
    with: {
      courses: {
        columns: { courseId: true },
        orderBy: (row) => [asc(row.createdAt), asc(row.courseId)],
      },
    },
  });

  return new Map(
    chapters.map((chapter) => [
      chapter.id,
      {
        courseId: pickCourseId({ chapter, primaryCourseId }),
        courseIds: chapter.courses.map((placement) => placement.courseId),
        title: chapter.title,
      },
    ]),
  );
}

/** Caller supplies an owned goal; shares mastery, grouping, and the next lesson across map and chapter views. */
export async function loadGoalMap({
  goal,
}: {
  goal: Pick<Goal, "id" | "kind" | "primaryCourseId" | "targetDate" | "timezone" | "userId">;
}): Promise<GoalMap> {
  const now = await getRequestInstant();

  const [graph, saved, path, activeBlocks] = await Promise.all([
    readGoalPlan(goal.id),
    readSavedPlan(goal.userId, goal.id),
    readPathItems(goal.userId, goal.id),
    readActiveLearnBlocks(goal.userId, goal.id),
  ]);

  const skillIds = graph.skills.map((skill) => skill.id);

  // A topic without a chapter is its own area, whose id a chapter query doesn't accept.
  const chapterIds = [
    ...new Set([
      ...(path ?? []).flatMap((item) => item.chapterId ?? []),
      ...graph.skills.map((skill) => skill.areaId).filter((id) => isUuid(id)),
    ]),
  ];

  const [texts, learnerSkills, areaDetails] = await Promise.all([
    db.query.skills.findMany({
      columns: { description: true, id: true, name: true },
      where: { id: { in: [...skillIds] } },
    }),
    db.query.learnerSkills.findMany({
      where: { skillId: { in: [...skillIds] }, userId: goal.userId },
    }),
    loadAreaDetails({ chapterIds, primaryCourseId: goal.primaryCourseId }),
  ]);

  const textById = new Map(texts.map((row) => [row.id, row]));
  const learnerSkillById = new Map(learnerSkills.map((row) => [row.skillId, row]));
  const timeZone = getAnswerTimeZone({ goal });

  const dayEndRecall = new Map(
    learnerSkills.map((row) => [row.skillId, getDayEndRecall({ memory: row, now, timeZone })]),
  );

  const itemSkills = new Map(graph.items.map((entry) => [entry.id, entry.skillIds]));

  const nodes = graph.skills.flatMap((skill): MapNode[] => {
    const text = textById.get(skill.id);

    if (!text) {
      return [];
    }

    const status = toSkillStatus({ learnerSkill: learnerSkillById.get(skill.id), now });

    return [
      {
        areaId: skill.areaId,
        skill: {
          description: text.description,
          fading: status.fading,
          name: text.name,
          prerequisiteIds: [...skill.prerequisiteIds],
          retrievability: status.retrievability,
          skillId: skill.id,
          state: status.state,
        },
        title: skill.areaTitle,
      },
    ];
  });

  const items = (path ?? []).map((item) => ({
    ...item,
    skillIds: (item.id ? itemSkills.get(item.id) : null) ?? (item.skillId ? [item.skillId] : []),
  }));

  const settings = parsePlanSettings(saved?.settings);

  const built = buildGoalMapAreas({
    activeBlocks: activeBlocks.filter(({ startedAt }) => holdsPlace({ settings, startedAt })),
    areaDetails,
    items,
    nodes,
  });

  const courseIds = built.areas.flatMap((area) => {
    const details = areaDetails.get(area.areaId);
    return [area.courseId ?? [], details?.courseIds ?? []].flat();
  });

  return {
    ...built,
    activeBlocks,
    courseIds: [...new Set(courseIds)],
    dayEndRecall,
    finished: isPathFinished(items),
    items,
    plan: graph,
    savedPlan: saved,
  };
}
