import { type WorkAnswer } from "@zoonk/db";
import { toStableId } from "../../_utils/stable-id";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { type AnswerToKeep, type LessonTry } from "./answer-lesson";
import { type AskedQuestion } from "./asked-question";
import { readSavedAnswer } from "./saved-answer";
import { listSituationQuestions } from "./situation-questions";
import { toJson } from "./to-json";

export type SituationAnswer = {
  picked: string | null;
  question: AskedQuestion;
  submissionId: string;
  verdict: "right" | "wrong";
};

/** Each thing's first place, or null for an answer to any other screen. The first keeps the submission's own id. */
export function splitSituations({
  answer,
  step,
  submissionId,
}: {
  answer: LessonStepAnswer;
  step: PlayableLibraryStep;
  submissionId: string;
}): SituationAnswer[] | null {
  const questions = listSituationQuestions(step);

  if (!questions || answer.kind !== "activity" || answer.answer.kind !== "assignment") {
    return null;
  }

  const { pairs } = answer.answer;

  const labels = new Map(
    step.kind === "activity" && step.content.template === "categorize"
      ? step.content.fields.groups.map(({ id, label }) => [id, label])
      : [],
  );

  return questions.map(({ groupId, situationId, ...question }, index) => ({
    picked: labels.get(pairs[situationId] ?? "") ?? null,
    question,
    submissionId: index === 0 ? submissionId : toStableId(submissionId, situationId),
    verdict: pairs[situationId] === groupId ? "right" : "wrong",
  }));
}

/** False when somebody's other answer to the screen got there first. */
export async function keepSituations({
  answers,
  held,
  kept,
  step,
}: {
  answers: readonly SituationAnswer[];
  held: Pick<LessonTry, "keepAnswer">;
  /** The whole answer, which each thing's own goes with. */
  kept: AnswerToKeep;
  step: PlayableLibraryStep;
}): Promise<boolean> {
  const { durationMs } = kept.answer;
  const each = durationMs === null ? null : Math.round(durationMs / answers.length);
  let isKept = true;

  for (const { picked, ...situation } of answers) {
    const answer = { ...kept.answer, durationMs: each, picked, score: null, screen: step.id };
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    isKept = (await held.keepAnswer({ ...kept, ...situation, answer, itemId: null })) && isKept;
  }

  return isKept;
}

/**
 * The rows as the player gave them: the things of one screen sent together are one answer, right when all of
 * them are. Sent again, as another tab does, they're another answer to it.
 */
export function joinSituations<
  Row extends Pick<WorkAnswer, "answer" | "questionKey" | "round" | "verdict">,
>(rows: readonly Row[]): Row[] {
  const bySending = Map.groupBy(
    rows,
    (row) => `${readSavedAnswer(row.answer).screen ?? row.questionKey}:${String(row.round)}`,
  );

  return rows.flatMap((row): Row[] => {
    const { screen, ...saved } = readSavedAnswer(row.answer);

    if (!screen) {
      return [row];
    }

    const all = bySending.get(`${screen}:${String(row.round)}`) ?? [];

    const right = all.filter(({ verdict }) => verdict === "right").length;

    return all[0] === row
      ? [
          {
            ...row,
            answer: toJson({ ...saved, score: right / all.length }),
            questionKey: screen,
            verdict: right === all.length ? "right" : "wrong",
          },
        ]
      : [];
  });
}
