import "server-only";
import { tables } from "@zoonk/db";
import { changeSharedLibrary } from "../access/shared-library";
import { measureText } from "./measure-text";
import { ENGLISH_TEXTS } from "./texts/en";
import { PORTUGUESE_TEXTS } from "./texts/pt";
import { type WrittenText } from "./texts/written-text";

const LIBRARY: Readonly<Record<string, readonly WrittenText[]>> = {
  en: ENGLISH_TEXTS,
  pt: PORTUGUESE_TEXTS,
};

function toRow({ language, written }: { language: string; written: WrittenText }) {
  const { author = null, key, source = null, text, title } = written;
  const measured = measureText({ language, text });

  if (!measured) {
    throw new Error(`No published formula measures a text in ${language}`);
  }

  return { ...measured, author, key, language, source, text, title };
}

/**
 * Writes our texts into the shared library, each with its level measured again. One is found by its key, so a
 * rewrite keeps its row, and running it twice changes nothing. What a class was given is its own copy.
 */
export async function loadReadingTexts(): Promise<{ loaded: number }> {
  const rows = Object.entries(LIBRARY).flatMap(([language, texts]) =>
    texts.map((written) => toRow({ language, written })),
  );

  await changeSharedLibrary(async (db) => {
    for (const row of rows) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .insert(tables.readingTexts)
        .values(row)
        .onConflictDoUpdate({
          set: row,
          target: [tables.readingTexts.schoolId, tables.readingTexts.key],
        });
    }
  });

  return { loaded: rows.length };
}
