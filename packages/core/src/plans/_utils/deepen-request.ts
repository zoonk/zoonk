import "server-only";
import { randomUUID } from "node:crypto";
import { listFinishedLessonIds } from "../../catalog/_utils/finished-lessons";
import { type DeepenTopicOperation } from "../deepen-operation-contract";
import { getSkillArea } from "../path/graph-areas";
import { type PlanGraphSkill } from "../path/plan-state";
import {
  type DeepenLesson,
  findDeepenLessons,
  loadDeepenAnchor,
  loadDeepenAnchors,
} from "./deepen-library";
import { matchesObjective } from "./deepen-objective";
import { type PlanContext } from "./plan-context";

export type PlanEditLesson = {
  anchor: DeepenLesson;
  area: string;
  finished: boolean;
  skill: PlanGraphSkill;
  stepTopic: string | null;
};

export type OpenDeepening = {
  id: string;
  operation: DeepenTopicOperation;
  status: "declined" | "proposed";
};

function getDeepenSkill({
  anchor,
  context,
  preferred,
}: {
  anchor: DeepenLesson;
  context: PlanContext;
  preferred?: string | null;
}) {
  // A chapter teaches its plan topic through lessons tagged only with narrower skills.
  const taught = new Set([
    ...anchor.skills.map(({ skill }) => skill.id),
    ...anchor.chapters.flatMap(({ chapter }) => chapter.goalSkills.map((tag) => tag.skillId)),
  ]);

  const skills = context.state.graph.skills.filter((skill) => taught.has(skill.skillId));
  return skills.find((skill) => skill.skillId === preferred) ?? skills[0];
}

export async function getPlanEditLesson({
  context,
  lessonId,
  stepSkillId,
  stepTopic,
}: {
  context: PlanContext;
  lessonId: string;
  stepSkillId?: string | null;
  stepTopic: string | null;
}): Promise<PlanEditLesson | undefined> {
  const userId = context.goal.userId;

  const [anchor, finished] = await Promise.all([
    loadDeepenAnchor({ lessonId, userId }),
    listFinishedLessonIds(context.goal),
  ]);

  if (!anchor) {
    return undefined;
  }

  const placed = context.items.find((item) => item.lessonId === lessonId);
  const skill = getDeepenSkill({ anchor, context, preferred: stepSkillId ?? placed?.skillId });

  return (
    skill && {
      anchor,
      area: getSkillArea(skill),
      finished: placed?.status !== "todo" && (placed?.status === "done" || finished.has(anchor.id)),
      skill,
      stepTopic,
    }
  );
}

export async function prepareDeepening({
  context,
  count,
  lesson,
  objective,
}: {
  context: PlanContext;
  count?: number;
  lesson: PlanEditLesson;
  objective: string;
}): Promise<DeepenTopicOperation> {
  const { anchor, finished, skill } = lesson;
  const selected = context.state.settings.deepenings ?? [];

  const excluded = [
    ...context.items.flatMap((item) =>
      item.lessonId && item.status !== "skipped" ? [item.lessonId] : [],
    ),
    ...selected.flatMap((entry) => entry.lessonIds),
  ];

  const ready = await findDeepenLessons({
    anchor,
    count,
    excluded,
    objective,
    organizationId: context.goal.organizationId,
    skillId: skill.skillId,
    skillName: skill.name,
    userId: context.goal.userId,
  });

  return {
    anchorLessonId: anchor.id,
    kind: "deepenTopic",
    lessonIds: ready.map(({ id }) => id),
    objective,
    redo: finished ? { minutes: Math.max(1, anchor.estimatedMinutes) } : null,
    requestId: randomUUID(),
    skillId: skill.skillId,
    write: ready.length === 0 ? 1 : 0,
  };
}

export type PlannedTopic = { title: string };

export async function matchPlannedTopic({
  context,
  objective,
}: {
  context: PlanContext;
  objective: string;
}): Promise<PlanEditLesson | { plannedTopic: PlannedTopic } | undefined> {
  // A topic passed over before the learner's start isn't in their plan: asking for it adds it.
  const skills = context.state.graph.skills.filter(
    (skill) => !skill.pastLevel && matchesObjective({ objective, text: skill.name }),
  );

  const direct = new Set(skills.map((skill) => skill.skillId));

  const matches = context.items.filter(
    (item) =>
      item.kind === "lesson" &&
      item.status !== "skipped" &&
      (direct.has(item.skillId ?? "") || matchesObjective({ objective, text: item.titleSnapshot })),
  );

  const ordered = matches.toSorted(
    (a, b) => Number(b.status === "done") - Number(a.status === "done"),
  );

  const anchors = await loadDeepenAnchors({
    lessonIds: ordered.flatMap((item) => item.lessonId ?? []),
    userId: context.goal.userId,
  });

  const byId = new Map(anchors.map((anchor) => [anchor.id, anchor]));

  for (const item of ordered) {
    const anchor = byId.get(item.lessonId ?? "");
    const skill = anchor && getDeepenSkill({ anchor, context, preferred: item.skillId });

    if (anchor && skill) {
      return {
        anchor,
        area: getSkillArea(skill),
        finished: item.status === "done",
        skill,
        stepTopic: null,
      };
    }
  }

  return direct.size > 0 || matches.length > 0 ? { plannedTopic: { title: objective } } : undefined;
}
