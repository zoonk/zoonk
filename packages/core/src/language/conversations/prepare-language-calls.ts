import "server-only";
import { generateConversationScenario } from "@zoonk/ai/tasks/language/conversation-scenario";
import { type Goal, db, matching, tables } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import { hasUnitCalls } from "../../checkpoints/_utils/call-access";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { type LanguageUnit } from "../units/language-units";
import { findCheckpointUnit, toCheckpointScenarioUnit } from "./_utils/checkpoint-block";
import { getSpeakingLevel } from "./_utils/conversation-goal";
import { checkedScenario, toScenarioUnit } from "./_utils/conversation-scenario";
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
  const next = await db.query.planItems.findFirst({
    orderBy: { position: "asc" },
    where: {
      chapterId: { isNotNull: true },
      kind: "checkpoint",
      plan: { goalId: goal.id },
      status: "todo",
    },
  });

  return next && (await hasUnitCalls({ goal }))
    ? findCheckpointUnit({ chapterId: next.chapterId, goal })
    : null;
}

async function listScenarioWritings({ goalId, userId }: LearnerGoal): Promise<CallWriting[]> {
  const goal = await db.query.goals.findFirst({ where: { id: goalId, kind: "language", userId } });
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
  const call = await db.query.languageConversations.findFirst({
    columns: { goalId: true, kind: true, scenario: true, sectionId: true, startedAt: true },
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
  const draft = await db.query.learnerCallScenarios.findFirst({
    where: { goal: { kind: "language", userId }, id: draftId, userId },
    with: { goal: true },
  });

  if (!draft || !draft.goal.targetLanguage || !isCefrLevel(draft.level)) {
    return false;
  }

  if (draft.content) {
    return true;
  }

  // The POST paid for the first run, including its step retries. A new run after a failure pays again.
  if (!draft.runId) {
    const claimed = await db
      .update(tables.learnerCallScenarios)
      .set({ runId: attemptId })
      .where(matching.learnerCallScenarios({ id: draftId, runId: { isNull: true }, userId }));

    if ((claimed.rowCount ?? 0) === 0) {
      return false;
    }
  } else if (draft.runId !== attemptId) {
    const decision = await claimUsageFor({
      generated: true,
      kind: "conversation",
      subject: { goalId: draft.goalId },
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

  await db
    .update(tables.learnerCallScenarios)
    .set({ ...toProvenanceData(provenance), content: checkedScenario(data) })
    .where(matching.learnerCallScenarios({ generatedAt: { isNull: true }, id: draftId, userId }));

  return true;
}
