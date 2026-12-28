import { createHash } from "node:crypto";
import "server-only";
import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type Filter, type Goal, count, db, matching, tables } from "@zoonk/db";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { claimUsageFor } from "../entitlements/claim-usage";
import { loadListeningSkillIds } from "../exams/listening/listening-skills";
import { getPlacementQuickFormat } from "../learner/placement/placement-quick-format";
import { getGoalField, getItemAudienceFilter } from "../library/items/item-field";
import { loadQuestionBank } from "../library/items/load-question-bank";
import { type QuestionBank } from "../library/items/question-bank";
import { leaveOutCompanyWritten } from "../library/lessons/company-written";
import { loadNonObjectiveSkillIds } from "../lookahead/placement-item-skills";
import { mistakesOf, openVisibleMistakeWhere } from "../mistakes/_utils/visible-mistake";
import { type PathItem } from "../plans/path/path-item";
import { type PlanGraph, type PlanSettings } from "../plans/path/plan-state";
import { loadExamStructure } from "../sessions/_utils/exam-structure";
import { getSkippedSkillIds } from "../sessions/_utils/review-skills";
import { QUESTION_CAP } from "../sessions/question-cap";
import { loadCheckpointCandidates } from "./_utils/checkpoint-candidates";
import { type ChallengeQuestionsRequest } from "./challenge-questions";
import { getFightQuestionSkills } from "./checkpoint-minutes";
import {
  type ChallengeQuestionWrite,
  listTaughtSkills,
  orderFightSkills,
  planChallengeWrites,
} from "./checkpoint-rules";

/**
 * Nothing writes a listening question or a written exam's task on demand, and a company that wrote
 * its own lessons is asked for no more.
 */
async function listWrittenSkills({
  goal,
  skillIds,
}: {
  goal: Goal;
  skillIds: readonly string[];
}): Promise<string[]> {
  if (skillIds.length === 0 || goal.kind === "language") {
    return [];
  }

  const unwritten = await loadNonObjectiveSkillIds(goal.id);
  return leaveOutCompanyWritten(skillIds.filter((skillId) => !unwritten.has(skillId)));
}

export async function canWriteStopQuestions(input: {
  goal: Goal;
  skillIds: readonly string[];
}): Promise<boolean> {
  const skillIds = await listWrittenSkills(input);
  return skillIds.length > 0;
}

export async function loadFightSkillIds({
  goal,
  graph,
  items,
  lessonIds,
  settings,
  stage,
}: {
  goal: Goal;
  graph: PlanGraph;
  items: readonly PathItem[];
  lessonIds: readonly string[];
  settings: PlanSettings;
  stage: number | null;
}): Promise<string[]> {
  const rows =
    lessonIds.length > 0
      ? await db.query.lessonSkills.findMany({
          columns: { lessonId: true, skillId: true },
          orderBy: { createdAt: "asc" },
          where: { lessonId: { in: [...lessonIds] } },
        })
      : [];

  const skipped = getSkippedSkillIds({ graph, settings });
  const all = [...new Set(rows.map((row) => row.skillId))];
  const kept = all.filter((skillId) => !skipped.has(skillId));

  const taught = listTaughtSkills({
    graphSkills: graph.skills,
    items,
    skillIds: kept.length > 0 ? kept : all,
    stage,
  });

  const { skillIds } = getFightQuestionSkills({
    listeningSkillIds: await loadListeningSkillIds(goal.id),
    skillIds: taught,
  });

  const [missed, seen] = await Promise.all([
    db
      .selectDistinct({ skillId: tables.mistakes.skillId })
      .from(tables.mistakes)
      .where(
        matching.mistakes({
          ...openVisibleMistakeWhere,
          ...mistakesOf(goal),
          skillId: { in: [...skillIds] },
        }),
      ),
    db
      .selectDistinct({ skillId: tables.attempts.skillId })
      .from(tables.attempts)
      .where(matching.attempts({ skillId: { in: skillIds }, userId: goal.userId })),
  ]);

  const chapters = Map.groupBy(
    items.filter((item) => item.lessonId && lessonIds.includes(item.lessonId)),
    (item) => item.chapterId ?? item.skillId,
  );

  return orderFightSkills({
    chapters: [...chapters.values()].map((lessons) => [
      ...new Set(
        lessons.flatMap((lesson) =>
          rows.flatMap((row) =>
            row.lessonId === lesson.lessonId && skillIds.includes(row.skillId) ? [row.skillId] : [],
          ),
        ),
      ),
    ]),
    missed: new Set(missed.flatMap((row) => row.skillId ?? [])),
    seen: new Set(seen.flatMap((row) => row.skillId ?? [])),
  });
}

const KEY_LENGTH = 32;

function toKey(parts: readonly unknown[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, KEY_LENGTH);
}

async function claimWriting({
  goalId,
  planItemId,
  userId,
}: {
  goalId: string;
  planItemId: string;
  userId: string;
}): Promise<
  | Extract<ChallengeQuestionsRequest, { status: "refused" | "unauthorized" }>
  | { holdId?: string; status: "allowed" }
> {
  const decision = await claimUsageFor({
    kind: "assist",
    subject: { goalId },
    targetId: planItemId,
    userId,
  });

  return decision.status === "allowed" || decision.status === "unauthorized"
    ? decision
    : { decision, status: "refused" };
}

