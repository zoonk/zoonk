import { appPostRoute, readJsonBody } from "@/lib/http/app-post-route";
import { sayItListeningInputSchema } from "@zoonk/core/sessions/say-it-contract";
import { answerSayItListening } from "@zoonk/core/sessions/say-it-listening";
import { type SayItListenOutcome } from "@zoonk/learn/session/session-types";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

const idSchema = uuidSchema();

export const POST = appPostRoute<{ blockId: string; sessionId: string }>(
  "sayItAnswerRoute",
  async (request, { blockId, sessionId }): Promise<SayItListenOutcome> => {
    const input = sayItListeningInputSchema.safeParse(await readJsonBody(request));

    if (
      !input.success ||
      !idSchema.safeParse(blockId).success ||
      !idSchema.safeParse(sessionId).success
    ) {
      return { status: "failed" };
    }

    const result = await answerSayItListening({ blockId, input: input.data, sessionId });

    if (result.status === "ready") {
      return { result: result.result, status: "answered" };
    }

    return result.status === "alreadyAnswered" || result.status === "blockNotActive"
      ? { status: result.status }
      : { status: "failed" };
  },
);
