import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { appNow } from "./column-types";
import {
  generationStatus,
  learnerMindMapOrigin,
  learnerMindMapStatus,
  libraryVisibility,
} from "./enums";

/**
 * A mind map made from what someone asked for, not from a chapter. A public one is shared content
 * written from its `title` and `scope` alone and owned by nobody; a private one, made from someone's
 * own material or personal words, belongs to `ownerId` and is never searched or reused for anyone
 * else. Generation columns match `ChapterMindMap`, so both draw through one pipeline.
 */
export const mindMaps = pgTable(
  "mind_maps",
  {
    /** The public chapter whose finished map this one copied, with no model call. */
    chapterId: uuid("chapter_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The normalized title for a public map; scoped to its owner for a private one. */
    identityKey: text("identity_key").notNull(),
    /** The current picture passed its word-by-word check; cleared when a new picture is stored. */
    imageCheckedAt: timestamp("image_checked_at", { precision: 3 }),
    imageHeight: integer("image_height"),
    imageModel: text("image_model"),
    imageUrl: text("image_url"),
    imageWidth: integer("image_width"),
    language: varchar({ length: 10 }).notNull(),
    /** The request reader judged the topic fit for a public page anyone may find. */
    listable: boolean().default(false).notNull(),
    /** When the map joined the sitemap: listable, its picture checked, and asked for by a second account. */
    listedAt: timestamp("listed_at", { precision: 3 }),
    model: text(),
    normalizedTitle: text("normalized_title").notNull(),
    ownerId: uuid("owner_id"),
    promptVersion: text("prompt_version"),
    redrawAttempts: smallint("redraw_attempts").default(0).notNull(),
    /** A staff fix changed a public map's outline, so its picture is drawn again; cleared when that run ends. */
    redrawOwedAt: timestamp("redraw_owed_at", { precision: 3 }),
    runId: text("run_id"),
    /** One line saying what the map covers and for whom, which the reuse classifier reads. */
    scope: text().notNull(),
    /** Private maps only: the unguessable code of their share link; cleared to stop sharing. */
    shareCode: text("share_code"),
    /** Public maps only: the address of their page. */
    slug: text(),
    status: generationStatus().default("pending").notNull(),
    structure: jsonb(),
    thumbnailUrl: text("thumbnail_url"),
    title: text().notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    visibility: libraryVisibility().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.ownerId],
      foreignColumns: [users.id],
      name: "mind_maps_owner_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("mind_maps_chapter_id_key").on(t.chapterId),
    uniqueIndex("mind_maps_identity_key_language_key").on(t.identityKey, t.language),
    index("mind_maps_owner_id_idx").on(t.ownerId),
    index("mind_maps_search_idx")
      .using(
        "gin",
        sql`library_search_vector((language)::text, ARRAY[title, normalized_title, scope])`,
      )
      .where(sql`(visibility = 'public'::"LibraryVisibility")`),
    uniqueIndex("mind_maps_share_code_key").on(t.shareCode),
    uniqueIndex("mind_maps_slug_key").on(t.slug),
  ],
);
export type MindMap = typeof mindMaps.$inferSelect;

/**
 * A learner's request for a map, or a public map they saved: their row in their list of maps.
 * Learner data: the map is `SetNull`, so the row keeps what they asked and its title snapshot.
 */
export const learnerMindMaps = pgTable(
  "learner_mind_maps",
  {
    /** Sent by the client so a repeated submit answers with the same row. */
    clientKey: text("client_key").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Hash of what the client sent with `clientKey`, so the same key with other input is a conflict. */
    inputHash: text("input_hash").notNull(),
    language: varchar({ length: 10 }).notNull(),
    mindMapId: uuid("mind_map_id"),
    nearMapIds: uuid("near_map_ids").array().notNull().default([]),
    origin: learnerMindMapOrigin().default("made").notNull(),
    runId: text("run_id"),
    /** The learner's own uploads the map is made from. */
    sourceIds: uuid("source_ids").array().notNull().default([]),
    status: learnerMindMapStatus().default("reading").notNull(),
    title: text(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    userId: uuid("user_id").notNull(),
    /** What the learner typed; private, never written to shared content. */
    words: text(),
  },
  (t) => [
    foreignKey({
      columns: [t.mindMapId],
      foreignColumns: [mindMaps.id],
      name: "learner_mind_maps_mind_map_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "learner_mind_maps_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("learner_mind_maps_mind_map_id_idx").on(t.mindMapId),
    uniqueIndex("learner_mind_maps_user_id_client_key_key").on(t.userId, t.clientKey),
    index("learner_mind_maps_user_id_created_at_idx").on(t.userId, t.createdAt),
  ],
);
export type LearnerMindMap = typeof learnerMindMaps.$inferSelect;
