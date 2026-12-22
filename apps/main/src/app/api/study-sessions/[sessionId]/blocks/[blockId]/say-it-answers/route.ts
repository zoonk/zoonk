import { sayItListeningInputSchema } from "@zoonk/core/sessions/say-it-contract";
import { answerSayItListening } from "@zoonk/core/sessions/say-it-listening";
import { type SayItListenOutcome } from "@zoonk/learn/session/session-types";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";
import { readStudyAnswer } from "@zoonk/learner-web/lib/session/read-study-answer";

export const POST = appPostRoute<{ blockId: string; sessionId: string }>(
  "sayItAnswerRoute",
  async (request, { blockId, sessionId }): Promise<SayItListenOutcome> => {
    const input = await readStudyAnswer({
      params: { blockId, sessionId },
      request,
      route: "sayItAnswerRoute",
      schema: sayItListeningInputSchema,
    });

    if (!input) {
      return { status: "failed" };
    }

    const result = await answerSayItListening({ blockId, input, sessionId });

    if (result.status === "ready") {
      return { result: result.result, status: "answered" };
    }

    return result.status === "alreadyAnswered" || result.status === "blockNotActive"
      ? { status: result.status }
      : { status: "failed" };
  },
);
