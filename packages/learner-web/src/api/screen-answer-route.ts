import { answerBlockScreen } from "@zoonk/core/sessions/answer-block-screen";
import { blockScreenAnswerInputSchema } from "@zoonk/core/sessions/block-screen-contract";
import { type ScreenAnswerOutcome } from "@zoonk/learn/session/session-types";
import { appPostRoute } from "../lib/http/app-post-route";
import { readStudyAnswer } from "../lib/session/read-study-answer";

export const POST = appPostRoute<{ blockId: string; sessionId: string }>(
  "screenAnswerRoute",
  async (request, { blockId, sessionId }): Promise<ScreenAnswerOutcome> => {
    const input = await readStudyAnswer({
      params: { blockId, sessionId },
      request,
      route: "screenAnswerRoute",
      schema: blockScreenAnswerInputSchema,
    });

    if (!input) {
      return { status: "failed" };
    }

    const result = await answerBlockScreen({ blockId, input, sessionId });

    if (result.status === "ready") {
      return { result: result.result, status: "answered" };
    }

    return result.status === "alreadyAnswered" || result.status === "blockNotActive"
      ? { status: result.status }
      : { status: "failed" };
  },
);
