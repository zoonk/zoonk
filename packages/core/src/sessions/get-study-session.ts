import "server-only";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { withCappedNext } from "./_utils/capped-next";
import { loadStudySessionView } from "./_utils/load-session-view";
import { type StudySessionView } from "./_utils/session-view";
import { findOwnedStudySession } from "./_utils/study-session-access";
import { type StudySessionTimeZoneInput } from "./contract";

export type StudySessionResult =
  | { session: StudySessionView; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Requires ownership of the requested session. */
export async function getStudySession({
  input,
  sessionId,
  showsMapReview,
}: {
  input: StudySessionTimeZoneInput;
  sessionId: string;
  showsMapReview?: boolean;
}): Promise<StudySessionResult> {
  const owned = await findOwnedStudySession(sessionId);

  if (owned.status !== "ready") {
    return owned;
  }

  const view = await loadStudySessionView({
    session: owned.session,
    showsMapReview,
    timeZone: getAnswerTimeZone({ goal: owned.session.goal, timeZone: input.timeZone }),
    userId: owned.userId,
  });

  const { view: session } = await withCappedNext({ userId: owned.userId, view });
  return { session, status: "ready" };
}
