import { isLiveCallAvailable } from "@zoonk/ai/tasks/language/live-call-session";
import "server-only";
import { prisma } from "@zoonk/db";
import { hasActiveSubscription } from "../../auth/subscription";
import { type AllowanceLimit } from "../../entitlements/contract";
import { readBlockPayload } from "../../sessions/block-payload";
import { saveDayBeforeActivity } from "../../sessions/save-day-before-activity";
import { getLearnerSession } from "../../users/get-session";
import { findCallStartLimit } from "../exam-speaking/_utils/exam-speaking-setup";
import { startExamTask } from "../exam-speaking/_utils/start-exam-task";
import { checkpointTopics, resolveCheckpointCallScenario } from "./_utils/checkpoint-block";
import {
  type CheckpointRefusal,
  findBlockConversation,
  findCheckpointBlock,
  startCheckpointCall,
} from "./_utils/checkpoint-call";
import { createConversation } from "./_utils/create-conversation";
import { isPlusOnlyLiveCall } from "./_utils/live-call-plus";
import { practiceSource } from "./_utils/practice-source";
import { scopeCall } from "./_utils/site-call";
import { findSpeakingMockSetup, findWaitingSpeakingMock } from "./_utils/speaking-mock";
import { type PreparingCall } from "./call-writing-contract";
import { type LanguageCheckpointCall } from "./checkpoint-call-contract";
import { type LanguageConversationStartInput } from "./conversation-contract";

type StartedCall =
  | { conversationId: string; sessionId?: string; status: "ready" }
  | { status: "notFound" | "notLanguage" | "unauthorized" };

export type StartLanguageConversationResult =
  | PreparingCall
  | StartedCall
  | CheckpointRefusal
  | { limit: AllowanceLimit; status: "limitReached" }
  | { status: "callsPaused" | "plusRequired" };

export type OpenLanguageCheckpointCallResult =
  | LanguageCheckpointCall
  | { status: "notFound" | "unauthorized" };

async function startPractice({
  input,
  userId,
}: {
  input: Extract<LanguageConversationStartInput, { kind: "practice" | "personal" }>;
  userId: string;
}): Promise<StartLanguageConversationResult> {
  const data = await practiceSource({ source: input, userId });

  if (data === "notLanguage") {
    return { status: data };
  }

  if (!data) {
    return { status: "notFound" };
  }

  if (input.kind === "practice" && input.previewId && input.previewId !== data.previewId) {
    return { status: "notFound" };
  }

  if (!isLiveCallAvailable()) {
    return { status: "callsPaused" };
  }

  const { scenario, goal, targetLanguage, level, chapterId, language, writing } = data;

  if (input.kind === "personal" || input.previewId || !scenario) {
    if (
      isPlusOnlyLiveCall({ kind: "practice", minutes: input.minutes }) &&
      !(await hasActiveSubscription())
    ) {
      return { status: "plusRequired" };
    }

    const limit = await findCallStartLimit();

    if (limit) {
      return { limit, status: "limitReached" };
    }
  }

  if (!scenario) {
    return { status: "preparing", writing };
  }

  await saveDayBeforeActivity({ goalId: input.goalId, language: targetLanguage, userId });

  const conversation = await createConversation({
    chapterId,
    goal,
    kind: "practice",
    language,
    level,
    markChanged: true,
    minutes: input.minutes,
    scenario,
    targetLanguage,
    userId,
  });

  return { conversationId: conversation.id, status: "ready" };
}

async function readCheckpointCall({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}): Promise<OpenLanguageCheckpointCallResult> {
  const found = await findCheckpointBlock({ blockId, userId });

  if (found.status !== "ready") {
    return found;
  }

  const { block } = found;
  const { goal, targetLanguage, unit } = found.checkpoint;

  const existing = await findBlockConversation(blockId);

  if (existing) {
    return existing.userId === userId
      ? { conversationId: existing.id, status: "ready" }
      : { status: "notFound" };
  }

  const checkpoint = readBlockPayload(block).checkpoint;
  const challenge = checkpoint?.kind ?? "boss";
  const conversation = checkpoint?.weeklyActivity === "conversation";
  const practice = conversation || Boolean(checkpoint?.unitCall);

  const { level, minutes, scenario } = await resolveCheckpointCallScenario({
    checkpoint,
    goal,
    targetLanguage,
    unit,
    userId,
  });

  if (!scenario) {
    return {
      challenge,
      status: "preparing",
      topics: checkpointTopics(unit),
      unitTitle: unit.title,
      ...(conversation && { weeklyActivity: "conversation" as const }),
    };
  }

  return {
    intro: {
      challenge: practice ? null : challenge,
      character: scenario.character,
      exam: null,
      examTask: null,
      kind: practice ? "practice" : "checkpoint",
      level,
      minutes,
      situation: scenario.situation,
      targetLanguage,
      title: scenario.title,
      ...(conversation && { weeklyActivity: "conversation" as const }),
    },
    status: "notStarted",
  };
}

async function startSpeakingMock({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<StartLanguageConversationResult> {
  const setup = await findSpeakingMockSetup({ goalId, userId });

  if (!setup) {
    return { status: "notLanguage" };
  }

  if (!isLiveCallAvailable()) {
    return { status: "callsPaused" };
  }

  const waiting = await findWaitingSpeakingMock(setup);

  if (!waiting) {
    const limit = await findCallStartLimit();

    if (limit) {
      return { limit, status: "limitReached" };
    }

    return { status: "preparing", writing: { goalId, kind: "speakingMock", userId } };
  }

  await saveDayBeforeActivity({ goalId, language: setup.goal.targetLanguage, userId });
  return { conversationId: waiting.id, status: "ready" };
}

export async function startLanguageConversation(
  source: LanguageConversationStartInput,
): Promise<StartLanguageConversationResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const input = await scopeCall({ organizationId: session.site?.organizationId, source, userId });

  if (!input) {
    return { status: "notFound" };
  }

  if (input.kind === "checkpoint") {
    return startCheckpointCall({ blockId: input.blockId, userId });
  }

  if (input.kind === "speakingMock") {
    return startSpeakingMock({ goalId: input.goalId, userId });
  }

  if (input.kind === "examSpeaking") {
    return startExamTask({ goalId: input.goalId, task: input.task, userId });
  }

  return startPractice({ input, userId });
}

/** Read-only: the Start POST creates the conversation, or asks for its scenario to be written. */
export async function openLanguageCheckpointCall(
  blockId: string,
): Promise<OpenLanguageCheckpointCallResult> {
  "use cache: private";

  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (
    !(await scopeCall({
      organizationId: session.site?.organizationId,
      source: { blockId, kind: "checkpoint" },
      userId: session.user.id,
    }))
  ) {
    return { status: "notFound" };
  }

  const completed = await prisma.languageConversation.findFirst({
    where: { status: "completed", studyBlockId: blockId, userId: session.user.id },
  });

  if (completed) {
    return { conversationId: completed.id, status: "ready" };
  }

  return readCheckpointCall({ blockId, userId: session.user.id });
}
