import "server-only";
import { startOnce } from "@/workflows/_shared/run-token";
import {
  challengeQuestionsWorkflow,
  getChallengeQuestionsToken,
} from "@/workflows/goals/challenge-questions-workflow";
import { ensureWritingPrompts } from "@/workflows/sessions/writing-prompt-workflow";
import { type StopWriting } from "@zoonk/core/stops/stop-action-contract";
import { NextResponse } from "next/server";
import { errors, httpStatus } from "./api-errors";
import { lessonSetAsideError, usageDecisionError } from "./lesson-player-errors";
import { startLessonWriting } from "./lesson-writing";

function preparing({
  generationId,
  kind,
}: {
  generationId: string | null;
  kind: StopWriting["kind"];
}) {
  return NextResponse.json(
    { generationId, kind, status: "preparing" },
    { status: httpStatus.accepted },
  );
}

async function writeLesson(lessonId: string) {
  const result = await startLessonWriting(lessonId);

  switch (result.status) {
    case "generating":
      return preparing({ generationId: result.generationId, kind: "lesson" });
    case "ready":
      return preparing({ generationId: null, kind: "lesson" });
    case "refused":
      return usageDecisionError(result.decision);
    case "setAside":
      return lessonSetAsideError();
    case "unauthorized":
      return errors.unauthorized();
    case "notFound":
      return errors.notFound();
    default:
      return result satisfies never;
  }
}

function writeQuestions({
  analytics,
  claim,
  key,
  quickFormat,
  writes,
}: Extract<StopWriting, { kind: "questions" }>["request"]) {
  return startOnce(
    challengeQuestionsWorkflow,
    [{ analytics, claim, goalId: analytics.goalId, key, later: false, quickFormat, writes }],
    getChallengeQuestionsToken({ key }),
  );
}

export async function respondWithStopWriting(writing: StopWriting) {
  switch (writing.kind) {
    case "essay": {
      const prompts = await ensureWritingPrompts(writing.input);
      const generationId = prompts.status === "writing" ? prompts.runId : null;
      return preparing({ generationId, kind: "essay" });
    }
    case "lesson":
      return writeLesson(writing.lessonId);
    case "mock":
      return preparing({ generationId: null, kind: "mock" });
    case "questions":
      return preparing({ generationId: await writeQuestions(writing.request), kind: "questions" });
    default:
      return writing satisfies never;
  }
}
