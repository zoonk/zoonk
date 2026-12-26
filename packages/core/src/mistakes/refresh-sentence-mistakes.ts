import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type Attempt, type Mistake, type TransactionClient, jsonAt } from "@zoonk/db";
import { gradeLessonAnswer } from "../lesson-player/_utils/grade-lesson-answer";
import { type PlayableLibraryStep } from "../lesson-player/playable-lesson";
import { type ArrangeBankSentence } from "../player/contracts/arrange-bank-words";
import {
  type SerializedStep,
  serializeSentenceOrders,
} from "../player/contracts/prepare-lesson-data";
import {
  type RefreshedMistake,
  readRecordedAnswer,
  saveRefreshedMistakes,
  toReplay,
} from "./_utils/replay-refresh";
import { readMistakeReplay } from "./mistake-replay";
import { readMistakeSnapshot } from "./mistake-snapshot";

export type WrittenSentenceAnswers = ArrangeBankSentence & {
  otherSentenceOrders: string[];
  otherTranslationOrders: string[];
  sentenceId: string;
};

const BANK_FIELDS = ["distractors", "sentence", "translation", "translationDistractors"] as const;

type RefreshedStep = { sameBank: boolean; step: PlayableLibraryStep };

/** The saved screen with the sentence as the lesson writes it now, or null when it shows another sentence. */
function withAnswers(
  step: PlayableLibraryStep,
  written: ReadonlyMap<string, WrittenSentenceAnswers>,
): RefreshedStep | null {
  const refresh = (exercise: SerializedStep | null) => {
    const sentence = exercise?.sentence;
    const current = sentence ? written.get(sentence.id) : undefined;

    if (!exercise || !sentence || !current) {
      return null;
    }

    const { distractors, translation, translationDistractors } = current;

    return {
      exercise: {
        ...exercise,
        sentence: {
          ...sentence,
          ...serializeSentenceOrders({ kind: exercise.kind, orders: current }),
          distractors,
          ordersPending: false,
          sentence: current.sentence,
          translation,
          translationDistractors,
        },
      },
      sameBank: BANK_FIELDS.every((field) => isDeepStrictEqual(sentence[field], current[field])),
    };
  };

  if ("exercise" in step) {
    const refreshed = refresh(step.exercise);

    return refreshed
      ? { sameBank: refreshed.sameBank, step: { ...step, exercise: refreshed.exercise } }
      : null;
  }

  if (step.kind === "spokenAnswer") {
    const refreshed = refresh(step.listening);

    return refreshed
      ? { sameBank: refreshed.sameBank, step: { ...step, listening: refreshed.exercise } }
      : null;
  }

  return null;
}

type SavedMistake = Pick<Mistake, "id" | "snapshot" | "userId"> & {
  attempt: Pick<Attempt, "answer"> | null;
};

async function refreshMistake(
  mistake: SavedMistake,
  written: ReadonlyMap<string, WrittenSentenceAnswers>,
): Promise<RefreshedMistake | null> {
  const saved = readMistakeReplay(mistake.snapshot);
  const refreshed = saved?.kind === "lesson" ? withAnswers(saved.lesson.step, written) : null;

  if (saved?.kind !== "lesson" || !refreshed) {
    return null;
  }

  const { sameBank } = refreshed;
  const replay = toReplay(saved, refreshed.step);
  const answer = readRecordedAnswer(mistake.attempt);

  const verdict = answer
    ? await gradeLessonAnswer({
        answer,
        lesson: replay.lesson,
        step: replay.lesson.step,
        useModel: false,
        userId: mistake.userId,
      })
    : null;

  const fixed = verdict?.isCorrect ?? false;

  if (!sameBank && !fixed) {
    return null;
  }

  return {
    fixed,
    id: mistake.id,
    movedToStepId: null,
    snapshot: { ...readMistakeSnapshot(mistake.snapshot), replay: sameBank ? replay : saved },
  };
}

/**
 * Open mistakes keep a copy of the word bank the learner missed, with the answers it accepted then.
 * In the transaction that writes a lesson's accepted answers again, each copy of an unchanged bank
 * takes the new answers, and a recorded answer they now accept, such as one that left out a subject
 * pronoun, leaves the notebook: it was never a mistake. A copy whose translation or tiles changed
 * since keeps the bank its learner saw, unless the corrected sentence accepts their answer.
 */
export async function refreshSentenceMistakes(
  tx: TransactionClient,
  { lessonId, sentences }: { lessonId: string; sentences: readonly WrittenSentenceAnswers[] },
): Promise<void> {
  const written = new Map(sentences.map((sentence) => [sentence.sentenceId, sentence]));

  // oxlint-disable-next-line zoonk/visible-mistakes -- A content repair updates every saved copy, including one a mock still hides.
  const mistakes = await tx.query.mistakes.findMany({
    columns: { id: true, snapshot: true, userId: true },
    where: {
      RAW: (row) => jsonAt(row.snapshot, ["replay", "lesson", "lessonId"]).eq(lessonId),
      status: "open",
    },
    with: { attempt: { columns: { answer: true } } },
  });

  const refreshed = await Promise.all(mistakes.map((mistake) => refreshMistake(mistake, written)));

  await saveRefreshedMistakes(
    tx,
    refreshed.filter((mistake) => mistake !== null),
  );
}
