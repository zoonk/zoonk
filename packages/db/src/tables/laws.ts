import { sql } from "drizzle-orm";
import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { appNow } from "./column-types";

/**
 * An official page a law's card cites, read again on a schedule by code alone. When it says something else, staff
 * read the new words against the card. It's about public pages, so it names no company and no person.
 */
export const lawTexts = pgTable(
  "law_texts",
  {
    changedAt: timestamp("changed_at", { precision: 3 }),
    /** What it says now, while that differs from `words` and nobody has settled it. */
    changedWords: text("changed_words"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Reads in a row that failed, or that wanted a person: staff open that one by hand. */
    failures: integer().default(0).notNull(),
    /** The last time it answered. */
    readAt: timestamp("read_at", { precision: 3 }),
    textHash: text("text_hash"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    /** The official address, as the card cites it. */
    url: text().primaryKey(),
    /** The page's words when a person last checked the card against them, and their hash. Null until the first read. */
    words: text(),
  },
  (t) => [
    index("law_texts_changed_idx")
      .on(t.changedAt)
      .where(sql`(changed_at IS NOT NULL)`),
  ],
);
export type LawText = typeof lawTexts.$inferSelect;
