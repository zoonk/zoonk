import { reachLanguageCheckpointFixture } from "@zoonk/testing/fixtures/language";
import {
  bossCheckpoint,
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { createLanguageLearner } from "./language-learner";

export async function createLanguageChallenge({ plus = false }: { plus?: boolean }) {
  const learner = await createLanguageLearner({ withSubscription: plus });

  const [{ checkpoint: boss }, session] = await Promise.all([
    reachLanguageCheckpointFixture(learner),
    studySessionFixture({ goalId: learner.goal.id, userId: learner.user.id }),
  ]);

  const block = await studySessionBlockFixture({
    kind: "checkpoint",
    payload: { checkpoint: bossCheckpoint(0), planItemId: boss.id },
    position: 0,
    sessionId: session.id,
  });

  return { ...learner, block, boss };
}
