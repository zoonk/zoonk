import "server-only";
import { generateConversationScenario } from "@zoonk/ai/tasks/language/conversation-scenario";
import { type Goal, and, prisma } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import { hasUnitCalls } from "../../checkpoints/_utils/call-access";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { toProvenanceData } from "../../library/_utils/library-rows";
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

async function findNextUnitCall(goal: Goal): Promise<LanguageUnit | null> {
  const next = await prisma.orm.public.PlanItem.where((row) =>
    and(
      row.chapterId.isNotNull(),
      row.kind.eq("checkpoint"),
      row.plan.some((plan) => plan.goalId.eq(goal.id)),
      row.status.eq("todo"),
    ),
  )
    .orderBy((row) => row.position.asc())
    .first();

  return next && (await hasUnitCalls({ goalKind: goal.kind, userId: goal.userId }))
    ? findCheckpointUnit({ chapterId: next.chapterId, goal })
    : null;
}

async function listScenarioWritings({ goalId, userId }: LearnerGoal): Promise<CallWriting[]> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId, kind: "language", userId }).first();
  const targetLanguage = goal?.targetLanguage;

  if (!goal || !targetLanguage) {
    return [];
  }

  const [level, current, unitCall] = await Promise.all([
    getSpeakingLevel({ goal, targetLanguage, userId }),
    findCheckpointUnit({ goal }),
    findNextUnitCall(goal),
  ]);

  const units = [current, unitCall].filter(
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
  const call = await prisma.orm.public.LanguageConversation.where({
    id: conversationId,
    status: "completed",
    userId,
  })
    .select("goalId", "kind", "scenario", "sectionId", "startedAt")
    .first();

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
  const draft = await prisma.orm.public.LearnerCallScenario.where((row) =>
    and(
      row.goal.some((goal) => and(goal.kind.eq("language"), goal.userId.eq(userId))),
      row.id.eq(draftId),
      row.userId.eq(userId),
    ),
  )
    .include("goal")
    .first();

  if (!draft || !draft.goal.targetLanguage || !isCefrLevel(draft.level)) {
    return false;
  }

  if (draft.content) {
    return true;
  }

  // The POST paid for the first run, including its step retries. A new run after a failure pays again.
  if (!draft.runId) {
    const claimed = await prisma.orm.public.LearnerCallScenario.where({
      id: draftId,
      runId: null,
      userId,
    }).updateAndCount({ runId: attemptId });

    if (claimed === 0) {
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

  await prisma.orm.public.LearnerCallScenario.where({
    generatedAt: null,
    id: draftId,
    userId,
  }).updateAndCount({ ...toProvenanceData(provenance), content: data });

  return true;
}
