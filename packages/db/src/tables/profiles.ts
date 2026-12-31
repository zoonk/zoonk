import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { organizations, users } from "./accounts";
import { certificates } from "./certificates";
import { appNow } from "./column-types";
import { interestVerb, profileRoleKind, reportOutcome, reportReason } from "./enums";
import { products } from "./products";

function ownedBy(userId: AnyPgColumn, name: string) {
  return foreignKey({ columns: [userId], foreignColumns: [users.id], name })
    .onUpdate("cascade")
    .onDelete("cascade");
}

/**
 * Someone's own page. No row means nobody wrote anything on it yet and it's private. Others see it
 * while `publishedAt` is set, `removedAt` isn't and the account isn't banned, and of its rows only
 * those whose own `isShown` is on.
 */
export const profiles = pgTable(
  "profiles",
  {
    /**
     * The only thing kept about their age: the day an adult said so, or the first day a younger
     * person surely is one. Never a birthday, a year or a month.
     */
    adultOn: date("adult_on", { mode: "date" }),
    brandLookupDay: date("brand_lookup_day"),
    brandLookups: smallint("brand_lookups").notNull().default(0),
    /** An email address or an https link, which their page's Contact opens. */
    contact: text(),
    /** The run that's reading their CV. Null when none is. */
    cvRunId: text("cv_run_id"),
    /** Off keeps search engines away from every address the page has. */
    isSearchable: boolean("is_searchable").default(true).notNull(),
    /**
     * The app's language when they published it. At their own address, a visitor who asks for none of
     * ours reads the words around theirs in it.
     */
    language: varchar({ length: 10 }),
    line: text(),
    /** Filling their page stopped being offered: they did it all or skipped it. It never comes back. */
    missionEndedAt: timestamp("mission_ended_at", { precision: 3 }),
    place: text(),
    publishedAt: timestamp("published_at", { precision: 3 }),
    /** Staff took it down. Only staff put it back. */
    removedAt: timestamp("removed_at", { precision: 3 }),
    removedReason: reportReason("removed_reason"),
    showsBelt: boolean("shows_belt").default(true).notNull(),
    showsPhoto: boolean("shows_photo").default(true).notNull(),
    /** Off keeps `place` for its owner alone. */
    showsPlace: boolean("shows_place").default(true).notNull(),
    userId: uuid("user_id").primaryKey(),
  },
  (t) => [
    ownedBy(t.userId, "profiles_user_id_fkey"),
    check("profiles_removed_reason_check", sql`((removed_at IS NULL) = (removed_reason IS NULL))`),
  ],
);
export type Profile = typeof profiles.$inferSelect;

export const profileLinks = pgTable(
  "profile_links",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    isShown: boolean("is_shown").notNull(),
    position: smallint().notNull(),
    /** Always https. */
    url: text().notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    ownedBy(t.userId, "profile_links_user_id_fkey"),
    uniqueIndex("profile_links_user_id_url_key").on(t.userId, t.url),
  ],
);
export type ProfileLink = typeof profileLinks.$inferSelect;

/** Keyed by a digest of the name, kind and place. A finished lookup with no company found nothing. */
export const brandLookups = pgTable(
  "brand_lookups",
  {
    finishedAt: timestamp("finished_at", { precision: 3 }),
    key: text().primaryKey(),
    organizationId: uuid("organization_id"),
    runId: text("run_id").notNull(),
    startedAt: timestamp("started_at", { precision: 3 }).defaultNow().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "brand_lookups_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("brand_lookups_organization_id_idx").on(t.organizationId),
  ],
);
export type BrandLookup = typeof brandLookups.$inferSelect;

