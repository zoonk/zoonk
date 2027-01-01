import "server-only";
import { createHash } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { formatExamName } from "../../../exams/exam-name";
import { readTestedLanguage } from "../blueprint-language";
import { WITH_EXAM, toExamReading } from "../exam-reading";
import { dateSourceWords } from "./exam-publication";
import { type ExamText } from "./exam-text";
import {
  fillOfficialWords,
  listExamWords,
  missingExamWords,
  needsExamWords,
  toExamWords,
} from "./exam-words";
import { toExamText } from "./learner-exam";

export const FAILURE_WINDOW_MS = 24 * 60 * 60 * 1000;

export type ExamLanguage = { examBlueprintId: string; incoming?: ExamText; language: string };

export async function loadMissing(
  { examBlueprintId, incoming, language }: ExamLanguage,
  db: TransactionClient,
) {
  const notice = await db.query.examBlueprints.findFirst({
    where: { id: examBlueprintId },
    with: WITH_EXAM,
  });

  if (!notice) {
    return null;
  }

  const blueprint = toExamReading(notice);
  const languages = { blueprintLanguage: blueprint.language, language };
  const official = incoming ?? toExamText(blueprint);

  if (
    !needsExamWords(languages) &&
    !listExamWords(official).some(({ kind }) => kind === "writtenPart")
  ) {
    return null;
  }

  const [sources, notices, cutoffs, weights, row] = await Promise.all([
    dateSourceWords(db, official),
    db.query.sourceChangeNotices.findMany({
      columns: { message: true },
      where: { examBlueprintId },
    }),
    db.query.targetCutoffs.findMany({
      columns: { edition: true, quota: true, sourceTitle: true },
      where: { examBlueprintId, status: "found" },
    }),
    db.query.examCourseWeights.findMany({
      columns: { edition: true, sourceTitle: true },
      where: { examBlueprintId, status: "found" },
    }),
    db.query.examBlueprintWords.findFirst({
      columns: {
        registered: true,
        wordedAt: true,
        wordingDue: true,
        wordingFailedAt: true,
        wordingInput: true,
        wordingOwner: true,
        words: true,
      },
      where: { examBlueprintId, language },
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

  const words = fillOfficialWords({ ...languages, list, stored: toExamWords(row?.words) });

  return {
    attemptInput: row?.wordingInput,
    blueprint,
    exam,
    failedAt: row?.wordingFailedAt,
    list,
    missing: missingExamWords({ list, words }),
    owner: row?.wordingOwner,
    registered: row?.registered ?? false,
    wordedBefore: Boolean(row?.wordedAt) || !needsExamWords(languages),
    wordingDue: !row?.wordedAt || row.wordingDue,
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

/** Only a written part's own name is owed: it reads by its paper's, so no learner waits for it. */
export function owesOnlyPartNames({ missing, wordedBefore }: WordingState): boolean {
  return wordedBefore && missing.length > 0 && missing.every(({ kind }) => kind === "writtenPart");
}

export function recentlyFailed(state: WordingState) {
  return Boolean(
    state.failedAt &&
    state.failedAt.getTime() > Date.now() - FAILURE_WINDOW_MS &&
    state.attemptInput === wordingInput(state),
  );
}
