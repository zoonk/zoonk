import "server-only";
import { generateConversationScenario } from "@zoonk/ai/tasks/language/conversation-scenario";
import { type Goal, prisma } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import { arePhaseChallengesRequired } from "../../checkpoints/_utils/phase-challenge-access";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { readUnitCallFact } from "../../plans/_utils/unit-call-fact";
import { type LanguageUnit } from "../units/language-units";
import { findCheckpointUnit, toCheckpointScenarioUnit } from "./_utils/checkpoint-block";
import { getSpeakingLevel } from "./_utils/conversation-goal";
import { toScenarioUnit } from "./_utils/conversation-scenario";
import {
  findSpeakingMockSetup,
  findWaitingSpeakingMock,
  writeSpeakingMock,
} from "./_utils/speaking-mock";
import { findUnitScenario, getScenarioRegion } from "./_utils/unit-scenario";
import { type CallWriting } from "./call-writing-contract";

export { writeUnitScenario } from "./_utils/conversation-scenario";

type LearnerGoal = { goalId: string; userId: string };

async function findBossUnit(goal: Goal): Promise<LanguageUnit | null> {
  const boss = await prisma.planItem.findFirst({
    orderBy: { position: "asc" },
    where: { kind: "boss", plan: { goalId: goal.id }, status: "todo" },
  });

  if (!boss || !(await arePhaseChallengesRequired({ goalKind: goal.kind, userId: goal.userId }))) {
    return null;
  }

  return findCheckpointUnit({ goal, planItemId: boss.id });
}

/** The current unit's practice call and the next checkpoint's call, both shared at the level. */
async function findNextUnitCall(goal: Goal): Promise<LanguageUnit | null> {
  const next = await prisma.planItem.findFirst({
    orderBy: { position: "asc" },
    where: {
      chapterId: { not: null },
      facts: { gt: 0, path: ["unitCall", "minutes"] },
      kind: "checkpoint",
      plan: { goalId: goal.id },
      status: "todo",
    },
  });

  return next?.chapterId && readUnitCallFact(next.facts)
    ? findCheckpointUnit({ chapterId: next.chapterId, goal, planItemId: next.id })
    : null;
}

async function listScenarioWritings({ goalId, userId }: LearnerGoal): Promise<CallWriting[]> {
  const goal = await prisma.goal.findFirst({ where: { id: goalId, kind: "language", userId } });
  const targetLanguage = goal?.targetLanguage;

  if (!goal || !targetLanguage) {
    return [];
  }

  const [level, current, boss, unitCall] = await Promise.all([
    getSpeakingLevel({ goal, targetLanguage, userId }),
    findCheckpointUnit({ goal, planItemId: null }),
    findBossUnit(goal),
    findNextUnitCall(goal),
  ]);

  const units = [current, boss, unitCall].filter(
    (unit, index, all): unit is LanguageUnit =>
      unit !== null && all.findIndex((other) => other?.chapterId === unit.chapterId) === index,
  );

  const targetRegion = getScenarioRegion(goal);

  const missing = await Promise.all(
    units.map(async (unit) =>
      (await findUnitScenario({ chapterId: unit.chapterId, level, targetRegion })) ? [] : [unit],
    ),
  );

  return missing
    .flat()
    .map((unit) => ({
      kind: "unitScenario",
      level,
      targetRegion,
      unit: toScenarioUnit(toCheckpointScenarioUnit({ goal, targetLanguage, unit })),
      userId,
    }));
}

async function findSpeakingMockWriting({ goalId, userId }: LearnerGoal): Promise<CallWriting[]> {
  const setup = await findSpeakingMockSetup({ goalId, userId });

  return setup && !(await findWaitingSpeakingMock(setup))
    ? [{ goalId, kind: "speakingMock", userId }]
    : [];
}

/** Internal, for session preparation: the calls the learner may start soon that aren't written. */
export async function listLanguageCallWritings(learner: LearnerGoal): Promise<CallWriting[]> {
  const writings = await Promise.all([
    listScenarioWritings(learner),
    findSpeakingMockWriting(learner),
  ]);

  return writings.flat();
}

/** Internal, for the call writing workflow: writes nothing while a mock is already waiting. */
export async function prepareSpeakingMock({ goalId, userId }: LearnerGoal): Promise<void> {
  const setup = await findSpeakingMockSetup({ goalId, userId });

  if (setup && !(await findWaitingSpeakingMock(setup))) {
    await writeSpeakingMock(setup);
  }
}

function readExamTaskKey(scenario: unknown): string | null {
  const examTask = isJsonObject(scenario) ? scenario.examTask : null;
  return isJsonObject(examTask) && typeof examTask.task === "string" ? examTask.task : null;
}

/**
 * Internal, for the review workflow once it settled a call: a speaking mock or a task try the
 * learner connected to is followed by the next one, written ahead. Read from the completed call, so
 * a retried settle decides the same.
 */
export async function findNextCallWriting({
  conversationId,
  userId,
}: {
  conversationId: string;
  userId: string;
}): Promise<CallWriting | null> {
  const call = await prisma.languageConversation.findFirst({
    select: { goalId: true, kind: true, scenario: true, sectionId: true, startedAt: true },
    where: { id: conversationId, status: "completed", userId },
  });

  if (!call?.goalId || !call.startedAt) {
    return null;
  }

  const { goalId } = call;
  const isTaskTry = call.kind === "examSpeaking" && !call.sectionId;
  const task = isTaskTry ? readExamTaskKey(call.scenario) : null;

  if (task) {
    return { goalId, kind: "examTask", task, userId };
  }

  return call.kind === "speakingMock" ? { goalId, kind: "speakingMock", userId } : null;
}

export async function writePersonalScenario({
  attemptId,
  draftId,
  userId,
}: Extract<CallWriting, { kind: "personal" }> & { attemptId: string }): Promise<boolean> {
  const draft = await prisma.learnerCallScenario.findFirst({
    include: { goal: true },
    where: { goal: { kind: "language", userId }, id: draftId, userId },
  });

  if (!draft || !draft.goal.targetLanguage || !isCefrLevel(draft.level)) {
    return false;
  }

  if (draft.content) {
    return true;
  }

  // The POST paid for the first run, including its step retries. A new run after a failure pays again.
  if (!draft.runId) {
    const claimed = await prisma.learnerCallScenario.updateMany({
      data: { runId: attemptId },
      where: { id: draftId, runId: null, userId },
    });

    if (claimed.count === 0) {
      return false;
    }
  } else if (draft.runId !== attemptId) {
    const decision = await claimUsageFor({
      generated: true,
      kind: "conversation",
      targetId: attemptId,
      userId,
    });

    if (decision.status !== "allowed") {
      return false;
    }
  }

  const { data, provenance } = await generateConversationScenario({
    analytics: { contentScope: "personal", distinctId: userId, goalId: draft.goalId },
    learnerLanguage: draft.goal.language,
    level: draft.level,
    situation: draft.situation,
    targetLanguage: draft.goal.targetLanguage,
    targetRegion: draft.targetRegion,
  });

  await prisma.learnerCallScenario.updateMany({
    data: { ...toProvenanceData(provenance), content: data },
    where: { generatedAt: null, id: draftId, userId },
  });

  return true;
}
