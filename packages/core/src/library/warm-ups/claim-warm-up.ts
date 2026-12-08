import { type generateWarmUpCards } from "@zoonk/ai/tasks/warm-up/write-warm-up-cards";
import "server-only";
import { type ExamBlueprint, type Goal, type WarmUp, prisma } from "@zoonk/db";
import { getContentCountryScope } from "../content-country";
import { type CurriculumScope } from "../curriculum/curriculum-scope";
import { readLearnerExamStructure, toLearnerBlueprint } from "../exams/words/learner-exam";
import { NO_FINISHED_LESSON } from "./_utils/no-finished-lesson-sql";
import { type GoalWarmUp } from "./warm-up-contract";
import { getWarmUpKey } from "./warm-up-key";

export type WarmUpInput = Pick<
  Parameters<typeof generateWarmUpCards>[0],
  "practitioner" | "country" | "goal" | "kind" | "language" | "subjects" | "targetLanguage"
>;

export type WarmUpClaim =
  | { status: "none" }
  | { id: string; status: "following" }
  | { id: string; status: "ready" }
  | { id: string; input: WarmUpInput; status: "claimed" };

const STALE_CLAIM_MS = 10 * 60 * 1000;

/**
 * Internal workflow bridge: the calling run has already authorized its goal and decided its scope.
 * A first build keeps the deck it linked even when a retry decides another scope, since its wait
 * may already show it. A run that decided the goal's `current` scope after a write changed it
 * replaces a deck linked for another scope, such as one an older run linked meanwhile.
 */
export async function claimWarmUp({
  current = false,
  goalId,
  scope,
  workflowRunId,
}: {
  current?: boolean;
  goalId: string;
  scope: CurriculumScope;
  workflowRunId: string;
}): Promise<WarmUpClaim> {
  const goal = await prisma.goal.findUnique({
    include: { examBlueprint: true, warmUp: { select: { identityKey: true } } },
    where: { id: goalId },
  });

  if (!goal || goal.kind === "explain" || goal.audience !== (scope.audience ?? null)) {
    return { status: "none" };
  }

  const identityKey = getWarmUpKey({ ...scope, kind: goal.kind });
  const replace = shouldReplaceDeck({ current, goal, identityKey });
  const kept = await readReadyWarmUpId(replace ? null : goal.warmUpId);

  if (kept) {
    return { id: kept, status: "ready" };
  }

  if (!identityKey || !scope.generalGoal) {
    return { status: "none" };
  }

  const languageIdentity = { identityKey, language: goal.language };

  await prisma.warmUp.createMany({
    data: [{ ...languageIdentity, runId: workflowRunId }],
    skipDuplicates: true,
  });

  const stored = await prisma.warmUp.findUniqueOrThrow({ where: { languageIdentity } });

  if (stored.status === "ready") {
    await linkWarmUp({ audience: goal.audience, current: replace, goalId, id: stored.id });
    return { id: stored.id, status: "ready" };
  }

  if (stored.status === "failed") {
    return { status: "none" };
  }

  // Linked while it's written, so the goal's waits know a deck is on its way.
  await linkWarmUp({ audience: goal.audience, current: replace, goalId, id: stored.id });

  const claimed = await prisma.warmUp.updateMany({
    data: { claimedAt: new Date(), runId: workflowRunId },
    where: {
      OR: [{ runId: workflowRunId }, { claimedAt: { lt: new Date(Date.now() - STALE_CLAIM_MS) } }],
      id: stored.id,
      status: "writing",
    },
  });

  if (claimed.count === 0) {
    const ready = await readWarmUpStatus(stored.id);

    if (ready.status === "writing") {
      return { id: stored.id, status: "following" };
    }

    return ready.status === "ready" ? { id: stored.id, status: "ready" } : { status: "none" };
  }

  return {
    id: stored.id,
    input: {
      country: getContentCountryScope(scope),
      goal: scope.generalGoal,
      kind: goal.kind,
      language: goal.language,
      practitioner: goal.audience === "practitioner",
      subjects: await readWarmUpSubjects(goal),
      ...(scope.targetLanguage && { targetLanguage: scope.targetLanguage }),
    },
    status: "claimed",
  };
}

