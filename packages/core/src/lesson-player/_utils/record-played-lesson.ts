import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { getLearnerTimeZone } from "../../learner/_utils/goal-time-zone";
import { recordPlayedParts } from "../../playing/record-played-parts";
import { type LessonStepAnswer, type LessonStepCheckInput } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";

/**
 * What a played set writes with its answer: its parts bring their skills back, which no score of
 * the lesson does. Undefined for every other screen.
 */
export async function recordsPlayedLesson({
  answer,
  input,
  receivedAt,
  row,
  step,
  userId,
}: {
  answer: LessonStepAnswer;
  input: Pick<LessonStepCheckInput, "timeZone">;
  receivedAt: Date;
  row: { lesson: { language: string } };
  step: PlayableLibraryStep;
  userId: string;
}): Promise<((tx: TransactionClient) => Promise<void>) | undefined> {
  if (
    step.kind !== "activity" ||
    step.content.template !== "play" ||
    answer.kind !== "activity" ||
    answer.answer.kind !== "played"
  ) {
    return undefined;
  }

  const { listened, parts } = answer.answer;
  const { instrument } = step.content.fields;
  const timeZone = await getLearnerTimeZone({ timeZone: input.timeZone, userId });

  return (tx) =>
    recordPlayedParts(tx, {
      answeredAt: receivedAt,
      instrument,
      language: row.lesson.language,
      played: { listened, parts },
      timeZone,
      userId,
    });
}
