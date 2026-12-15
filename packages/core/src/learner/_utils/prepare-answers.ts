import "server-only";
import { type Attempt, type TransactionClient } from "@zoonk/db";
import { type NotebookTargets } from "../../mistakes/_utils/answer-notebook";
import { hasPracticeCredit } from "../../mistakes/_utils/practice-claim";
import { type MistakeReplay, loadMistakeReplays } from "../../mistakes/mistake-replay";
import { type LearnerAnswer } from "../record-learner-answer";
import { type PreparedAnswer, fixesMistakes, savesNotebookMiss } from "./answer-decisions";
import { loadAnswerLookups } from "./answer-lookups";
import { adoptStudyZone } from "./goal-time-zone";

async function prepareAnswer(answer: LearnerAnswer, transaction: TransactionClient) {
  const answeredAt = answer.answeredAt ?? new Date();

  const input = answer.startsPractice
    ? {
        ...answer,
        timeZone: await adoptStudyZone(transaction, {
          goalId: answer.startsPractice.goalId,
          now: answeredAt,
          timeZone: answer.timeZone,
          userId: answer.userId,
        }),
      }
    : answer;

  const practiceCredit = input.practicedMistakeId
    ? await hasPracticeCredit({
        answeredAt,
        mistakeId: input.practicedMistakeId,
        timeZone: input.timeZone,
        transaction,
        userId: input.userId,
      })
    : true;

  return { answeredAt, input, practiceCredit };
}

/** Steps that read per answer run in answer order on the transaction's one connection. */
export async function inOrder<TValue, TResult>(
  values: readonly TValue[],
  run: (value: TValue) => Promise<TResult> | TResult,
) {
  return values.reduce<Promise<TResult[]>>(
    async (done, value) => [...(await done), await run(value)],
    Promise.resolve([]),
  );
}

export async function prepareBatch(
  inputs: readonly LearnerAnswer[],
  transaction: TransactionClient,
) {
  const settled = await inOrder(inputs, (input) => prepareAnswer(input, transaction));
  const userId = inputs[0]?.userId ?? "";

  const { survivorOf, written } = await loadAnswerLookups({
    skillIds: inputs.flatMap((input) => input.skillId ?? []),
    transaction,
    userId,
  });

  return settled.map(({ input, ...answer }): PreparedAnswer => {
    const skillId = input.skillId ? survivorOf(input.skillId) : null;

    return {
      ...answer,
      input,
      itemId: input.itemId ?? null,
      skillId,
      stepId: input.stepId ?? null,
      written: skillId ? written.has(skillId) : false,
    };
  });
}

export async function loadMissReplays({
  answers,
  transaction,
  userId,
}: {
  answers: readonly (PreparedAnswer & { attempt: Attempt })[];
  transaction: TransactionClient;
  userId: string;
}) {
  const missing = answers.flatMap((answer) => {
    const snapshot = answer.input.mistake?.snapshot;

    return savesNotebookMiss(answer) && snapshot && !snapshot.replay
      ? [{ ...answer, attemptId: answer.attempt.id, id: answer.attempt.id, snapshot }]
      : [];
  });

  return missing.length > 0
    ? loadMistakeReplays({ mistakes: missing, tx: transaction, userId })
    : new Map<string, MistakeReplay | null>();
}

export function getNotebookTargets(
  answers: readonly PreparedAnswer[],
  replays: ReadonlyMap<string, MistakeReplay | null>,
  attempts: readonly Attempt[],
): NotebookTargets {
  const reading = answers.flatMap((answer, index) => {
    const misses = savesNotebookMiss(answer);

    if (!misses && !fixesMistakes(answer)) {
      return [];
    }

    const attemptId = attempts[index]?.id ?? "";

    const replay = misses
      ? (answer.input.mistake?.snapshot.replay ?? replays.get(attemptId))
      : null;

    return [{ answer, replay }];
  });

  return {
    itemIds: reading.flatMap(({ answer }) => answer.itemId ?? []),
    mistakeIds: reading.flatMap(({ answer }) => answer.input.practicedMistakeId ?? []),
    replayItemIds: reading.flatMap(({ replay }) =>
      replay?.kind === "item" ? [replay.item.id] : [],
    ),
    replayStepIds: reading.flatMap(({ replay }) =>
      replay?.kind === "lesson" ? [replay.lesson.step.id] : [],
    ),
    stepIds: reading.flatMap(({ answer }) => answer.stepId ?? []),
  };
}
