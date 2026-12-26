import "server-only";
import { type TeamsText, tables } from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { type Adds } from "../access/open-door";

export type KeptText = Pick<TeamsText, "kind" | "language" | "title" | "words">;

/** Their hashes, in the same order. */
export async function keepTexts(
  db: Adds<"teamsTexts">,
  texts: readonly KeptText[],
): Promise<string[]> {
  const rows = new Map(texts.map((text) => [sha256(text.words), text]));

  if (rows.size > 0) {
    await db
      .insert(tables.teamsTexts)
      // One order for all, so two writes at once never wait for each other.
      .values(
        [...rows]
          .toSorted(([a], [b]) => a.localeCompare(b))
          .map(([hash, text]) => ({ ...text, hash })),
      )
      .onConflictDoNothing();
  }

  return texts.map(({ words }) => sha256(words));
}

export async function keepText(db: Adds<"teamsTexts">, text: KeptText): Promise<string> {
  const [hash = ""] = await keepTexts(db, [text]);
  return hash;
}
