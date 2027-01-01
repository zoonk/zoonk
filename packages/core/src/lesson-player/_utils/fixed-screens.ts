import { db } from "@zoonk/db";
import { type FixedRow, findLastFixes } from "../../content-fixes/fixed-since";
import { type LessonStepCheckOutcome } from "../check-lesson-step";
import "server-only";
import { isAnswerableStep } from "../lesson-run";
import { type PlayableLibraryStep } from "../playable-lesson";
import { NOT_CHECKED, checkSaved, toCheckResult } from "./check-results";
import { type LessonAnswerVerdict } from "./grade-lesson-answer";
import { type findPlayableStepRow } from "./lesson-rows";
import { loadAskedStep } from "./load-asked-step";

type Screen = {
  id: string;
  lessonId: string;
  retiredAt: Date | null;
  sentenceId: string | null;
  wordId: string | null;
};

/**
 * A word screen grades the pick of its own word by id, so another word's fix, which changes only
 * the wrong options shown with it, never makes a right pick wrong.
 */
function rowsOf({ id, lessonId, sentenceId, wordId, retiredAt }: Screen): FixedRow[] {
  return [
    { id, model: "Step" },
    ...(wordId
      ? [
          { id: wordId, model: "Word" },
          { mergeInto: wordId, model: "Word", op: "mergeInto", stepIds: [id] },
          { id: wordId, lessonId, model: "LessonWord" },
          ...(retiredAt
            ? [{ changedWordIds: [wordId], id: lessonId, model: "Lesson", op: "setScreens" }]
            : []),
        ]
      : []),
    ...(sentenceId
      ? [
          { id: sentenceId, model: "Sentence" },
          { mergeInto: sentenceId, model: "Sentence", op: "mergeInto", stepIds: [id] },
          { id: sentenceId, lessonId, model: "LessonSentence" },
          ...(retiredAt
            ? [
                {
                  changedSentenceIds: [sentenceId],
                  id: lessonId,
                  model: "Lesson",
                  op: "setScreens",
                },
              ]
            : []),
        ]
      : []),
  ];
}

async function missingLessonRows(screens: readonly Screen[]): Promise<string[]> {
  const retired = screens.filter(
    (screen) => screen.retiredAt && (screen.wordId || screen.sentenceId),
  );

  const words = retired.flatMap(({ lessonId, wordId }) => (wordId ? [{ lessonId, wordId }] : []));

  const sentences = retired.flatMap(({ lessonId, sentenceId }) =>
    sentenceId ? [{ lessonId, sentenceId }] : [],
  );

  const [linkedWords, linkedSentences] = await Promise.all([
    words.length > 0
      ? db.query.lessonWords.findMany({
          columns: { lessonId: true, wordId: true },
          where: { OR: words },
        })
      : [],
    sentences.length > 0
      ? db.query.lessonSentences.findMany({
          columns: { lessonId: true, sentenceId: true },
          where: { OR: sentences },
        })
      : [],
  ]);

  return retired
    .filter(
      (screen) =>
        (screen.wordId &&
          !linkedWords.some(
            (word) => word.lessonId === screen.lessonId && word.wordId === screen.wordId,
          )) ||
        (screen.sentenceId &&
          !linkedSentences.some(
            (sentence) =>
              sentence.lessonId === screen.lessonId && sentence.sentenceId === screen.sentenceId,
          )),
    )
    .map((screen) => screen.id);
}

/**
 * The screens a content fix changed during a run that started at `startedAt`: their own content,
 * or the word or sentence they show. Answers to them aren't held against
 * the learner, who may still be looking at the old screen.
 */
export async function findFixedScreenIds(input: {
  screens: readonly Screen[];
  startedAt: Date;
}): Promise<Set<string>> {
  const fixed = await findFixedScreens(input);
  return new Set(fixed.keys());
}

/** A screen whose word left the lesson has no day of its own: it counts as changed just now. */
export async function findFixedScreens({
  screens,
  startedAt,
}: {
  screens: readonly Screen[];
  startedAt: Date;
}): Promise<Map<string, Date>> {
  if (screens.length === 0) {
    return new Map();
  }

  const owners = screens.flatMap((screen) =>
    rowsOf(screen).map((row) => ({ row, stepId: screen.id })),
  );

  const [lastFixes, missing] = await Promise.all([
    findLastFixes({ rows: owners.map((owner) => owner.row), startedAt }),
    missingLessonRows(screens),
  ]);

  const now = new Date();

  const fixed = owners.flatMap(({ row, stepId }) => {
    const fixedAt = lastFixes.get(row);
    return fixedAt ? [{ fixedAt, stepId }] : [];
  });

  return new Map([
    ...fixed
      .toSorted((a, b) => a.fixedAt.getTime() - b.fixedAt.getTime())
      .map(({ fixedAt, stepId }) => [stepId, fixedAt] as const),
    ...missing.map((stepId) => [stepId, now] as const),
  ]);
}

/**
 * The learner may still be looking at the screen as it was before a fix, so an answer that isn't
 * right now is neither counted nor shown as wrong, and nothing is saved. Null when it stands.
 */
export async function excuseFixedAnswer({
  run,
  screen,
  verdict,
}: {
  run: { startedAt: Date };
  screen: Screen;
  verdict: LessonAnswerVerdict | null;
}): Promise<LessonAnswerVerdict | null> {
  if (verdict?.isCorrect) {
    return null;
  }

  const fixed = await findFixedScreenIds({ screens: [screen], startedAt: run.startedAt });
  return fixed.has(screen.id) ? toExcused(verdict) : null;
}

export function toExcused(verdict: LessonAnswerVerdict | null): LessonAnswerVerdict {
  return { ...NOT_CHECKED, answerText: verdict?.answerText ?? null };
}

async function checkUnavailableVocabulary({
  row,
  playable,
  saved,
}: {
  row: Screen & { kind: string };
  playable: boolean;
  saved: Parameters<typeof checkSaved>[0]["saved"] | null;
}): Promise<LessonStepCheckOutcome | null> {
  if (!row.retiredAt || !(row.wordId || row.sentenceId)) {
    return null;
  }

  if (playable && row.kind !== "spokenAnswer") {
    return null;
  }

  const missing = await missingLessonRows([row]);

  if (!missing.includes(row.id)) {
    return null;
  }

  if (saved) {
    return {
      result: checkSaved({ fromCode: false, hasQuestion: true, saved, verdict: NOT_CHECKED }),
      status: "checked",
    };
  }

  return {
    result: toCheckResult({ savedMistake: false, verdict: NOT_CHECKED }),
    status: "checked",
  };
}

export async function loadStepToCheck({
  covered,
  row,
  saved,
  userId,
}: {
  /** The line was asked from memory, so its screen has the tiles it's built from. */
  covered: boolean;
  row: NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;
  saved: Parameters<typeof checkSaved>[0]["saved"] | null;
  /** Null for a lesson an organization gave. */
  userId: string | null;
}): Promise<{ outcome: LessonStepCheckOutcome } | { step: PlayableLibraryStep }> {
  const step = await loadAskedStep({ covered, row, userId });

  const unavailable = await checkUnavailableVocabulary({ playable: Boolean(step), row, saved });

  if (unavailable) {
    return { outcome: unavailable };
  }

  if (!step || !isAnswerableStep(step)) {
    return { outcome: { status: "invalid" } };
  }

  return { step };
}
