import "server-only";
import { type Goal, db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type GoalPlan } from "../../learner/_utils/goal-skill-graph";
import { readGoalPlan } from "../../learner/_utils/read-goal-plan";
import { toSkillStatus } from "../../learner/_utils/skill-status";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { isWorkFinished } from "../../plans/_utils/work-progress";
import { type PathItem } from "../../plans/path/path-item";
import { readPathItems } from "../../plans/path/path-items";
import { isPathLesson } from "../../plans/path/path-stages";
import { resolveViewGoal } from "../_utils/resolve-view-goal";
import { type ChapterViewResult, buildChapterView } from "../chapter/_utils/build-chapter-view";
import { releaseChapterLocation } from "../chapter/_utils/release-chapter";
import { type MapSkill } from "./map-contract";

async function loadChapterProgress({
  goal,
  nodes,
  now,
  skillIds,
}: {
  goal: Goal;
  nodes: GoalPlan["skills"];
  now: Date;
  skillIds: string[];
}) {
  const [texts, progress] =
    skillIds.length > 0
      ? await Promise.all([
          db.query.skills.findMany({
            columns: { description: true, id: true, name: true },
            where: { id: { in: [...skillIds] } },
          }),
          db.query.learnerSkills.findMany({
            where: { skillId: { in: [...skillIds] }, userId: goal.userId },
          }),
        ])
      : [[], []];

  const byId = new Map(texts.map((skill) => [skill.id, skill]));
  const learnerById = new Map(progress.map((row) => [row.skillId, row]));

  const skills = nodes.flatMap((node): MapSkill[] => {
    const text = byId.get(node.id);

    if (!text) {
      return [];
    }

    const { fading, retrievability, state } = toSkillStatus({
      learnerSkill: learnerById.get(node.id),
      now,
    });

    return [
      {
        description: text.description,
        fading,
        name: text.name,
        prerequisiteIds: [...node.prerequisiteIds],
        retrievability,
        skillId: node.id,
        state,
      },
    ];
  });

  return {
    skills,
    studied: new Set(progress.filter((row) => row.reps > 0).map((row) => row.skillId)),
  };
}

function locateChapter({
  chapterId,
  items,
  plan,
}: {
  chapterId: string;
  items: PathItem[];
  plan: GoalPlan;
}) {
  const inChapter = items.filter((item) => item.chapterId === chapterId);
  const itemSkills = new Set(inChapter.flatMap((item) => item.skillId ?? []));

  const nodes = plan.skills.filter(
    (skill) => skill.areaId === chapterId || itemSkills.has(skill.id),
  );

  const chapters = [...new Set(items.flatMap((item) => item.chapterId ?? []))];
  const index = chapters.indexOf(chapterId);

  if (index === -1) {
    return null;
  }

  const done = inChapter.length > 0 && inChapter.every((item) => isWorkFinished(item.status));
  const next = items.find((item) => item.status === "todo");
  const pendingState = next?.chapterId === chapterId ? ("current" as const) : ("upcoming" as const);

  return {
    nextChapterId: chapters[index + 1] ?? null,
    nodes,
    position: index + 1,
    state: done ? ("done" as const) : pendingState,
  };
}

export async function getPathChapterView({
  chapterId,
  goalId,
}: {
  chapterId: string;
  goalId?: string;
}): Promise<ChapterViewResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  if (!isUuid(chapterId)) {
    return { status: "notFound" };
  }

  const { goal } = resolved;

  const [path, plan, now, saved] = await Promise.all([
    readPathItems(goal.userId, goal.id),
    readGoalPlan(goal.id),
    getRequestInstant(),
    readSavedPlan(goal.userId, goal.id),
  ]);

  const items = (path ?? []).filter((item) => isPathLesson(item));

  const planned = locateChapter({ chapterId, items, plan });
  const location = planned ?? (await releaseChapterLocation({ chapterId, goal, saved }));

  if (!location) {
    return { status: "notFound" };
  }

  return buildChapterView({
    activeLessonIds: [],
    chapterId,
    goal,
    items,
    loadSkills: (skillIds) => loadChapterProgress({ goal, nodes: location.nodes, now, skillIds }),
    location: { ...location, skillIds: location.nodes.map((skill) => skill.id) },
    path: path ?? [],
    plan,
    planned: Boolean(planned),
    saved,
  });
}
