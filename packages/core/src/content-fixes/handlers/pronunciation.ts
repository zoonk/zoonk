import { eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { sharedRowHandler } from "./shared-row";

export const pronunciationSet = sharedRowHandler({
  fields: { pronunciation: z.string().trim().min(1), tip: z.string().trim().min(1).nullable() },
  load: async (db, id) => {
    const row = await db.query.wordPronunciations.findFirst({
      columns: { pronunciation: true, tip: true, wordId: true },
      where: { id },
    });

    return (
      row && {
        row: { pronunciation: row.pronunciation, tip: row.tip },
        unit: { id: row.wordId, kind: "word" },
      }
    );
  },
  model: "WordPronunciation",
  rules:
    "Default guide for one reading and learner language outside lessons and on older cards. For a lesson’s own guide set LessonWord pronunciation and pronunciationTip. The default tip (null when there's no trap). Fixed with its word, in the same fix when the word's text changes.",
  table: "word_pronunciations",
  write: (tx, id, values) =>
    tx
      .update(tables.wordPronunciations)
      .set(
        z
          .object({ pronunciation: z.string().optional(), tip: z.string().nullable().optional() })
          .parse(values),
      )
      .where(eq(tables.wordPronunciations.id, id))
      .returning()
      .then(foundRow),
});
