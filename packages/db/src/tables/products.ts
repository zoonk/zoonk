import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { organizations } from "./accounts";
import { brandDocuments, brandTopics } from "./brands";
import { appNow } from "./column-types";
import { sources } from "./sources";

/**
 * Made only from official pages research fetched. `normalizedName` and `aliases` are lookup keys:
 * lowercase letters and digits only, so "Next.js" and "next js" meet.
 */
export const products = pgTable(
  "products",
  {
    aliases: text().array().notNull().default([]),
    /** Its company took it out: nothing lists it, finds it or makes a course for it. */
    archivedAt: timestamp("archived_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /**
     * English. What someone who uses it already has and can do, which its company's lessons start from.
     * Null when it asks nothing of them, so those lessons start from zero.
     */
    customersKnow: text("customers_know"),
    /** English, one or two neutral sentences. */
    description: text().notNull(),
    docsSourceId: uuid("docs_source_id"),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    imageUrl: text("image_url"),
    model: text().notNull(),
    name: text().notNull(),
    normalizedName: text("normalized_name").notNull(),
    organizationId: uuid("organization_id").notNull(),
    /** Where its brand's page lists it. One without a place comes after, the oldest first. */
    position: smallint(),
    promptVersion: text("prompt_version").notNull(),
    /**
     * The releases page's hash the saved releases were read from, so a page whose hash differs is
     * read again even when an earlier check already saved that hash and then failed.
     */
    releasesHash: text("releases_hash"),
    /** The official page that lists its releases; the daily sweep reads it again while learners use the product. */
    releasesSourceId: uuid("releases_source_id"),
    runId: text("run_id").notNull(),
    slug: text().notNull(),
    /**
     * The releases page's hash a reading failed on after its retries (the model refused the page or
     * its output kept failing its checks), so checks skip that page until its hash changes.
     */
    unreadableReleasesHash: text("unreadable_releases_hash"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    website: text().notNull(),
    /** The company's website its own address is on. Taking that website out takes the product with it. */
    websiteDocumentId: uuid("website_document_id"),
    /**
     * One page can serve several products (a brand's one docs hub), so each product points at the
     * pages its research read.
     */
    websiteSourceId: uuid("website_source_id"),
    /** Runs that tried to write its page's words since `wordsOwedAt` was set. */
    wordAttempts: smallint("word_attempts").default(0).notNull(),
    /** Since when its page may lack its words in a language. Null once they're written. */
    wordsOwedAt: timestamp("words_owed_at", { precision: 3 }).defaultNow().$defaultFn(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.docsSourceId],
      foreignColumns: [sources.id],
      name: "products_docs_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "products_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.releasesSourceId],
      foreignColumns: [sources.id],
      name: "products_releases_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.websiteDocumentId],
      foreignColumns: [brandDocuments.id],
      name: "products_website_document_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.websiteSourceId],
      foreignColumns: [sources.id],
      name: "products_website_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("products_aliases_idx").using("gin", t.aliases),
    index("products_docs_source_id_idx").on(t.docsSourceId),
    index("products_normalized_name_idx").on(t.normalizedName),
    uniqueIndex("products_organization_id_normalized_name_key").on(
      t.organizationId,
      t.normalizedName,
    ),
    uniqueIndex("products_organization_id_slug_key").on(t.organizationId, t.slug),
    index("products_releases_source_id_idx").on(t.releasesSourceId),
    index("products_website_document_id_idx").on(t.websiteDocumentId),
    index("products_website_source_id_idx").on(t.websiteSourceId),
  ],
);
export type Product = typeof products.$inferSelect;

/**
 * Stored at the level the official pages tell apart (Next.js 16, iPhone 17 Pro), never each patch.
 * The current release is the newest already out: on its `releasedAt`, or once the month ends for a
 * date the pages state only by month (`releasedMonthOnly`, `releasedAt` on its first day). A later
 * date is announced, and a release with no known date never becomes current.
 */
export const productReleases = pgTable(
  "product_releases",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    model: text().notNull(),
    name: text().notNull(),
    normalizedName: text("normalized_name").notNull(),
    /**
     * When its own page was searched for because, as the newest listed release, it left the product
     * with no current one; each newest release is searched for once (`claimNewestReleaseSearch`).
     */
    pageSearchedAt: timestamp("page_searched_at", { precision: 3 }),
    productId: uuid("product_id").notNull(),
    promptVersion: text("prompt_version").notNull(),
    releasedAt: date("released_at", { mode: "date" }),
    releasedMonthOnly: boolean("released_month_only").default(false).notNull(),
    runId: text("run_id").notNull(),
    slug: text().notNull(),
    sourceId: uuid("source_id"),
    supportEndsAt: date("support_ends_at", { mode: "date" }),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    version: text(),
  },
  (t) => [
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "product_releases_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.sourceId],
      foreignColumns: [sources.id],
      name: "product_releases_source_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    uniqueIndex("product_releases_product_id_normalized_name_key").on(
      t.productId,
      t.normalizedName,
    ),
    uniqueIndex("product_releases_product_id_slug_key").on(t.productId, t.slug),
    index("product_releases_source_id_idx").on(t.sourceId),
  ],
);
export type ProductRelease = typeof productReleases.$inferSelect;

/** What a brand's page says of a product, in one language. */
export const productWords = pgTable(
  "product_words",
  {
    about: text(),
    /** Set by the company's own edit, which nothing Zoonk writes later replaces. */
    editedAt: timestamp("edited_at", { precision: 3 }),
    language: varchar({ length: 10 }).notNull(),
    line: text().notNull(),
    productId: uuid("product_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.language], name: "product_words_pkey" }),
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "product_words_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

/** Something people do with a product. The brand's courses about the product on `topicId` teach it. */
export const productUses = pgTable(
  "product_uses",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    position: smallint().notNull(),
    productId: uuid("product_id").notNull(),
    topicId: uuid("topic_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "product_uses_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.topicId],
      foreignColumns: [brandTopics.id],
      name: "product_uses_topic_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("product_uses_product_id_position_idx").on(t.productId, t.position),
    index("product_uses_topic_id_idx").on(t.topicId),
  ],
);

export const productUseWords = pgTable(
  "product_use_words",
  {
    language: varchar({ length: 10 }).notNull(),
    line: text(),
    title: text().notNull(),
    useId: uuid("use_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.useId, t.language], name: "product_use_words_pkey" }),
    foreignKey({
      columns: [t.useId],
      foreignColumns: [productUses.id],
      name: "product_use_words_use_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
