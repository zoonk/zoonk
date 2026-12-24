import { type Filter, type TransactionClient, and, countRows } from "@zoonk/db";
import { type FollowUp } from "../../follow-ups/follow-up-contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type ContentFixEffect, type StoredChange } from "../contract";
import { type FixContext } from "../handlers/fix-handler";
import { deleteWrittenFromScreens, writtenFromScreen } from "../handlers/screens";
import { anyOf } from "./any-of";
import { findFixApprover } from "./fix-approver";
import { type FixUnit } from "./resolved-change";
import { copySentences, findSentenceCopies } from "./sentence-copies";
import { findLessonsWithWordTiles } from "./word-tile-lessons";

export type VocabularyUnit = { id: string; kind: "sentence" | "word" };

export function isVocabularyUnit(unit: FixUnit): unit is VocabularyUnit {
  return unit.kind === "word" || unit.kind === "sentence";
}

function uniqueIds(rows: readonly { lessonId: string }[]): string[] {
  return [...new Set(rows.map((row) => row.lessonId))].toSorted();
}

/**
 * Every lesson that shows the word or sentence: those that teach it and, for a word, those whose
 * tiles find it by its text. Each one's version moves when the row changes.
 */
export async function findLessonsShowing(
  db: TransactionClient,
  unit: VocabularyUnit,
): Promise<string[]> {
  if (unit.kind === "sentence") {
    const [links, steps] = await Promise.all([
      db.orm.public.LessonSentence.where({ sentenceId: unit.id }).select("lessonId").all(),
      db.orm.public.Step.where({ sentenceId: unit.id, ...CURRENT_STEPS })
        .select("lessonId")
        .all(),
    ]);

    return uniqueIds([...links, ...steps]);
  }

  const word = await db.orm.public.Word.where({ id: unit.id })
    .select("targetLanguage", "word")
    .first();

  const rows = await Promise.all([
    db.orm.public.LessonWord.where({ wordId: unit.id }).select("lessonId").all(),
    db.orm.public.Step.where({ wordId: unit.id, ...CURRENT_STEPS })
      .select("lessonId")
      .all(),
    word ? findLessonsWithWordTiles(db, word) : [],
  ]);

  return uniqueIds(rows.flat());
}

function changedFieldsOf(change: StoredChange): string[] {
  return change.op === "set" && "fields" in change ? change.fields.map((field) => field.field) : [];
}

function lessonOf(change: StoredChange): string | null {
  return "lessonId" in change && typeof change.lessonId === "string" ? change.lessonId : null;
}

/** The screens that show what the changes write: a shared row's in every lesson, a lesson row's in its own. */
function screensWhere(change: StoredChange): Filter<"Step"> | null {
  if (change.op !== "set") {
    return null;
  }

  const lessonId = lessonOf(change);
  const { id } = change;
  const inScope: Filter<"Step"> = (row) => (lessonId ? row.lessonId.eq(lessonId) : and());

  if (change.model === "Word" || change.model === "LessonWord") {
    return (row, tools) => and(inScope(row, tools), row.wordId.eq(id));
  }

  return change.model === "Sentence" || change.model === "LessonSentence"
    ? (row, tools) => and(inScope(row, tools), row.sentenceId.eq(id))
    : null;
}

async function findShowingScreens(
  db: TransactionClient,
  changes: readonly StoredChange[],
): Promise<string[]> {
  const where = changes.flatMap((change) => screensWhere(change) ?? []);

  if (where.length === 0) {
    return [];
  }

  const steps = await db.orm.public.Step.where(CURRENT_STEPS)
    .where(anyOf(where))
    .select("id")
    .all();

  return [...new Set(steps.map((step) => step.id))].toSorted();
}

function copiedWhere(change: StoredChange): Filter<"Step"> | null {
  if (change.op === "mergeInto" && change.model === "Sentence") {
    return (row) => row.id.in(change.stepIds);
  }

  if (change.model === "Sentence" && changedFieldsOf(change).length > 0) {
    return (row) => row.sentenceId.eq(change.id);
  }

  const lessonId = lessonOf(change);

  return change.model === "LessonSentence" &&
    lessonId &&
    changedFieldsOf(change).includes("translation")
    ? (row) => and(row.lessonId.eq(lessonId), row.sentenceId.eq(change.id))
    : null;
}

async function findCopyingScreens(db: TransactionClient, changes: readonly StoredChange[]) {
  const where = changes.flatMap((change) => copiedWhere(change) ?? []);
  return findSentenceCopies(db, where);
}

/** Word orders are built from a sentence's text and its lesson's translation. */
function ordersWhere(change: StoredChange): Filter<"LessonSentence"> | null {
  if (change.op === "mergeInto" && change.model === "Sentence") {
    return (row) =>
      and(row.lessonId.in(change.lessonIds), row.sentenceId.in([change.id, change.mergeInto]));
  }

  const fields = changedFieldsOf(change);
  const lessonId = lessonOf(change);

  if (change.model === "Sentence" && fields.includes("sentence")) {
    return (row) => row.sentenceId.eq(change.id);
  }

  const bankChanged = ["translation", "distractors", "translationDistractors"].some((field) =>
    fields.includes(field),
  );

  return change.model === "LessonSentence" && lessonId && bankChanged
    ? (row) => and(row.lessonId.eq(lessonId), row.sentenceId.eq(change.id))
    : null;
}

