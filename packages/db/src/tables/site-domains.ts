import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { organizations, users } from "./accounts";
import { appNow } from "./column-types";

/**
 * A domain of their own that opens a company's site or a person's page: one table, so two owners
 * never hold one name. Only a proved address is exclusive, so asking for one nobody proved never
 * blocks its owner.
 */
export const siteDomains = pgTable(
  "site_domains",
  {
    /** The value of the TXT record that proves the address is its owner's. */
    challenge: text().notNull(),
    checkedAt: timestamp("checked_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    failingSince: timestamp("failing_since", { precision: 3 }),
    /** Lowercase, without a port. */
    hostname: text().notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id"),
    /** Its owner proved this exact name. Reserve it through provider setup and detachment. */
    provedAt: timestamp("proved_at", { precision: 3 }),
    /** Taken down, and still attached at the provider until its row goes. */
    removeOwedAt: timestamp("remove_owed_at", { precision: 3 }),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id"),
    /** Live now, only while the address routes to this site. */
    verifiedAt: timestamp("verified_at", { precision: 3 }),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "site_domains_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "site_domains_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("site_domains_organization_id_key").on(t.organizationId),
    uniqueIndex("site_domains_user_id_key").on(t.userId),
    uniqueIndex("site_domains_proved_hostname_key")
      .on(t.hostname)
      .where(sql`(proved_at IS NOT NULL)`),
    uniqueIndex("site_domains_verified_hostname_key")
      .on(t.hostname)
      .where(sql`(verified_at IS NOT NULL)`),
    // A closed account leaves its row behind until the provider lets go of the address.
    check(
      "site_domains_owner_check",
      sql`((num_nonnulls(organization_id, user_id) = 1) OR ((num_nonnulls(organization_id, user_id) = 0) AND (remove_owed_at IS NOT NULL)))`,
    ),
  ],
);
export type SiteDomain = typeof siteDomains.$inferSelect;
