import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import { newsletterSource } from "./enums";

/** An address that asked for Zoonk's newsletter. Keyed by address, since blog readers have no account. */
export const newsletterSubscribers = pgTable(
  "newsletter_subscribers",
  {
    /** Trimmed and lowercased. */
    email: text().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The app language to write to them in: the app's, or the browser's on the blog. */
    locale: varchar({ length: 10 }).notNull(),
    source: newsletterSource().notNull(),
    subscribedAt: timestamp("subscribed_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    /** Set when the account owner or staff turned it off; a typed signup for the address never clears it. */
    unsubscribedAt: timestamp("unsubscribed_at", { precision: 3 }),
    /** Set by the account's own switch, so deleting the account deletes the row even when the switch was saved during the deletion. */
    userId: uuid("user_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "newsletter_subscribers_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("newsletter_subscribers_active_idx")
      .on(t.subscribedAt)
      .where(sql`(unsubscribed_at IS NULL)`),
    uniqueIndex("newsletter_subscribers_email_key").on(t.email),
    uniqueIndex("newsletter_subscribers_user_id_key").on(t.userId),
  ],
);
export type NewsletterSubscriber = typeof newsletterSubscribers.$inferSelect;