/** A link says which company or school this is. Only its team confirms the job. */
export const profileRoles = pgTable(
  "profile_roles",
  {
    /** The company's team confirmed this title and these dates. A change to either, or of company, clears it. */
    confirmedAt: timestamp("confirmed_at", { precision: 3 }),
    confirmedById: uuid("confirmed_by_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** A code sent to a work email on the domain its company proved. A change of company clears it. */
    emailProvedAt: timestamp("email_proved_at", { precision: 3 }),
    endedMonth: smallint("ended_month"),
    endedYear: smallint("ended_year"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    isCurrent: boolean("is_current").notNull(),
    isShown: boolean("is_shown").notNull(),
    kind: profileRoleKind().notNull(),
    line: text(),
    /** Only while waiting. Picking, rejecting or changing the company cancels the old match. */
    lookupKey: text("lookup_key"),
    organizationId: uuid("organization_id"),
    /** What they call the place, kept when its company goes. */
    placeName: text("place_name").notNull(),
    /** These companies remain available for work email proof but are never linked publicly. */
    refusedOrganizationIds: uuid("refused_organization_ids").array().notNull().default([]),
    /** Months are 1 to 12, and null when only the year is known. */
    startedMonth: smallint("started_month"),
    startedYear: smallint("started_year"),
    title: text().notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.confirmedById],
      foreignColumns: [users.id],
      name: "profile_roles_confirmed_by_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "profile_roles_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    ownedBy(t.userId, "profile_roles_user_id_fkey"),
    index("profile_roles_confirmed_by_id_idx").on(t.confirmedById),
    index("profile_roles_lookup_key_idx")
      .on(t.lookupKey)
      .where(sql`lookup_key IS NOT NULL`),
    index("profile_roles_organization_id_idx").on(t.organizationId),
    index("profile_roles_user_id_idx").on(t.userId),
    check(
      "profile_roles_dates_check",
      sql`((started_month IS NULL OR started_year IS NOT NULL) AND (ended_month IS NULL OR ended_year IS NOT NULL) AND (NOT is_current OR ended_year IS NULL))`,
    ),
  ],
);
export type ProfileRole = typeof profileRoles.$inferSelect;

export const projects = pgTable(
  "projects",
  {
    about: text(),
    /** What a follower hears about is new from here. */
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Always our own upload. */
    imageUrl: text("image_url"),
    isShown: boolean("is_shown").notNull(),
    line: text(),
    position: smallint().notNull(),
    /** The job it was made at. */
    roleId: uuid("role_id"),
    title: text().notNull(),
    /** Always https. */
    url: text(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.roleId],
      foreignColumns: [profileRoles.id],
      name: "projects_role_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    ownedBy(t.userId, "projects_user_id_fkey"),
    index("projects_role_id_idx").on(t.roleId),
    index("projects_user_id_position_idx").on(t.userId, t.position),
  ],
);
export type Project = typeof projects.$inferSelect;

/**
 * Something they say they can do, in their words, or something they finished or passed here, which
 * reads its name from its certificate. A certificate without a row was never chosen, so nobody else
 * sees it.
 */
export const profileSkills = pgTable(
  "profile_skills",
  {
    certificateId: uuid("certificate_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    isShown: boolean("is_shown").notNull(),
    name: text(),
    position: smallint().notNull(),
    /** They chose to show the test they passed. Until then others see the skill without its check. */
    showsTest: boolean("shows_test").default(false).notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.certificateId],
      foreignColumns: [certificates.id],
      name: "profile_skills_certificate_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    ownedBy(t.userId, "profile_skills_user_id_fkey"),
    index("profile_skills_certificate_id_idx").on(t.certificateId),
    uniqueIndex("profile_skills_user_id_certificate_id_key").on(t.userId, t.certificateId),
    index("profile_skills_user_id_position_idx").on(t.userId, t.position),
    check("profile_skills_one_source", sql`(num_nonnulls(name, certificate_id) = 1)`),
  ],
);
export type ProfileSkill = typeof profileSkills.$inferSelect;

/** The work a skill shows in: one project or one job a row. */
export const profileSkillUses = pgTable(
  "profile_skill_uses",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    projectId: uuid("project_id"),
    roleId: uuid("role_id"),
    skillId: uuid("skill_id").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.projectId],
      foreignColumns: [projects.id],
      name: "profile_skill_uses_project_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.roleId],
      foreignColumns: [profileRoles.id],
      name: "profile_skill_uses_role_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.skillId],
      foreignColumns: [profileSkills.id],
      name: "profile_skill_uses_skill_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("profile_skill_uses_project_id_idx").on(t.projectId),
    index("profile_skill_uses_role_id_idx").on(t.roleId),
    unique("profile_skill_uses_skill_id_work_key")
      .on(t.skillId, t.projectId, t.roleId)
      .nullsNotDistinct(),
    check("profile_skill_uses_one_work", sql`(num_nonnulls(project_id, role_id) = 1)`),
  ],
);
export type ProfileSkillUse = typeof profileSkillUses.$inferSelect;

/**
 * Something they like, as their page says it. Copied words: nothing ties a row to what they told
 * Zoonk, so changing or forgetting either never touches the other.
 */
