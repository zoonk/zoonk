import { postToApp } from "@/lib/http/post-to-app";
import { requestSpokenGrade } from "@/lib/speech/spoken-answer-request";
import { type SayItListenOutcome } from "@zoonk/learn/session/session-types";
import { type SayItActions } from "@zoonk/player/lesson/say-it-step";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";

/** A block's say-it, answered out loud through the API or on its listening screen through Main. */
export function getSayItRequests({
  blockId,
  refresh,
  sessionId,
}: {
  blockId: string;
  refresh: () => void;
  sessionId: string;
}): SayItActions {
  return {
    listen: async (input) => {
      const outcome = await postToApp<SayItListenOutcome>({
        body: { ...input, timeZone: getLocalTimeZone() },
        path: `/api/study-sessions/${encodeURIComponent(sessionId)}/blocks/${encodeURIComponent(blockId)}/say-it-answers`,
      });

      return outcome ?? { status: "failed" };
    },
    record: ({ attemptId, audio, durationMs, micStartupMs, stepId }) =>
      requestSpokenGrade({
        attemptId,
        audio,
        durationMs,
        micStartupMs,
        sayItBlockId: blockId,
        stepId,
        studySessionId: sessionId,
      }),
    refresh,
  };
}
