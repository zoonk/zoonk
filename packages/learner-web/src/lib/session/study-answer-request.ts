import {
  type StudyAnswerOutcome,
  type StudyQuestionAnswer,
} from "@zoonk/learn/session/session-types";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { postToApp } from "../http/post-to-app";

export async function sendStudyAnswer({
  blockId,
  sessionId,
  ...answer
}: {
  answer: StudyQuestionAnswer;
  blockId: string;
  durationMs: number;
  itemId: string;
  sessionId: string;
}): Promise<StudyAnswerOutcome> {
  const outcome = await postToApp<StudyAnswerOutcome>({
    body: { ...answer, timeZone: getLocalTimeZone() },
    path: `/api/study-sessions/${encodeURIComponent(sessionId)}/blocks/${encodeURIComponent(blockId)}/answers`,
  });

  return outcome ?? { status: "failed" };
}
