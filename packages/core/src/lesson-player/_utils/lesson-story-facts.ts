import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { finishLessonChapters, toFinishedChapterIds } from "../../mind-maps/finished-chapters";
import { type ProgressChange } from "../../sessions/_utils/session-progress";
import { type StoryFacts, basicStory, doneBeat } from "../../sessions/story-facts";
import { mergeLearningEventContentIds } from "../../stats/record-learning-event";

export async function recordLessonStoryFacts(
  tx: TransactionClient,
  {
    block,
    goalId,
    planItemIds,
    userId,
    energy,
    earned,
    runId,
  }: {
    block: Pick<StudySessionBlock, "id" | "sessionId"> | null;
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
  const chapter = await finishLessonChapters(tx, { goalId, planItemIds, userId });
  const completionId = block?.id ?? runId;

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

  await mergeLearningEventContentIds(tx, runId, {
    ...toFinishedChapterIds(chapter),
    ...(block
      ? { studySessionBlockId: block.id, studySessionId: block.sessionId }
      : { storyFacts: facts }),
  });

  if (block) {
    await tx.$executeRaw`
      UPDATE study_session_blocks
      SET payload = payload || jsonb_build_object('storyFacts', ${JSON.stringify(facts)}::jsonb)
      WHERE id = ${block.id}::uuid
    `;
  }
}
