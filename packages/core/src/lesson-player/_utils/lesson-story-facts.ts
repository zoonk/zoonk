import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { finishLessonChapters } from "../../mind-maps/finished-chapters";
import { type ProgressChange } from "../../sessions/_utils/session-progress";
import { type StoryFacts, basicStory, doneBeat } from "../../sessions/story-facts";

export async function recordLessonStoryFacts(
  tx: TransactionClient,
  {
    blockId,
    goalId,
    planItemIds,
    userId,
    energy,
    earned,
    runId,
  }: {
    blockId?: string;
    goalId: string | null;
    planItemIds: string[];
    userId: string;
    energy: ProgressChange;
    earned: {
      brainPower: ProgressChange;
      certificateCodes: string[];
      outcome: {
        brainPower: number;
        correctAnswers: number;
        incorrectAnswers: number;
        seconds: number;
      };
    };
    runId: string;
  },
) {
  const chapter = await finishLessonChapters(tx, { eventId: runId, goalId, planItemIds, userId });
  const completionId = blockId ?? runId;

  const opening = doneBeat({
    brainPower: earned.outcome.brainPower,
    completionId,
    correct: earned.outcome.correctAnswers,
    seconds: earned.outcome.seconds,
    taskKind: "learn",
    total: earned.outcome.correctAnswers + earned.outcome.incorrectAnswers,
  });

  const facts: StoryFacts = {
    brainPower: earned.brainPower,
    certificateCodes: earned.certificateCodes,
    chapter: basicStory({ chapter, completionId, opening }).beats.find(
      (beat) => beat.kind === "chapter",
    ),
    energy,
    opening,
  };

  const value = JSON.stringify(facts);

  if (blockId) {
    await tx.$executeRaw`
      UPDATE study_session_blocks
      SET payload = payload || jsonb_build_object('storyFacts', ${value}::jsonb)
      WHERE id = ${blockId}::uuid
    `;
  } else {
    await tx.$executeRaw`
      UPDATE learning_events
      SET content_ids = content_ids || jsonb_build_object('storyFacts', ${value}::jsonb)
      WHERE id = ${runId}::uuid
    `;
  }
}
