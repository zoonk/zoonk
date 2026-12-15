import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type Mistake, type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { gradeLessonAnswer } from "../lesson-player/_utils/grade-lesson-answer";
import { type PlayableLibraryStep } from "../lesson-player/playable-lesson";
import { type ArrangeBankSentence } from "../player/contracts/arrange-bank-words";
import {
  type SerializedStep,
  serializeSentenceOrders,
} from "../player/contracts/prepare-lesson-data";
import { readRecordedAnswer, toReplay } from "./_utils/replay-refresh";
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

type SavedMistake = Pick<Mistake, "attemptId" | "id" | "snapshot" | "userId">;

async function refreshMistake(
  tx: TransactionClient,
  {
    mistake,
    written,
  }: { mistake: SavedMistake; written: ReadonlyMap<string, WrittenSentenceAnswers> },
): Promise<void> {
  const saved = readMistakeReplay(mistake.snapshot);
  const step = saved?.kind === "lesson" ? withAnswers(saved.lesson.step, written) : null;

  if (saved?.kind !== "lesson" || !step) {
    return;
  }

  const replay = toReplay(saved, step);
  const answer = await readRecordedAnswer(tx, mistake);

  const verdict = answer
    ? await gradeLessonAnswer({
        answer,
        lesson: replay.lesson,
        step: replay.lesson.step,
        useModel: false,
        userId: mistake.userId,
      })
    : null;

  const serialized = JSON.stringify({ ...readMistakeSnapshot(mistake.snapshot), replay });
  const snapshot: unknown = JSON.parse(serialized);

  await tx.mistake.update({
    data: {
      snapshot: z.record(z.string(), z.json()).parse(snapshot),
      ...(verdict?.isCorrect ? { fixedAt: new Date(), status: "fixed" } : {}),
    },
    where: { id: mistake.id },
  });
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
  const mistakes = await tx.mistake.findMany({
    select: { attemptId: true, id: true, snapshot: true, userId: true },
    where: {
      snapshot: { equals: lessonId, path: ["replay", "lesson", "lessonId"] },
      status: "open",
    },
  });

  for (const mistake of mistakes) {
    // oxlint-disable-next-line no-await-in-loop -- writes share one transaction's connection
    await refreshMistake(tx, { mistake, written });
  }
}