async function readWarmUpSubjects({
  examBlueprint,
  kind,
  language,
}: Pick<Goal, "kind" | "language"> & { examBlueprint: ExamBlueprint | null }): Promise<
  string[] | undefined
> {
  if (kind !== "exam" || examBlueprint?.visibility !== "public" || examBlueprint.ownerId) {
    return undefined;
  }

  const blueprint = await toLearnerBlueprint({
    blueprint: examBlueprint,
    language,
    wording: "store",
  });

  return readLearnerExamStructure(blueprint)?.subjects.map(({ name }) => name);
}

function shouldReplaceDeck({
  current,
  goal,
  identityKey,
}: {
  current: boolean;
  goal: { audience: CurriculumScope["audience"]; warmUp: { identityKey: string } | null };
  identityKey: string | null;
}): boolean {
  const storedKey = goal.warmUp?.identityKey;

  if (storedKey && storedKey.startsWith("practitioner:") !== (goal.audience === "practitioner")) {
    return true;
  }

  return Boolean(current && identityKey && storedKey !== identityKey);
}

/** A goal keeps its first ready deck; until it has one, it follows the deck claimed for it. */
async function linkWarmUp({
  audience,
  current,
  goalId,
  id,
}: {
  audience: CurriculumScope["audience"];
  current: boolean;
  goalId: string;
  id: string;
}): Promise<void> {
  await prisma.goal.updateMany({
    data: { warmUpId: id },
    where: {
      audience: audience ?? null,
      id: goalId,
      ...(!current && { OR: [{ warmUpId: null }, { warmUp: { status: { not: "ready" } } }] }),
    },
  });
}

/** Internal: a goal's deck as its waits see it: on its way, ready, or none once it failed. */
export async function readWarmUpState(warmUpId: string | null): Promise<GoalWarmUp | null> {
  if (!warmUpId) {
    return null;
  }

  const deck = await prisma.warmUp.findUnique({
    select: { id: true, status: true },
    where: { id: warmUpId },
  });

  if (!deck || deck.status === "failed") {
    return null;
  }

  return { id: deck.id, status: deck.status };
}

/** Internal workflow bridge: whether a goal's learner can still meet the first lesson wait that shows a deck. */
export async function canShowFirstLessonWarmUp(goalId: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<unknown[]>`
    SELECT 1 FROM goals g WHERE g.id = ${goalId}::uuid AND ${NO_FINISHED_LESSON}`;

  return rows.length > 0;
}

/** The one rule for which deck a learner is handed: only a ready one has its checked cards. */
export async function readReadyWarmUpId(warmUpId: string | null): Promise<string | null> {
  const deck = await readWarmUpState(warmUpId);
  return deck?.status === "ready" ? deck.id : null;
}

/**
 * A claim links its goal while the deck is written, so the deck it reaches is already the goal's.
 * A write that cleared the link since owes the goal a deck for its new scope instead.
 */
export async function readWarmUpStatus(
  id: string,
): Promise<Pick<WarmUp, "status"> | { status: "missing" }> {
  const deck = await prisma.warmUp.findUnique({ select: { status: true }, where: { id } });
  return { status: deck?.status ?? "missing" };
}

export async function holdsWarmUpClaim({
  id,
  workflowRunId,
}: {
  id: string;
  workflowRunId: string;
}): Promise<boolean> {
  return Boolean(
    await prisma.warmUp.findFirst({ where: { id, runId: workflowRunId, status: "writing" } }),
  );
}

export async function failWarmUp({
  id,
  workflowRunId,
}: {
  id: string;
  workflowRunId: string;
}): Promise<void> {
  await prisma.warmUp.updateMany({
    data: { status: "failed" },
    where: { id, runId: workflowRunId, status: "writing" },
  });
}
