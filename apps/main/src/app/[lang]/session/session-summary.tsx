import { type SessionPageView } from "@zoonk/core/sessions/get-session-page-view";
import { getStudySessionSummary } from "@zoonk/core/sessions/get-study-session-summary";
import { getSession } from "@zoonk/core/users/get-session";
import { type StudySession } from "@zoonk/learn/session/session-types";
import { SessionNotFound } from "./session-not-found";
import { SessionSummaryClient } from "./session-summary-client";

export type SessionFacts = Pick<SessionPageView, "goal" | "localDate" | "userId">;

export async function SessionSummaryView({
  facts,
  requested,
  session,
  stopped,
}: {
  facts: SessionFacts;
  requested: boolean;
  session: StudySession;
  stopped: boolean;
}) {
  const [result, viewer] = await Promise.all([
    getStudySessionSummary({ input: {}, sessionId: session.id, showsMapReview: true }),
    getSession(),
  ]);

  if (result.status !== "ready") {
    return <SessionNotFound />;
  }

  return (
    <SessionSummaryClient
      day={session}
      goalKind={facts.goal.kind}
      isGuest={Boolean(viewer?.user.isAnonymous)}
      localDate={facts.localDate}
      requested={requested}
      key={session.id}
      sessionId={session.id}
      stopped={stopped}
      summary={result.summary}
    />
  );
}
