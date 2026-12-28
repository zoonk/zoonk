import { type TransactionClient, foundRow, jsonAt } from "@zoonk/db";
import { type FollowUp } from "../../follow-ups/follow-up-contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type ContentFixEffect } from "../contract";
import { type FixContext } from "../handlers/fix-handler";
import { findFixApprover } from "./fix-approver";
import { type FixUnit } from "./resolved-change";
import { findLessonsWithWordTiles } from "./word-tile-lessons";

/** Content many lessons show, so fixing it reaches every one of them. */
export type SharedUnit = { id: string; kind: "lessonIcon" | "sentence" | "word" };

export function isSharedUnit(unit: FixUnit): unit is SharedUnit {
  return unit.kind === "word" || unit.kind === "sentence" || unit.kind === "lessonIcon";
}

export function uniqueLessonIds(rows: readonly { lessonId: string }[]): string[] {
  return [...new Set(rows.map((row) => row.lessonId))].toSorted();
}

const SELECT = { columns: { lessonId: true } } as const;

async function findLessonsWithIcon(db: TransactionClient, iconId: string): Promise<string[]> {
  const { name } = await db.query.lessonIcons
    .findFirst({ columns: { name: true }, where: { id: iconId } })
    .then(foundRow);

  const [steps, lessons, drawings] = await Promise.all([
    db.query.steps.findMany({
      ...SELECT,
      where: {
        ...CURRENT_STEPS,
        OR: [
          { RAW: (row) => jsonAt(row.marks, ["iconId"]).eq(iconId) },
          { RAW: (row) => jsonAt(row.content, ["drawn", "pictures"]).contains([{ icon: name }]) },
          { RAW: (row) => jsonAt(row.content, ["drawn", "rows"]).contains([{ icon: name }]) },
        ],
      },
    }),
    db.query.lessons.findMany({
      columns: { id: true },
      where: { RAW: (row) => jsonAt(row.summary, ["ideas"]).contains([{ iconId }]) },
    }),
    db.query.lessonDrawings.findMany({
      ...SELECT,
      where: {
        RAW: (row, { sql }) =>
          sql`exists (select from jsonb_each_text(${row.icons}) where value = ${iconId})`,
      },
    }),
  ]);

  return uniqueLessonIds([...steps, ...drawings, ...lessons.map(({ id }) => ({ lessonId: id }))]);
}

/**
 * Every lesson that shows it: for a word, those that teach it and those whose tiles find it by its
 * text; for an icon, those with it on a screen, their drawing or their map.
 */
export async function findLessonsShowing(
  db: TransactionClient,
  { id, kind }: SharedUnit,
): Promise<string[]> {
  if (kind === "lessonIcon") {
    return findLessonsWithIcon(db, id);
  }

  if (kind === "sentence") {
    const [links, steps] = await Promise.all([
      db.query.lessonSentences.findMany({ ...SELECT, where: { sentenceId: id } }),
      db.query.steps.findMany({ ...SELECT, where: { sentenceId: id, ...CURRENT_STEPS } }),
    ]);

    return uniqueLessonIds([...links, ...steps]);
  }

  const word = await db.query.words.findFirst({
    columns: { targetLanguage: true, word: true },
    where: { id },
  });

  const rows = await Promise.all([
    db.query.lessonWords.findMany({ ...SELECT, where: { wordId: id } }),
    db.query.steps.findMany({ ...SELECT, where: { wordId: id, ...CURRENT_STEPS } }),
    word ? findLessonsWithWordTiles(db, word) : [],
  ]);

  return uniqueLessonIds(rows.flat());
}

export function lessonsUpdatedEffect(lessonIds: string[]): ContentFixEffect[] {
  return lessonIds.length > 0 ? [{ kind: "lessonsUpdated", lessonIds }] : [];
}

/** Each lesson showing it moves its version after this commits, so every app loads it again. */
export async function oweLessonsShowing(
  tx: TransactionClient,
  {
    also = [],
    context,
    unit: { id, kind },
  }: { also?: readonly FollowUp[]; context: FixContext; unit: SharedUnit },
): Promise<void> {
  const { userId } = await findFixApprover(tx, context.fixId);

  await oweFollowUps({
    db: tx,
    followUps: [...also, { input: { id, kind }, kind: "updateLessonsShowing" }],
    userId,
  });
}
