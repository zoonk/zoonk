import "server-only";
import { type StudySessionBlock, type TransactionClient, executeSql, sql } from "@zoonk/db";
import { finishLessonChapters, toFinishedChapterIds } from "../../mind-maps/finished-chapters";
import { type StoryFacts, doneBeat } from "../../sessions/story-facts";
import { type ProgressChange } from "../../stats/credit-activity";
import { mergeLearningEventContentIds } from "../../stats/record-learning-event";
import { type FinishFacts } from "../../stops/_utils/finish-facts";

export async function recordLessonStoryFacts(
  tx: TransactionClient,
  {
    block,
    finish,
    goalId,
    planItemIds,
    userId,
    energy,
    earned,
    runId,
  }: {
    block: Pick<StudySessionBlock, "id" | "sessionId"> | null;
    finish: FinishFacts | null;
    goalId: string | null;
    planItemIds: string[];
    userId: string;
    energy: ProgressChange;
    earned: {
      brainPower: ProgressChange;
      certificateCodes: string[];
      mistakesFixed: number;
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
    taskKind: "learn",
    total: earned.outcome.correctAnswers + earned.outcome.incorrectAnswers,
  });

  const facts: StoryFacts = {
    brainPower: earned.brainPower,
    certificateCodes: earned.certificateCodes,
    energy,
    ...(finish?.finishedBlock && { finishedBlock: finish.finishedBlock }),
    ...(finish?.finishedGoalId && { finishedGoalId: finish.finishedGoalId }),
    opening: {
      ...opening,
      mistakesFixed: earned.mistakesFixed,
      stage: block ? (finish?.stage ?? null) : null,
    },
    ...(finish?.stageWon && { stageWon: finish.stageWon }),
  };

  await mergeLearningEventContentIds(tx, runId, {
    ...toFinishedChapterIds(chapter),
    ...(block
      ? { studySessionBlockId: block.id, studySessionId: block.sessionId }
      : { storyFacts: facts }),
  });

  if (block) {
    await executeSql(
      sql`
      UPDATE study_session_blocks
      SET payload = payload || jsonb_build_object('storyFacts', ${JSON.stringify(facts)}::jsonb)
      WHERE id = ${block.id}::uuid
    `,
      tx,
    );
  }
}
