import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { type ReadingScript, getScriptChoices, getStoredScript } from "@zoonk/utils/reading-script";
import { type ReaderScriptView } from "../reading-script-contract";

/** The learner's choice per bare language; a language missing from it reads in its stored script. */
export type ReadingScripts = Readonly<Record<string, ReadingScript>>;

/** Fresh, for writes; GET paths read `readReadingScripts`. */
export async function loadReadingScripts(
  userId: string,
  client: TransactionClient = db,
): Promise<ReadingScripts> {
  const rows = await client.query.learnerLanguages.findMany({
    columns: { language: true, readingScript: true },
    where: { userId },
  });

  return Object.fromEntries(rows.map((row) => [row.language, row.readingScript]));
}

/** Null for a language written one way, so nothing about it converts. */
export function getReaderScript({
  language,
  scripts,
}: {
  language: string | null;
  scripts: ReadingScripts;
}): ReadingScript | null {
  const stored = language ? getStoredScript(language) : null;

  if (!language || !stored) {
    return null;
  }

  return scripts[getBaseLanguage(language)] ?? stored;
}

export function getReaderScriptView({
  language,
  scripts,
  userLanguage,
}: {
  language: string | null;
  scripts: ReadingScripts;
  userLanguage: string;
}): ReaderScriptView {
  return {
    readingScript: getReaderScript({ language, scripts }),
    scriptChoices: language ? getScriptChoices({ language, userLanguage }) : [],
  };
}

/** A Latin reader of Serbian reads no Cyrillic, so the Cyrillic alphabet isn't theirs to learn. */
export function readsStoredScript({
  language,
  scripts,
}: {
  language: string | null;
  scripts: ReadingScripts;
}): boolean {
  const script = getReaderScript({ language, scripts });
  return script === null || (language !== null && script === getStoredScript(language));
}
