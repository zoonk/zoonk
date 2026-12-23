import { answerStudyQuestion } from "@zoonk/core/sessions/answer-study-question";
import { studyAnswerInputSchema } from "@zoonk/core/sessions/contract";
import { type StudyAnswerOutcome } from "@zoonk/learn/session/session-types";
import { appPostRoute } from "../lib/http/app-post-route";
import { readStudyAnswer } from "../lib/session/read-study-answer";

export const POST = appPostRoute<{ blockId: string; sessionId: string }>(
  "studyAnswerRoute",
  async (request, { blockId, sessionId }): Promise<StudyAnswerOutcome> => {
    const input = await readStudyAnswer({
      params: { blockId, sessionId },
      request,
      route: "studyAnswerRoute",
      schema: studyAnswerInputSchema,
    });

    if (!input) {
      return { status: "failed" };
    }

    const result = await answerStudyQuestion({ blockId, input, sessionId });

    if (result.status === "ready") {
      return { feedback: result.feedback, status: "answered" };
    }

    return result.status === "alreadyAnswered" || result.status === "blockNotActive"
      ? result
      : { status: "failed" };
  },
);
