import "server-only";
import { db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type AllowanceLimit } from "../../../entitlements/contract";
import { areLiveCallsAvailable } from "../../../live-calls/_utils/live-call-providers";
import { saveDayBeforeActivity } from "../../../sessions/save-day-before-activity";
import { type PreparingCall } from "../../conversations/call-writing-contract";
import { type SpeakingFormat, type SpeakingTaskFormat } from "../speaking-format";
import { getSpeakingTask } from "../speaking-formats";
import {
  type ExamSpeakingSetup,
  findCallStartLimit,
  findExamSpeakingSetup,
  hasSpeakingAccess,
} from "./exam-speaking-setup";

export type StartExamTaskResult =
  | PreparingCall
  | { conversationId: string; status: "ready" }
  | { limit: AllowanceLimit; status: "limitReached" }
  | { status: "callsPaused" | "notFound" | "notLanguage" | "plusRequired" };

function isCardFor({
  format,
  scenario,
  task,
}: {
  format: SpeakingFormat;
  scenario: unknown;
  task: SpeakingTaskFormat;
}): boolean {
  const examTask = isJsonObject(scenario) ? scenario.examTask : null;

  return (
    isJsonObject(examTask) &&
    examTask.exam === format.exam &&
    examTask.level === format.level &&
    examTask.task === task.key
  );
}

export async function findWaitingExamTask({
  format,
  goal,
  task,
}: ExamSpeakingSetup & { task: SpeakingTaskFormat }): Promise<{ id: string } | null> {
  const waiting = await db.query.languageConversations.findMany({
    columns: { id: true, scenario: true },
    orderBy: { createdAt: "asc" },
    where: {
      goalId: goal.id,
      kind: "examSpeaking",
      sectionId: { isNull: true },
      startedAt: { isNull: true },
      status: "ready",
      userId: goal.userId,
    },
  });

  return waiting.find((row) => isCardFor({ format, scenario: row.scenario, task })) ?? null;
}

export async function startExamTask({
  goalId,
  task,
  userId,
}: {
  goalId: string;
  task: string;
  userId: string;
}): Promise<StartExamTaskResult> {
  const setup = await findExamSpeakingSetup({ goalId, userId });

  if (!setup) {
    return { status: "notLanguage" };
  }

  const taskFormat = getSpeakingTask({ format: setup.format, task });

  if (!taskFormat) {
    return { status: "notFound" };
  }

  if (!(await hasSpeakingAccess(goalId))) {
    return { status: "plusRequired" };
  }

  if (!areLiveCallsAvailable()) {
    return { status: "callsPaused" };
  }

  const usedUp = await findCallStartLimit({ subject: { goalId } });

  if (usedUp) {
    return { limit: usedUp, status: "limitReached" };
  }

  const waiting = await findWaitingExamTask({ ...setup, task: taskFormat });

  if (!waiting) {
    return {
      status: "preparing",
      writing: { goalId, kind: "examTask", task: taskFormat.key, userId },
    };
  }

  await saveDayBeforeActivity({ goalId, language: setup.goal.targetLanguage, userId });
  return { conversationId: waiting.id, status: "ready" };
}
