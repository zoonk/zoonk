import { type Goal, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import "server-only";
import { arePhaseChallengesRequired } from "../../checkpoints/_utils/phase-challenge-access";
import { type GoalPlan } from "../../learner/_utils/goal-skill-graph";
import { readGoalPlan } from "../../learner/_utils/read-goal-plan";
import { toSkillStatus } from "../../learner/_utils/skill-status";
import { readActiveLearnBlocks } from "../../learner/facts/active-learn-blocks";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type SavedPlan, readSavedPlan } from "../../learner/facts/saved-plan";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { type TodayLearnBlock } from "../../plans/_utils/up-next-item";
import { readPathItems } from "../../plans/path/path-items";
import { isPathFinished } from "../../plans/path/path-progress";
import { parsePlanPhases } from "../../plans/planner/plan-state";
import { type MapArea, type MapPhase } from "../map/map-contract";
import { type MapItem, type MapNode, buildGoalMapAreas } from "./goal-map-areas";

export type GoalMap = {
  areas: MapArea[];
  /** Each chapter's displayed course comes first. */
  courseIds: string[];
  finished: boolean;
  plan: GoalPlan;
  items: MapItem[];
  savedPlan: SavedPlan | null;
  phases: MapPhase[];
  /** Today's lessons not done yet, as Today opens them (`readActiveLearnBlocks`). */
  todayBlocks: TodayLearnBlock[];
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
  const chapters = await prisma.chapter.findMany({
    select: { courses: { select: { courseId: true } }, homeCourseId: true, id: true, title: true },
    where: { id: { in: chapterIds } },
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

/** Caller supplies an owned goal; shares mastery, grouping, and Today's next lesson across map and chapter views. */
export async function loadGoalMap({
  goal,
}: {
  goal: Pick<Goal, "id" | "kind" | "primaryCourseId" | "targetDate" | "timezone" | "userId">;
}): Promise<GoalMap> {
  const now = await getRequestInstant();

  const [graph, saved, path, todayBlocks] = await Promise.all([
    readGoalPlan(goal.id),
    readSavedPlan(goal.userId, goal.id),
    readPathItems(goal.userId, goal.id),
    readActiveLearnBlocks(goal.userId, goal.id),
  ]);

  const skillIds = graph.skills.map((skill) => skill.id);

  // Areas without a chapter are phases ("phase:0"), which aren't ids a chapter query accepts.
  const chapterIds = [
    ...new Set([
      ...(path ?? []).flatMap((item) => item.chapterId ?? []),
      ...graph.skills.map((skill) => skill.areaId).filter((id) => isUuid(id)),
    ]),
  ];

  const [texts, learnerSkills, areaDetails] = await Promise.all([
    prisma.skill.findMany({
      select: { description: true, id: true, name: true },
      where: { id: { in: skillIds } },
    }),
    prisma.learnerSkill.findMany({ where: { skillId: { in: skillIds }, userId: goal.userId } }),
    loadAreaDetails({ chapterIds, primaryCourseId: goal.primaryCourseId }),
  ]);

  const textById = new Map(texts.map((row) => [row.id, row]));
  const learnerSkillById = new Map(learnerSkills.map((row) => [row.skillId, row]));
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
        phase: skill.phase,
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

  const phaseChallengesRequired = await arePhaseChallengesRequired({
    goalKind: goal.kind,
    readSubscription: readActiveSubscription,
    userId: goal.userId,
  });

  const built = buildGoalMapAreas({
    areaDetails,
    items,
    nodes,
    phaseChallengesRequired,
    phases: parsePlanPhases(saved?.phases),
    todayBlocks,
  });

  const courseIds = built.areas.flatMap((area) => {
    const details = areaDetails.get(area.areaId);
    return [area.courseId ?? [], details?.courseIds ?? []].flat();
  });

  return {
    ...built,
    courseIds: [...new Set(courseIds)],
    finished: isPathFinished({ items, phaseChallengesRequired }),
    items,
    plan: graph,
    savedPlan: saved,
    todayBlocks,
  };
}
