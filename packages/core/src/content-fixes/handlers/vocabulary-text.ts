import { type TransactionClient } from "@zoonk/db";
import {
  computedRomanizationRule,
  computesRomanization,
  romanizationProblem,
  scriptProblem,
  toStoredRomanization,
} from "../../library/language/_utils/romanization";
import { findLessonsWithWordTiles } from "../_utils/word-tile-lessons";
import { type VocabularyModel, type VocabularyRow } from "./vocabulary-row";

/**
 * The romanization a set stores: the one sent, or for a language whose romanization is its text
 * converted (Serbian), that conversion, which a different one sent can't replace.
 */
function storedRomanization({
  language,
  sent,
  text,
}: {
  language: string;
  sent: string | null | undefined;
  text: string;
}): { problem: string } | { romanization: string | null | undefined } {
  if (!computesRomanization(language)) {
    return { romanization: sent };
  }

  const converted = toStoredRomanization({ language, romanization: null, text });

  if (sent === undefined || sent === converted) {
    return { romanization: converted };
  }

  return { problem: computedRomanizationRule(converted) };
}

/** The romanization a Word or Sentence set stores, or the rule its new text or romanization breaks. */
export function checkVocabularyText({
  language,
  row,
  sentRomanization,
  text,
}: {
  language: string;
  row: { romanization: string | null; text: string };
  sentRomanization: string | null | undefined;
  text: string | undefined;
}): { problem: string } | { romanization: string | null | undefined } {
  const script = text === undefined ? null : scriptProblem({ language, texts: [text] });

  if (script) {
    return { problem: script };
  }

  const stored = storedRomanization({ language, sent: sentRomanization, text: text ?? row.text });

  if ("problem" in stored) {
    return stored;
  }

  const problem = romanizationProblem({
    current: row.romanization,
    sent: stored.romanization,
    text: text ?? row.text,
  });

  return problem ? { problem } : stored;
}

async function findSameText(
  db: TransactionClient,
  {
    id,
    model,
    row,
    text,
  }: { id: string; model: VocabularyModel; row: VocabularyRow; text: string },
): Promise<string | null> {
  const where = { organizationId: row.organizationId, targetLanguage: row.targetLanguage };

  const found =
    model === "Word"
      ? await db.orm.public.Word.where({ ...where, word: text })
          .where((other) => other.id.neq(id))
          .select("id")
          .first()
      : await db.orm.public.Sentence.where({ ...where, sentence: text })
          .where((other) => other.id.neq(id))
          .select("id")
          .first();

  return found?.id ?? null;
}

/**
 * Tiles find their word's row by their own text, ignoring case, so other text leaves those lessons'
 * tiles without its clip and romanization.
 */
async function tilesProblem(
  db: TransactionClient,
  { row, text }: { row: VocabularyRow; text: string },
): Promise<string | null> {
  if (text.toLowerCase() === row.text.toLowerCase()) {
    return null;
  }

  const lessons = await findLessonsWithWordTiles(db, {
    targetLanguage: row.targetLanguage,
    word: row.text,
  });

  const count = new Set(lessons.map((lesson) => lesson.lessonId)).size;

  if (count === 0) {
    return null;
  }

  const finds = count === 1 ? "1 lesson finds" : `${count} lessons find`;

  return `${finds} this word by its text in reading, fill-in-the-blank or distractor tiles, so only its case can change. Fix those lessons' tiles first. Its romanization and clip can change now.`;
}

export async function textProblem(
  db: TransactionClient,
  {
    id,
    model,
    row,
    text,
  }: { id: string; model: VocabularyModel; row: VocabularyRow; text: string },
): Promise<string | null> {
  const existing = await findSameText(db, { id, model, row, text });

  if (existing) {
    return `${model} ${existing} already holds "${text}" in this language. Fix the lessons that show this one to use that row instead.`;
  }

  return model === "Word" ? tilesProblem(db, { row, text }) : null;
}
