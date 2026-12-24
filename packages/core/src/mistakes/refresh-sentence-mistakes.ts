import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type Attempt, type Mistake, type TransactionClient, and, jsonAt } from "@zoonk/db";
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

/** The saved screen with the sentence's new answers, or null when it shows another sentence or bank. */
function withAnswers(
  step: PlayableLibraryStep,
  written: ReadonlyMap<string, WrittenSentenceAnswers>,
): PlayableLibraryStep | null {
  const refresh = (exercise: SerializedStep | null): SerializedStep | null => {
    const sentence = exercise?.sentence;
    const current = sentence ? written.get(sentence.id) : undefined;

    if (
      !exercise ||
      !sentence ||
      !current ||
      BANK_FIELDS.some((field) => !isDeepStrictEqual(sentence[field], current[field]))
    ) {
      return null;
    }

    return {
      ...exercise,
      sentence: { ...sentence, ...serializeSentenceOrders(current), ordersPending: false },
    };
  };

  if ("exercise" in step) {
    const exercise = refresh(step.exercise);
    return exercise ? { ...step, exercise } : null;
  }

  if (step.kind === "spokenAnswer") {
    const listening = refresh(step.listening);
    return listening ? { ...step, listening } : null;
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
  const step = saved?.kind === "lesson" ? withAnswers(saved.lesson.step, written) : null;

  if (saved?.kind !== "lesson" || !step) {
    return null;
  }

  const replay = toReplay(saved, step);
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

  return {
    fixed: verdict?.isCorrect ?? false,
    id: mistake.id,
    movedToStepId: null,
    snapshot: { ...readMistakeSnapshot(mistake.snapshot), replay },
  };
}

/**
 * Open mistakes keep a copy of the word bank the learner missed, with the answers it accepted then.
 * In the transaction that writes a lesson's accepted answers again, each copy of an unchanged bank
 * takes the new answers, and a recorded answer they now accept, such as one that left out a subject
 * pronoun, leaves the notebook: it was never a mistake.
 */
export async function refreshSentenceMistakes(
  tx: TransactionClient,
  { lessonId, sentences }: { lessonId: string; sentences: readonly WrittenSentenceAnswers[] },
): Promise<void> {
  const written = new Map(sentences.map((sentence) => [sentence.sentenceId, sentence]));

  // oxlint-disable-next-line zoonk/visible-mistakes -- A content repair updates every saved copy, including one a mock still hides.
  const mistakes = await tx.orm.public.Mistake.where((row, tools) =>
    and(
      jsonAt(tools, row.snapshot, ["replay", "lesson", "lessonId"]).eq(lessonId),
      row.status.eq("open"),
    ),
  )
    .select("id", "snapshot", "userId")
    .include("attempt", (attempt) => attempt.select("answer"))
    .all();

  const refreshed = await Promise.all(mistakes.map((mistake) => refreshMistake(mistake, written)));

  await saveRefreshedMistakes(
    tx,
    refreshed.filter((mistake) => mistake !== null),
  );
}
