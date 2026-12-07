import "server-only";
import { createHash } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { formatExamName } from "../../../exams/exam-name";
import { readTestedLanguage } from "../blueprint-language";
import { dateSourceWords } from "./exam-publication";
import { type ExamText } from "./exam-text";
import { listExamWords, missingExamWords, needsExamWords, toExamWords } from "./exam-words";
import { toExamText } from "./learner-exam";

export const FAILURE_WINDOW_MS = 24 * 60 * 60 * 1000;

export type ExamLanguage = { examBlueprintId: string; incoming?: ExamText; language: string };

export async function loadMissing(
  { examBlueprintId, incoming, language }: ExamLanguage,
  db: TransactionClient,
) {
  const blueprint = await db.examBlueprint.findUnique({ where: { id: examBlueprintId } });

  if (!blueprint || !needsExamWords({ blueprintLanguage: blueprint.language, language })) {
    return null;
  }

  const official = incoming ?? toExamText(blueprint);

  const [sources, notices, cutoffs, weights, row] = await Promise.all([
    dateSourceWords(db, official),
    db.sourceChangeNotice.findMany({ select: { message: true }, where: { examBlueprintId } }),
    db.targetCutoff.findMany({
      select: { edition: true, quota: true, sourceTitle: true },
      where: { examBlueprintId, status: "found" },
    }),
    db.examCourseWeights.findMany({
      select: { edition: true, sourceTitle: true },
      where: { examBlueprintId, status: "found" },
    }),
    db.examBlueprintWords.findUnique({
      select: {
        registered: true,
        wordedAt: true,
        wordingDue: true,
        wordingFailedAt: true,
        wordingInput: true,
        wordingOwner: true,
        words: true,
      },
      where: { blueprintLanguage: { examBlueprintId, language } },
    }),
  ]);

  const exam: ExamText = {
    ...official,
    captions: [
      ...(official.captions ?? []),
      ...(incoming ? listExamWords(toExamText(blueprint)) : []),
      ...sources,
      ...notices.map(({ message }) => ({ kind: "changeNotice" as const, text: message })),
      ...weights.flatMap(({ edition, sourceTitle }) =>
        [edition, sourceTitle].flatMap((text) =>
          text ? [{ kind: "cutoffCaption" as const, text }] : [],
        ),
      ),
      ...cutoffs.flatMap(({ edition, quota, sourceTitle }) =>
        [edition, quota, sourceTitle].flatMap((caption) =>
          caption ? [{ kind: "cutoffCaption" as const, text: caption }] : [],
        ),
      ),
    ],
  };

  const list = listExamWords(exam);

  const words = toExamWords(row?.words);

  return {
    attemptInput: row?.wordingInput,
    blueprint,
    exam,
    failedAt: row?.wordingFailedAt,
    list,
    missing: missingExamWords({ list, words }),
    owner: row?.wordingOwner,
    registered: row?.registered ?? false,
    wordingDue: !row?.wordedAt || row.wordingDue || row.wordedAt < blueprint.updatedAt,
    words,
  };
}

export type WordingState = NonNullable<Awaited<ReturnType<typeof loadMissing>>>;

export function wordingInput({ blueprint, exam, list, words }: WordingState) {
  const lines = list
    .map(({ kind, text, asks }) => JSON.stringify([text, kind, asks, words[text]]))
    .toSorted();

  return createHash("sha256")
    .update(JSON.stringify([formatExamName(blueprint), readTestedLanguage(exam.structure), lines]))
    .digest("hex");
}

export function recentlyFailed(state: WordingState) {
  return Boolean(
    state.failedAt &&
    state.failedAt.getTime() > Date.now() - FAILURE_WINDOW_MS &&
    state.attemptInput === wordingInput(state),
  );
}
