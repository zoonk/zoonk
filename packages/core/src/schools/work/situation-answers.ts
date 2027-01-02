import { type WorkAnswer } from "@zoonk/db";
import { toStableId } from "../../_utils/stable-id";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { type AnswerToKeep } from "./answer-lesson";
import { type AskedQuestion } from "./asked-question";
import { readSavedAnswer } from "./saved-answer";
import { listSituationQuestions } from "./situation-questions";
import { toJson } from "./to-json";

type SituationAnswer = {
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

/** Each thing's answer as it's kept, with the whole one beside it. */
export function toSituationAnswers({
  answers,
  kept,
  step,
}: {
  answers: readonly SituationAnswer[];
  kept: AnswerToKeep;
  step: PlayableLibraryStep;
}): AnswerToKeep[] {
  const { durationMs } = kept.answer;
  const each = durationMs === null ? null : Math.round(durationMs / answers.length);

  return answers.map(({ picked, ...situation }) => ({
    ...kept,
    ...situation,
    answer: { ...kept.answer, durationMs: each, picked, score: null, screen: step.id },
    itemId: null,
  }));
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