export const interests = pgTable(
  "interests",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    isShown: boolean("is_shown").notNull(),
    line: text(),
    /** Something they use may name them on that product's page too, a second choice of its own. */
    onProductPage: boolean("on_product_page").default(false).notNull(),
    position: smallint().notNull(),
    productId: uuid("product_id"),
    title: text().notNull(),
    userId: uuid("user_id").notNull(),
    verb: interestVerb().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.productId],
      foreignColumns: [products.id],
      name: "interests_product_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    ownedBy(t.userId, "interests_user_id_fkey"),
    index("interests_product_id_idx").on(t.productId),
    index("interests_user_id_position_idx").on(t.userId, t.position),
  ],
);
export type Interest = typeof interests.$inferSelect;

/**
 * The last names an account left, which only that account may take again. Triggers on `users` keep
 * them when a name changes or an account closes, and refuse them to anyone else.
 */
export const pastUsernames = pgTable(
  "past_usernames",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Null once its account closed. */
    userId: uuid("user_id"),
    username: text().primaryKey(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "past_usernames_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("past_usernames_user_id_idx").on(t.userId),
  ],
);
export type PastUsername = typeof pastUsernames.$inferSelect;

/**
 * A change to someone's own page that waits for its words or its picture to be checked. It's gone once
 * the change is made, or once a later one decides the same thing.
 */
export const pageChecks = pgTable(
  "page_checks",
  {
    /** What the change decides, such as whether the page is public. A later one about it takes it off. */
    about: text().array().notNull(),
    /** The check, which is paid for once by this. Another run takes it over once the first is late. */
    checkId: uuid("check_id").notNull(),
    /** A digest of the change, so the same one sent again finds this row. */
    key: text().notNull(),
    /** Each checked thing's answer, in order. Null until there is one. */
    refused: boolean().array(),
    startedAt: timestamp("started_at", { precision: 3 }).notNull(),
    /** A digest of what's checked. Empty while that's still being read. */
    subject: text().notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.key], name: "page_checks_pkey" }),
    ownedBy(t.userId, "page_checks_user_id_fkey"),
  ],
);
export type PageCheck = typeof pageChecks.$inferSelect;

/** Signed in, neither of the two sees the other anywhere. */
export const blocks = pgTable(
  "blocks",
  {
    blockedId: uuid("blocked_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.blockedId], name: "blocks_pkey" }),
    ownedBy(t.userId, "blocks_user_id_fkey"),
    ownedBy(t.blockedId, "blocks_blocked_id_fkey"),
    index("blocks_blocked_id_idx").on(t.blockedId),
  ],
);
export type Block = typeof blocks.$inferSelect;

/** What someone told us about a page. A report on one's own page asks staff to look again. */
export const reports = pgTable(
  "reports",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id"),
    outcome: reportOutcome(),
    personId: uuid("person_id"),
    projectId: uuid("project_id"),
    reason: reportReason().notNull(),
    /** Null when they weren't signed in, or their account closed. */
    reporterId: uuid("reporter_id"),
    resolvedAt: timestamp("resolved_at", { precision: 3 }),
    resolvedById: uuid("resolved_by_id"),
    words: text(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [organizations.id],
      name: "reports_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    ownedBy(t.personId, "reports_person_id_fkey"),
    foreignKey({
      columns: [t.projectId],
      foreignColumns: [projects.id],
      name: "reports_project_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.reporterId],
      foreignColumns: [users.id],
      name: "reports_reporter_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.resolvedById],
      foreignColumns: [users.id],
      name: "reports_resolved_by_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    index("reports_organization_id_idx").on(t.organizationId),
    index("reports_person_id_idx").on(t.personId),
    index("reports_project_id_idx").on(t.projectId),
    index("reports_reporter_id_idx").on(t.reporterId),
    index("reports_resolved_at_created_at_idx").on(t.resolvedAt, t.createdAt),
    index("reports_resolved_by_id_idx").on(t.resolvedById),
    check("reports_one_target", sql`(num_nonnulls(organization_id, person_id, project_id) = 1)`),
    check("reports_outcome_check", sql`((resolved_at IS NULL) = (outcome IS NULL))`),
  ],
);
export type Report = typeof reports.$inferSelect;

/**
 * What was taken off a page for good, or a closed account's whole page, until every app dropped its
 * copies of it. It names no account, since it outlives the one it was owed for.
 */
export const pageRemovals = pgTable("page_removals", {
  id: uuid()
    .default(sql`uuidv7()`)
    .primaryKey(),
  owedAt: timestamp("owed_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
  /** Addresses in the public store whose files go too. */
  pictures: text().array().notNull(),
  /** The cached reads that showed it. */
  tags: text().array().notNull(),
});
export type PageRemoval = typeof pageRemovals.$inferSelect;