async function admitWriting({
  goal,
  key,
  platform,
  targetId,
  writes,
}: Pick<StopQuestions, "goal" | "platform" | "targetId"> & {
  key: string;
  writes: ChallengeQuestionWrite[];
}): Promise<ChallengeQuestionsRequest> {
  const { userId } = goal;
  const claim = await claimWriting({ goalId: goal.id, planItemId: targetId, userId });

  if (claim.status !== "allowed") {
    return claim;
  }

  return {
    analytics: {
      distinctId: userId,
      goalId: goal.id,
      ...(claim.holdId && { holdId: claim.holdId }),
      platform,
    },
    key,
    quickFormat: getPlacementQuickFormat(await loadExamStructure(goal)),
    status: "start",
    writes,
  };
}

type StopQuestions = {
  goal: Goal;
  /** Where the learner's request came from; null for a preparation with no request. */
  platform: AnalyticsPlatform | null;
  skillIds: readonly string[];
  target: number;
  targetId: string;
};

/** The questions a stop's fight or practice still needs written; `ready` when there's nothing to write. */
export async function planStopQuestions({
  goal,
  platform,
  skillIds,
  target,
  targetId,
}: StopQuestions): Promise<ChallengeQuestionsRequest> {
  const written = await listWrittenSkills({ goal, skillIds });

  if (written.length === 0) {
    return { status: "ready" };
  }

  const { userId } = goal;

  const candidates = await loadCheckpointCandidates({
    bank: await loadQuestionBank({ goal }),
    examBlueprintId: goal.examBlueprintId,
    skillIds: written,
    userId,
  });

  const writes = planChallengeWrites(
    written.map((skillId) => ({
      questions: candidates.filter((candidate) => candidate.skillId === skillId).length,
      skillId,
    })),
    target,
  );

  if (writes.length === 0) {
    return { status: "ready" };
  }

  return admitWriting({ goal, key: toKey(written.toSorted()), platform, targetId, writes });
}

/**
 * The same for a learner's start that found too few. Null when there's nothing to write, the goal
 * has no writer or the claim is refused: the stop then starts with the questions there are.
 */
export async function requestStopQuestions(
  input: StopQuestions,
): Promise<Extract<ChallengeQuestionsRequest, { status: "start" }> | null> {
  const request = await planStopQuestions(input);
  return request.status === "start" ? request : null;
}

async function countBySkill(where: Filter<"items">): Promise<Map<string, number>> {
  const rows = await db
    .select({ skillId: tables.items.skillId, total: count() })
    .from(tables.items)
    .where(matching.items(where))
    .groupBy(tables.items.skillId);

  return new Map(rows.map((row) => [row.skillId, row.total]));
}

/** Three on each of four topics: the ten a Review asks, and two to spare for the ones a check drops. */
const REVIEWED_SKILLS = 4;
const REVIEW_QUESTIONS = 12;

/**
 * The questions a goal's next Review is short of, spread over the first topics somebody can write
 * for. One answered lately doesn't count, so the Review doesn't repeat itself.
 */
export async function planReviewQuestions({
  bank,
  coming,
  goal,
  picks,
  since,
  skillIds,
  targetId,
}: Pick<StopQuestions, "goal" | "skillIds" | "targetId"> & {
  bank: QuestionBank;
  /** How many questions already on their way each skill gets. */
  coming: ReadonlyMap<string, number>;
  /** The ways of answering the goal's Review asks. */
  picks: readonly OptionSelect[];
  /** A question answered from here on was asked lately. */
  since: Date;
}): Promise<ChallengeQuestionsRequest> {
  const written = (await listWrittenSkills({ goal, skillIds })).slice(0, REVIEWED_SKILLS);

  if (written.length === 0) {
    return { status: "ready" };
  }

  const quickFormat = getPlacementQuickFormat(await loadExamStructure(goal));

  const askable = {
    ...getItemAudienceFilter({
      bank,
      examBlueprintId: goal.examBlueprintId,
      field: getGoalField(goal.details),
      picks,
      userId: goal.userId,
    }),
    format: quickFormat,
    skillId: { in: written },
  } satisfies Filter<"items">;

  const [held, rested] = await Promise.all([
    // What the writer itself counts toward its target.
    countBySkill({
      ...getItemAudienceFilter({ bank, examBlueprintId: goal.examBlueprintId, picks: [1] }),
      format: quickFormat,
      skillId: { in: written },
    }),
    countBySkill({
      ...askable,
      NOT: { attempts: { answeredAt: { gte: since }, userId: goal.userId } },
    }),
  ]);

  const ready = written.map((skillId) => ({
    questions: (rested.get(skillId) ?? 0) + (coming.get(skillId) ?? 0),
    skillId,
  }));

  const total = ready.reduce((sum, { questions }) => sum + questions, 0);

  if (total >= QUESTION_CAP && ready.every(({ questions }) => questions > 0)) {
    return { status: "ready" };
  }

  const needed = Math.ceil(REVIEW_QUESTIONS / written.length);

  const writes = ready.flatMap(({ questions, skillId }) => {
    const questionsPerSkill = needed - questions;
    const saved = (held.get(skillId) ?? 0) + (coming.get(skillId) ?? 0);

    return questionsPerSkill > 0
      ? [{ questionsPerSkill, skillIds: [skillId], target: saved + questionsPerSkill }]
      : [];
  });

  return writes.length === 0
    ? { status: "ready" }
    : admitWriting({
        goal,
        // Learners short of the same questions share one run, and no other request joins it.
        key: `review:${toKey([bank.owner.organizationId, goal.examBlueprintId, quickFormat, writes])}`,
        platform: null,
        targetId,
        writes,
      });
}