async function findOwedOrders(db: TransactionClient, changes: readonly StoredChange[]) {
  const where = changes.flatMap((change) => ordersWhere(change) ?? []);

  if (where.length === 0) {
    return { lessonIds: [], where };
  }

  const rows = await db.orm.public.LessonSentence.where(anyOf(where)).select("lessonId").all();

  return { lessonIds: uniqueIds(rows), where };
}

/**
 * The lessons whose screens or rows applying the changes writes, which approving locks first. A
 * clip writes none, and one lesson's row writes only that lesson's.
 */
export async function findLessonsWritten(
  db: TransactionClient,
  changes: readonly StoredChange[],
): Promise<string[]> {
  const where = changes.flatMap((change) => screensWhere(change) ?? []);

  const mergedLessons = changes.flatMap((change) =>
    change.op === "mergeInto" ? change.lessonIds : [],
  );

  const [screens, orders] = await Promise.all([
    where.length === 0
      ? []
      : db.orm.public.Step.where(CURRENT_STEPS).where(anyOf(where)).select("lessonId").all(),
    findOwedOrders(db, changes),
  ]);

  return [
    ...new Set([...screens.map((step) => step.lessonId), ...orders.lessonIds, ...mergedLessons]),
  ];
}

async function keptPronunciations(
  db: TransactionClient,
  changes: readonly StoredChange[],
): Promise<ContentFixEffect[]> {
  const word = changes.find(
    (change) => change.model === "Word" && changedFieldsOf(change).includes("word"),
  );

  if (!word) {
    return [];
  }

  const count = await countRows(
    db.orm.public.WordPronunciation.where((row) =>
      and(
        row.id.notIn(
          changes
            .filter((change) => change.model === "WordPronunciation")
            .map((change) => change.id),
        ),
        row.wordId.eq(word.id),
      ),
    ),
  );

  return count > 0 ? [{ count, kind: "pronunciationsKept", wordId: word.id }] : [];
}

/** What a word or sentence fix does besides its own rows, shown before it's approved. */
export async function vocabularyEffects(
  db: TransactionClient,
  { changes, unit }: { changes: readonly StoredChange[]; unit: VocabularyUnit },
): Promise<ContentFixEffect[]> {
  const [shown, screens, copying, orders, pronunciations] = await Promise.all([
    findLessonsShowing(db, unit),
    findShowingScreens(db, changes),
    findCopyingScreens(db, changes),
    findOwedOrders(db, changes),
    keptPronunciations(db, changes),
  ]);

  const mergedLessonIds = changes.flatMap((change) =>
    change.op === "mergeInto" ? change.lessonIds : [],
  );

  const lessonIds = [...new Set([...shown, ...mergedLessonIds])].toSorted();
  const affected = new Set([...screens, ...copying.threads.map((step) => step.id)]);
  const written = await Promise.all([...affected].map((stepId) => writtenFromScreen(db, stepId)));

  return [
    ...(lessonIds.length > 0 ? [{ kind: "lessonsUpdated" as const, lessonIds }] : []),
    ...(copying.spoken.length > 0
      ? [{ kind: "spokenScreensCopied" as const, stepIds: copying.spoken.map((step) => step.id) }]
      : []),
    ...(orders.lessonIds.length > 0
      ? [{ kind: "sentenceOrdersOwed" as const, lessonIds: orders.lessonIds }]
      : []),
    ...pronunciations,
    ...written.flat(),
  ];
}

async function oweSentenceOrders(
  tx: TransactionClient,
  { changes, context }: { changes: readonly StoredChange[]; context: FixContext },
): Promise<FollowUp[]> {
  const orders = await findOwedOrders(tx, changes);

  if (orders.lessonIds.length === 0) {
    return [];
  }

  await tx.orm.public.LessonSentence.where(anyOf(orders.where)).updateAndCount({
    ordersOwedAt: context.now,
    otherSentenceOrders: [],
    otherTranslationOrders: [],
  });

  await tx.orm.public.Lesson.where((row) => row.id.in(orders.lessonIds)).updateAndCount({
    sentenceOrdersAttempts: 0,
  });

  return orders.lessonIds.map((lessonId) => ({
    input: { lessonId },
    kind: "writeSentenceOrders" as const,
  }));
}

/**
 * What a word or sentence fix writes besides its own rows, recomputed from the rows as fixed, so
 * applying a revert puts them back the same way: screens copy the sentence again, word
 * orders are owed again, and answers written from the old screens go. It writes only the lessons
 * `findLessonsWritten` finds, which approving locks first. Every lesson showing it, which for a
 * common word is a large share of its language, moves its version after this commits, as owed work.
 */
export async function applyVocabularyUnit(
  tx: TransactionClient,
  {
    changes,
    context,
    unit,
  }: { changes: readonly StoredChange[]; context: FixContext; unit: VocabularyUnit },
): Promise<void> {
  const [shown, copying] = await Promise.all([
    findShowingScreens(tx, changes),
    findCopyingScreens(tx, changes),
  ]);

  const screens = [
    ...shown,
    ...copying.threads.map((step) => step.id),
    ...changes.flatMap((change) => (change.op === "mergeInto" ? change.stepIds : [])),
  ];

  if (screens.length > 0) {
    await deleteWrittenFromScreens(tx, screens);
  }

  await copySentences(tx, copying);
  const orders = await oweSentenceOrders(tx, { changes, context });

  await oweFollowUps({
    db: tx,
    followUps: [
      ...orders,
      { input: { id: unit.id, kind: unit.kind }, kind: "updateLessonsShowing" },
    ],
    userId: await findFixApprover(tx, context.fixId),
  });
}
