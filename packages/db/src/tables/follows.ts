import { sql } from "drizzle-orm";
import { check, foreignKey, index, pgTable, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { organizations, users } from "./accounts";
import { brandHandovers } from "./brands";
import { appNow } from "./column-types";
import { products } from "./products";

/**
 * Whose news someone asked for: one company, product or person a row. What the company may see of them
 * is `brand_people.follow_agreed_at`, once for the company and all its products.
 */
export const follows = pgTable(
  "follows",
  {
    followedAt: timestamp("followed_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    /** Set while the page it's about is another team's: nobody follows it by this row until it's undone. */
    handoverId: uuid("handover_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id"),
    personId: uuid("person_id"),
    productId: uuid("product_id"),
    /** When they last opened what's new from it. */
    seenAt: timestamp("seen_at", { precision: 3 }),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.handoverId],
      foreignColumns: [brandHandovers.id],
      name: "follows_handover_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "follows_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.personId],
      foreignColumns: [users.id],
      name: "follows_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "follows_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: "follows_user_id_fkey" })
      .onUpdate("cascade")
      .onDelete("cascade"),
    check("follows_one_target", sql`(num_nonnulls(organization_id, product_id, person_id) = 1)`),
    unique("follows_user_id_target_key")
      .on(t.userId, t.organizationId, t.productId, t.personId, t.handoverId)
      .nullsNotDistinct(),
    index("follows_handover_id_idx").on(t.handoverId),
    index("follows_organization_id_idx").on(t.organizationId),
    index("follows_person_id_idx").on(t.personId),
    index("follows_product_id_idx").on(t.productId),
  ],
);
export type Follow = typeof follows.$inferSelect;
