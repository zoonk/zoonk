import { type ScreenAnswerOutcome } from "@zoonk/learn/session/session-types";
import { type BlockScreenActions } from "@zoonk/player/lesson/block-screen";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { postToApp } from "../http/post-to-app";
import { requestSpokenGrade } from "../speech/spoken-answer-request";

export function getBlockScreenRequests({
  blockId,
  refresh,
  sessionId,
}: {
  blockId: string;
  refresh: () => void;
  sessionId: string;
}): BlockScreenActions {
  return {
    answer: async (input) => {
      const outcome = await postToApp<ScreenAnswerOutcome>({
        body: { ...input, timeZone: getLocalTimeZone() },
        path: `/api/study-sessions/${encodeURIComponent(sessionId)}/blocks/${encodeURIComponent(blockId)}/screen-answers`,
      });

      return outcome ?? { status: "failed" };
    },
    record: (input) => requestSpokenGrade({ ...input, blockId, studySessionId: sessionId }),
    refresh,
  };
}
