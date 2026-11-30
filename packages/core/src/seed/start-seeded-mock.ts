import "server-only";
import { recordFollowUps } from "../follow-ups/owe-follow-ups";
import { findStudySessionFor } from "../sessions/_utils/study-session-access";
import { startStudyBlockFor } from "../sessions/start-study-block";
import { addSeededMock } from "./add-seeded-mock";

export async function startSeededMock({
  goalId,
  sessionId,
  userId,
}: {
  goalId: string;
  sessionId: string;
  userId: string;
}): Promise<string> {
  const { blockId } = await addSeededMock({ goalId, sessionId, userId });
  const owned = await findStudySessionFor({ sessionId, userId });

  const block =
    owned.status === "ready"
      ? owned.session.blocks.find((candidate) => candidate.id === blockId)
      : null;

  if (owned.status !== "ready" || !block) {
    throw new Error("The mock needs today's study session. Try Ana without --away.");
  }

  const started = await startStudyBlockFor({
    input: {},
    owe: recordFollowUps,
    owned: { ...owned, block },
    trackAnalytics: false,
  });

  if (started.status !== "ready") {
    throw new Error(`The mock could not start (${started.status}). Try Ana with Plus.`);
  }

  return blockId;
}
