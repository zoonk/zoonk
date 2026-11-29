import "server-only";
import { prisma } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { loadAnswerEvents } from "../../learner/_utils/load-answer-events";
import { loadSkillEvidence } from "../../learner/_utils/load-skill-claims";
import { toSkillStatus } from "../../learner/_utils/skill-status";
import { type DeepenCard } from "../deepen-card-contract";
import { type DeepenTopicOperation } from "../plan-contract";
import { getCoreLessons } from "../planner/core-first";
import { getSkillArea, getWrittenTestAreas } from "../planner/graph-areas";
import { type PlannedItem } from "../planner/plan-items";
import { findMockToFollow, loadMockMisses } from "./mock-misses";
import { type PlanContext, getStateTargetDate } from "./plan-context";

const MIN_CORRECT = 3;
const HEALTHY_RECALL = 0.8;

type AnswerCount = { correct: number; total: number };

export type DeepeningDonor = {
  area: string;
  count: AnswerCount | null;
  lessonId: string;
  scheduledFor: Date;
  skillId: string;
  tier: number;
  weight: number;
};

async function readDonorEvidence({
  context,
  skillIds,
}: {
  context: PlanContext;
  skillIds: string[];
}) {
  const { goal, state } = context;
  const { userId } = goal;

  const [answers, evidence, memory, mock, openRuns] = await Promise.all([
    loadAnswerEvents({ skillIds, userId }),
    loadSkillEvidence({ goalId: goal.id, skillIds, userId }),
    prisma.learnerSkill.findMany({ where: { skillId: { in: skillIds }, userId } }),
    goal.kind === "exam" ? findMockToFollow({ goalId: goal.id, now: context.today }) : null,
    prisma.learningEvent.findMany({
      select: { contentIds: true },
      where: { endedAt: null, kind: { in: ["lesson", "review"] }, userId },
    }),
  ]);

  const target = getStateTargetDate(state) ?? context.today;

  const recalled = new Set(
    memory.flatMap((learnerSkill) => {
      const status = toSkillStatus({ learnerSkill, now: target });
      return (status.retrievability ?? 0) >= HEALTHY_RECALL ? [learnerSkill.skillId] : [];
    }),
  );

  const seen = new Set<string>();

  const counts = answers.reduce((totals, answer) => {
    if (
      (answer.kind !== "practice" && answer.kind !== "test") ||
      !answer.itemId ||
      seen.has(answer.itemId)
    ) {
      return totals;
    }

    seen.add(answer.itemId);
    const count = totals.get(answer.skillId) ?? { correct: 0, total: 0 };

    return totals.set(answer.skillId, {
      correct: count.correct + Number(answer.isCorrect),
      total: count.total + 1,
    });
  }, new Map<string, AnswerCount>());

  const mockMisses = mock ? await loadMockMisses(mock.id) : new Map();

  return {
    counts,
    missed: new Set([...evidence.answeredWrong, ...mockMisses.keys()]),
    openedLessons: new Set(openRuns.flatMap((run) => getString(run.contentIds, "lessonId") ?? [])),
    recalled,
  };
}

export async function listDeepeningDonors({
  area,
  context,
  items,
  opened,
  operation,
  ranks,
}: {
  area: string;
  context: PlanContext;
  items: readonly PlannedItem[];
  opened: ReadonlySet<string>;
  operation: DeepenTopicOperation;
  ranks: ReadonlyMap<string, number>;
}): Promise<DeepeningDonor[]> {
  const { graph, settings } = context.state;
  const protectedIds = new Set(settings.deepenings?.flatMap((entry) => entry.lessonIds));
  const writtenAreas = getWrittenTestAreas(graph);

  const bySkill = Map.groupBy(
    items.filter((item) => item.kind === "lesson" && item.status !== "skipped"),
    (item) => item.skillId,
  );

  const skills = graph.skills.filter((skill) => {
    const own = getSkillArea({ graph, skill });

    return (
      own !== area &&
      !writtenAreas.has(own) &&
      !skill.outcome &&
      bySkill.has(skill.skillId) &&
      (operation.payFrom?.includes(own) ?? true)
    );
  });

  if (skills.length === 0) {
    return [];
  }

  const { counts, missed, openedLessons, recalled } = await readDonorEvidence({
    context,
    skillIds: skills.map((skill) => skill.skillId),
  });

  const donors = skills.flatMap((skill) => {
    const own = getSkillArea({ graph, skill });
    const lessons = bySkill.get(skill.skillId) ?? [];

    const working =
      lessons.some((item) => item.status !== "todo") &&
      lessons.some((item) => item.status === "todo");

    if (
      missed.has(skill.skillId) ||
      working ||
      lessons.some((item) => openedLessons.has(item.lessonId ?? ""))
    ) {
      return [];
    }

    const focused = settings.focusAreas.includes(own);
    const reduced = settings.reducedAreas.includes(own);
    const count = counts.get(skill.skillId);

    const strength =
      count &&
      recalled.has(skill.skillId) &&
      count.correct >= MIN_CORRECT &&
      count.correct / count.total >= HEALTHY_RECALL;

    const named = operation.payFrom?.includes(own) === true;

    const ordered = lessons.toSorted(
      (a, b) =>
        (ranks.get(a.lessonId ?? "") ?? Infinity) - (ranks.get(b.lessonId ?? "") ?? Infinity),
    );

    const core = getCoreLessons(ordered.length);
    const weight = skill.weight ?? 1;

    return ordered
      .flatMap((item, index): DeepeningDonor[] => {
        if (
          !item.lessonId ||
          item.status !== "todo" ||
          opened.has(item.key) ||
          protectedIds.has(item.lessonId) ||
          item.scheduledFor === null ||
          item.scheduledFor < context.today ||
          (index < core && !named)
        ) {
          return [];
        }

        return [
          {
            area: own,
            count: strength && index >= core ? count : null,
            lessonId: item.lessonId,
            scheduledFor: item.scheduledFor,
            skillId: skill.skillId,
            tier:
              strength && index >= core
                ? Number(focused)
                : 2 + Number(!reduced) + Number(focused) + Number(index < core),
            weight,
          },
        ];
      })
      .toReversed();
  });

  return donors.toSorted(
    (a, b) =>
      a.tier - b.tier || a.weight - b.weight || b.scheduledFor.getTime() - a.scheduledFor.getTime(),
  );
}

export function describeDeepeningDonors(donors: readonly DeepeningDonor[]): DeepenCard["donors"] {
  return [...Map.groupBy(donors, (donor) => donor.area)].map(([area, lessons]) => {
    const skills = new Map(lessons.map(({ count, skillId }) => [skillId, count]));
    const counts = [...skills.values()];

    const evidence = counts.every((count) => count !== null)
      ? {
          correct: counts.reduce((sum, count) => sum + (count?.correct ?? 0), 0),
          kind: "strength" as const,
          total: counts.reduce((sum, count) => sum + (count?.total ?? 0), 0),
        }
      : { kind: "priority" as const };

    return { area, evidence, lessons: lessons.length };
  });
}
