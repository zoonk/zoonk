import "server-only";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../language/reading-script/_utils/learner-script";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { readFinishedChapter } from "../mind-maps/finished-chapters";
import { withSetDone } from "../sets/_utils/set-done";
import { readFocusedBlockSeconds } from "./_utils/block-timing";
import { withLiveAwards } from "./_utils/completion-story";
import { findLessonFinish } from "./_utils/lesson-block";
import { getNetScore, getNetScoredItemIds } from "./_utils/net-score";
import { getBlockAnswers, loadSessionAnswers } from "./_utils/session-answers";
import { type OwnedStudyBlock, findOwnedStudyBlock } from "./_utils/study-session-access";
import { readBlockPayload } from "./block-payload";
import { type CompletionStory } from "./completion-story-contract";
import { basicStory, doneBeat } from "./story-facts";

async function readLegacyStory({
  block,
  session,
  userId,
}: Extract<OwnedStudyBlock, { status: "ready" }>): Promise<CompletionStory> {
  if (block.kind === "learn") {
    const run = await findLessonFinish({
      block,
      session,
      timeZone: getAnswerTimeZone({ goal: session.goal }),
      userId,
    });

    return basicStory({
      chapter: run ? await readFinishedChapter(run.contentIds) : null,
      completionId: block.id,
      opening: doneBeat({
        brainPower: block.brainPower,
        completionId: block.id,
        correct: run?.correctAnswers ?? 0,
        seconds: run?.seconds ?? null,
        taskKind: block.kind,
        total: (run?.correctAnswers ?? 0) + (run?.incorrectAnswers ?? 0),
      }),
    });
  }

  const sessionAnswers = await loadSessionAnswers({
    blocks: session.blocks,
    sessionId: session.id,
    userId,
  });

  const answers = getBlockAnswers({ answers: sessionAnswers, block });
  const netItemIds = getNetScoredItemIds([block]);

  const netScore =
    netItemIds.length > 0
      ? await getNetScore({ itemIds: netItemIds, sessionId: session.id, userId })
      : null;

  return basicStory({
    completionId: block.id,
    opening: doneBeat({
      brainPower: block.brainPower,
      completionId: block.id,
      correct: answers.filter(({ isCorrect }) => isCorrect).length,
      netScore,
      seconds: readFocusedBlockSeconds(block),
      taskKind: block.kind,
      total: answers.length,
    }),
  });
}

export async function getStudyBlockStory(input: { blockId: string; sessionId: string }) {
  const owned = await findOwnedStudyBlock(input);

  if (owned.status !== "ready") {
    return owned;
  }

  const { block, userId } = owned;
  const { checkpointAbandoned, story, storyFacts } = readBlockPayload(block);

  if ((block.status !== "completed" && !checkpointAbandoned) || (!story && storyFacts)) {
    return { status: "notFound" as const };
  }

  const settled = story ?? (await readLegacyStory(owned));

  return {
    status: "ready" as const,
    story: await inLearnerScript(
      await withSetDone({
        blockId: block.id,
        story: await withLiveAwards({ completedAt: block.completedAt, story: settled, userId }),
      }),
      { language: getGoalContentLanguage(owned.session.goal), userId },
    ),
  };
}
