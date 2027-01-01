import { sql } from "drizzle-orm";
import {
  type PgTableExtraConfigValue,
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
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
import { appNow } from "./column-types";
import {
  practiceChannel,
  teamsContentState,
  teamsGivenKind,
  teamsHistoryBy,
  teamsImportKind,
  teamsLinkKind,
  teamsNoteKind,
  teamsOwnCourses,
  teamsPointState,
  teamsProofSource,
  teamsProposalKind,
  teamsProposalState,
  teamsResult,
  teamsRole,
  teamsTextKind,
  teamsTopicsKind,
} from "./enums";
import { lessonIcons } from "./library";

export const teamsCompanies = pgTable(
  "teams_companies",
  {
    address: text().notNull(),
    /**
     * When our own ceiling on its AI ended: its first bill was paid, it signed a contract, or our team lifted it.
     * Null: a card that never paid can owe us only so much.
     */
    aiCeilingEndedAt: timestamp("ai_ceiling_ended_at", { precision: 3 }),
    /** In a month, in millionths of `currency`. Null: no limit. */
    aiLimitMicros: bigint("ai_limit_micros", { mode: "bigint" }),
    /** Reading needs no switch. */
    aiProposes: boolean("ai_proposes").default(false).notNull(),
    /** Whether its own AI may see who somebody is. Only an owner's passkey turns it on. */
    aiSeesNames: boolean("ai_sees_names").default(false).notNull(),
    /** Off stops the next start, never one going on. */
    callsOn: boolean("calls_on").default(true).notNull(),
    chatsOn: boolean("chats_on").default(true).notNull(),
    city: text(),
    /** Everything can still be read after it, and nothing new starts. */
    closedAt: timestamp("closed_at", { precision: 3 }),
    /**
     * Each time it closed, which ended every plan it had then, and each time it opened again, one after the other.
     * Nothing is ever taken out of it: `closedAt` alone says whether it's closed now.
     */
    closings: timestamp({ precision: 3 }).array().notNull().default([]),
    color: varchar({ length: 7 }),
    country: varchar({ length: 2 }).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /**
     * Its country decides it and nobody picks. Fixed by its first plan, by card or by contract. Null until
     * then.
     */
    currency: varchar({ length: 3 }),
    /** Once somebody proved theirs. Whoever has the domain next is offered this company. */
    emailDomain: text("email_domain"),
    /**
     * The account whose one free course this was, and the one whose free practice. A plain id each, claimed
     * before the work, so neither a company nor an account gets a second.
     */
    freeCourseById: uuid("free_course_by_id"),
    freePracticeById: uuid("free_practice_by_id"),
    /** So writing one of the free course's lessons again isn't a second one. A plain id. */
    freeTrainingId: uuid("free_training_id"),
    helpOn: boolean("help_on").default(true).notNull(),
    /** The main one first. Its courses are written in that one. */
    languages: text().array().notNull().default([]),
    noticeLine: text("notice_line"),
    /** The organization's id, of kind `teams`. A trigger refuses any other, and the row goes with it. */
    organizationId: uuid("organization_id").primaryKey(),
    ownCourses: teamsOwnCourses("own_courses")
      .default(sql`'everyone'`)
      .notNull(),
    /** The code after the country's in ISO 3166-2, for a state's own law. */
    region: varchar({ length: 3 }),
    timeZone: text("time_zone").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    wordsItAvoids: text("words_it_avoids").array().notNull().default([]),
    wordsItUses: text("words_it_uses").array().notNull().default([]),
    work: text().array().notNull().default([]),
    /** By weekday, in the person's own time zone. Empty: Monday to Friday, 9 to 6. */
    workingHours: jsonb("working_hours"),
  },
  (t) => [
    uniqueIndex("teams_companies_address_key").on(t.address),
    index("teams_companies_email_domain_idx").on(t.emailDomain),
    uniqueIndex("teams_companies_free_course_by_id_key").on(t.freeCourseById),
    uniqueIndex("teams_companies_free_practice_by_id_key").on(t.freePracticeById),
  ],
);
export type TeamsCompany = typeof teamsCompanies.$inferSelect;

/** Whether or not they have signed in. What they are at the company is here, and what they learn alone isn't. */
export const teamsPeople = pgTable(
  "teams_people",
  {
    /** Null: they asked to join and nobody answered. */
    approvedAt: timestamp("approved_at", { precision: 3 }),
    /**
     * With nothing due and no message, from the first of these days until the other, when they're back. Null
     * `awayUntil`: nobody knows yet.
     */
    awayFrom: date("away_from", { mode: "date" }),
    awayUntil: date("away_until", { mode: "date" }),
    buddyId: uuid("buddy_id"),
    buddyUntil: date("buddy_until", { mode: "date" }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** The face they picked for themselves here, one of core's `DRAWN_FACES`. Null: their account's photo. */
    drawnFace: text("drawn_face"),
    /** In lowercase, and the one they log in with: an account with another never gets this place. */
    email: text().notNull(),
    firstDay: date("first_day", { mode: "date" }),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    importId: uuid("import_id"),
    /** It signs one person in once. */
    inviteDigest: text("invite_digest"),
    inviteEndsAt: timestamp("invite_ends_at", { precision: 3 }),
    inviteUsedAt: timestamp("invite_used_at", { precision: 3 }),
    language: varchar({ length: 10 }),
    /** What only the company can say of them and a law asks about, such as being under 18, by the group on its card. */
    lawGroups: text("law_groups").array().notNull().default([]),
    /** Set ahead: a sweep ends their stay once it passes. */
    leavesOn: date("leaves_on", { mode: "date" }),
    /** Their last day, once it passed. Only the function that ends a stay writes it, and coming back clears it. */
    leftOn: date("left_on", { mode: "date" }),
    linkId: uuid("link_id"),
    /** The name they gave, or the one on the list. Never read from their account. */
    name: text().notNull(),
    /** Which words about what the company sees they read, and the day. When the words change, they read again. */
    noticeHash: text("notice_hash"),
    noticeReadOn: date("notice_read_on", { mode: "date" }),
    number: text(),
    organizationId: uuid("organization_id").notNull(),
    place: text(),
    role: teamsRole().default("learns").notNull(),
    /** The day they got that role. Null: it's theirs since they came. Only `giveRole` changes either. */
    roleSince: date("role_since", { mode: "date" }),
    timeZone: text("time_zone"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    /**
     * A plain id: deleting the account clears it, and the person stays on the list until somebody takes them
     * out.
     */
    userId: uuid("user_id"),
  },
  // Somebody comes by a link, and somebody made it, so TypeScript has to be told where that ends.
  (t): PgTableExtraConfigValue[] => [
    foreignKey({
      columns: [t.organizationId, t.buddyId],
      foreignColumns: [t.organizationId, t.id],
      name: "teams_people_organization_id_buddy_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_people_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [teamsImports.organizationId, teamsImports.id],
      name: "teams_people_organization_id_import_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.linkId],
      foreignColumns: [teamsLinks.organizationId, teamsLinks.id],
      name: "teams_people_organization_id_link_id_fkey",
    }).onUpdate("cascade"),
    uniqueIndex("teams_people_account_key")
      .on(t.organizationId, t.userId)
      .where(sql`(left_on IS NULL)`),
    uniqueIndex("teams_people_email_key")
      .on(t.organizationId, t.email)
      .where(sql`(left_on IS NULL)`),
    uniqueIndex("teams_people_invite_digest_key").on(t.inviteDigest),
    uniqueIndex("teams_people_number_key")
      .on(t.organizationId, t.number)
      .where(sql`(left_on IS NULL)`),
    index("teams_people_organization_id_buddy_id_idx").on(t.organizationId, t.buddyId),
    uniqueIndex("teams_people_organization_id_id_key").on(t.organizationId, t.id),
    index("teams_people_organization_id_import_id_idx").on(t.organizationId, t.importId),
    index("teams_people_organization_id_link_id_idx").on(t.organizationId, t.linkId),
    index("teams_people_organization_id_name_idx").on(t.organizationId, t.name),
    index("teams_people_user_id_idx").on(t.userId),
  ],
);
export type TeamsPerson = typeof teamsPeople.$inferSelect;

/**
 * Whole days, by the date where the company is, the first and the last included. An open one is what "works
 * here" means, and these days are what the bill counts.
 */
export const teamsStays = pgTable(
  "teams_stays",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    fromDay: date("from_day", { mode: "date" }).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    personId: uuid("person_id").notNull(),
    toDay: date("to_day", { mode: "date" }),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_stays_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.personId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_stays_organization_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("teams_stays_open_key")
      .on(t.personId)
      .where(sql`(to_day IS NULL)`),
    index("teams_stays_organization_id_person_id_idx").on(t.organizationId, t.personId),
    index("teams_stays_organization_id_to_day_from_day_idx").on(
      t.organizationId,
      t.toDay,
      t.fromDay,
    ),
    check("teams_stays_days_check", sql`(to_day >= from_day)`),
  ],
);
export type TeamsStay = typeof teamsStays.$inferSelect;

export const teamsGroups = pgTable(
  "teams_groups",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Used only when `ownCourses` is `someGroups`. */
    hasOwnCourses: boolean("has_own_courses").default(false).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    name: text().notNull(),
    organizationId: uuid("organization_id").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    workingHours: jsonb("working_hours"),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_groups_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("teams_groups_organization_id_id_key").on(t.organizationId, t.id),
    uniqueIndex("teams_groups_organization_id_name_key").on(t.organizationId, t.name),
  ],
);
export type TeamsGroup = typeof teamsGroups.$inferSelect;

export const teamsGroupPeople = pgTable(
  "teams_group_people",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    groupId: uuid("group_id").notNull(),
    joinedOn: date("joined_on", { mode: "date" }).notNull(),
    /** They lead it: they see how it's going and give to it. */
    leads: boolean().default(false).notNull(),
    organizationId: uuid("organization_id").notNull(),
    personId: uuid("person_id").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.personId], name: "teams_group_people_pkey" }),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_group_people_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.groupId],
      foreignColumns: [teamsGroups.organizationId, teamsGroups.id],
      name: "teams_group_people_organization_id_group_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.personId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_group_people_organization_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("teams_group_people_organization_id_group_id_idx").on(t.organizationId, t.groupId),
    index("teams_group_people_organization_id_person_id_idx").on(t.organizationId, t.personId),
  ],
);
export type TeamsGroupPerson = typeof teamsGroupPeople.$inferSelect;

/** Only the digest of its random code is kept. */
export const teamsLinks = pgTable(
  "teams_links",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    digest: text().notNull(),
    endsAt: timestamp("ends_at", { precision: 3 }).notNull(),
    groupId: uuid("group_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: teamsLinkKind().notNull(),
    /** It stops when whoever made it leaves. */
    madeById: uuid("made_by_id"),
    maxPeople: integer("max_people"),
    organizationId: uuid("organization_id").notNull(),
    /** Which proofs an inspector sees. */
    shows: jsonb(),
    stoppedAt: timestamp("stopped_at", { precision: 3 }),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_links_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.groupId],
      foreignColumns: [teamsGroups.organizationId, teamsGroups.id],
      name: "teams_links_organization_id_group_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.madeById],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_links_organization_id_made_by_id_fkey",
    }).onUpdate("cascade"),
    uniqueIndex("teams_links_digest_key").on(t.digest),
    index("teams_links_organization_id_group_id_idx").on(t.organizationId, t.groupId),
    uniqueIndex("teams_links_organization_id_id_key").on(t.organizationId, t.id),
    index("teams_links_organization_id_kind_idx").on(t.organizationId, t.kind),
    index("teams_links_organization_id_made_by_id_idx").on(t.organizationId, t.madeById),
  ],
);
export type TeamsLink = typeof teamsLinks.$inferSelect;

export const teamsImports = pgTable(
  "teams_imports",
  {
    appliedAt: timestamp("applied_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    doubts: jsonb(),
    fileName: text("file_name"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: teamsImportKind().notNull(),
    made: jsonb(),
    organizationId: uuid("organization_id").notNull(),
    rows: jsonb(),
    undoneAt: timestamp("undone_at", { precision: 3 }),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_imports_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("teams_imports_organization_id_created_at_idx").on(t.organizationId, t.createdAt),
    uniqueIndex("teams_imports_organization_id_id_key").on(t.organizationId, t.id),
    index("teams_imports_rows_kept_idx")
      .on(t.createdAt)
      .where(sql`(rows IS NOT NULL)`),
  ],
);
export type TeamsImport = typeof teamsImports.$inferSelect;

/** One that answers a law's card and that the company didn't change has no editions: ours answer for it. */
export const teamsTrainings = pgTable(
  "teams_trainings",
  {
    /** Two people answer questions about it, so nobody has to ask the one it's about. */
    answererId: uuid("answerer_id"),
    askKeeperOn: date("ask_keeper_on", { mode: "date" }),
    /**
     * The sentence as typed, and at most two questions with their answers. An open one stops approving, as an
     * open point does.
     */
    brief: jsonb(),
    cardId: text("card_id"),
    /** What only this company can say. A law's course isn't given without what its card needs. */
    companyFacts: jsonb("company_facts"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Its picture, one of the library's that every lesson is offered. Null: its law's, or none yet. */
    iconId: uuid("icon_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Anybody at the company may take it alone, and the company isn't told. */
    isOpen: boolean("is_open").default(false).notNull(),
    keeperId: uuid("keeper_id"),
    /** Where its law was picked for, such as "US-CA", when the company is somewhere else. */
    lawPlace: varchar("law_place", { length: 6 }),
    /** Which of its law's schedules the company says is its own. Null: it doesn't know yet, or there's only one. */
    lawSchedule: text("law_schedule"),
    /** In percent. Null: it has no check. */
    mark: smallint(),
    organizationId: uuid("organization_id").notNull(),
    otherAnswererId: uuid("other_answerer_id"),
    policyDocumentId: uuid("policy_document_id"),
    policyHash: text("policy_hash"),
    situationId: uuid("situation_id"),
    state: teamsContentState().default("draft").notNull(),
    title: text().notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    /**
     * Moves only when whoever publishes says a change matters to people who took it. Of a law's course the company
     * took as it is, the version of ours it told its people about, which ours may be ahead of.
     */
    version: integer().default(1).notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId, t.answererId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_trainings_organization_id_answerer_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.iconId],
      foreignColumns: [lessonIcons.id],
      name: "teams_trainings_icon_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_trainings_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.keeperId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_trainings_organization_id_keeper_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.otherAnswererId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_trainings_organization_id_other_answerer_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.policyHash],
      foreignColumns: [teamsTexts.organizationId, teamsTexts.hash],
      name: "teams_trainings_organization_id_policy_hash_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.situationId],
      foreignColumns: [teamsSituations.organizationId, teamsSituations.id],
      name: "teams_trainings_organization_id_situation_id_fkey",
    }).onUpdate("cascade"),
    index("teams_trainings_icon_id_idx").on(t.iconId),
    index("teams_trainings_organization_id_answerer_id_idx").on(t.organizationId, t.answererId),
    uniqueIndex("teams_trainings_organization_id_card_id_key").on(t.organizationId, t.cardId),
    uniqueIndex("teams_trainings_organization_id_id_key").on(t.organizationId, t.id),
    index("teams_trainings_organization_id_keeper_id_idx").on(t.organizationId, t.keeperId),
    index("teams_trainings_organization_id_other_answerer_id_idx").on(
      t.organizationId,
      t.otherAnswererId,
    ),
    index("teams_trainings_organization_id_policy_hash_idx").on(t.organizationId, t.policyHash),
    index("teams_trainings_organization_id_situation_id_idx").on(t.organizationId, t.situationId),
  ],
);
export type TeamsTraining = typeof teamsTrainings.$inferSelect;

export const teamsEditions = pgTable(
  "teams_editions",
  {
    /** Another language changed and this one hasn't followed. Null: they say the same. */
    behindSince: timestamp("behind_since", { precision: 3 }),
    chapterIds: uuid("chapter_ids").array().notNull().default([]),
    /**
     * A plain id. Whether this company may name that course is checked when it's written and again whenever a
     * lesson opens.
     */
    courseId: uuid("course_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    language: varchar({ length: 10 }).notNull(),
    organizationId: uuid("organization_id").notNull(),
    /** Since they last changed. Nobody says yes to a course before all of them. */
    readLessonIds: uuid("read_lesson_ids").array().notNull().default([]),
    readyAt: timestamp("ready_at", { precision: 3 }),
    trainingId: uuid("training_id").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_editions_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.trainingId],
      foreignColumns: [teamsTrainings.organizationId, teamsTrainings.id],
      name: "teams_editions_organization_id_training_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("teams_editions_course_id_idx").on(t.courseId),
    index("teams_editions_organization_id_training_id_idx").on(t.organizationId, t.trainingId),
    uniqueIndex("teams_editions_training_id_language_key").on(t.trainingId, t.language),
  ],
);
export type TeamsEdition = typeof teamsEditions.$inferSelect;

/** From a document, or from a law when the company changed our course. */
export const teamsPoints = pgTable(
  "teams_points",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** What the page said before it changed, until somebody says yes to the new words. */
    earlierWords: text("earlier_words"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The same thing read again keeps its key, so what somebody settled stays. */
    key: text().notNull(),
    /** A plain id. */
    lessonId: uuid("lesson_id"),
    organizationId: uuid("organization_id").notNull(),
    page: integer(),
    /**
     * Who left it out or said it's the company's, and why. With nobody, `why` is our reading's: the lesson's own
     * words that teach it, or what a lesson says instead of an open one.
     */
    settledById: uuid("settled_by_id"),
    situationId: uuid("situation_id"),
    /** The document's page, by its `Source`, and the number printed for people. Null for a law's. */
    sourceId: uuid("source_id"),
    state: teamsPointState()
      .default(sql`'open'`)
      .notNull(),
    /** The page's text when it was read. Another one opens the point again. */
    textHash: text("text_hash").notNull(),
    trainingId: uuid("training_id").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    why: text(),
    words: text().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_points_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.settledById],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_points_organization_id_settled_by_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.situationId],
      foreignColumns: [teamsSituations.organizationId, teamsSituations.id],
      name: "teams_points_organization_id_situation_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.trainingId],
      foreignColumns: [teamsTrainings.organizationId, teamsTrainings.id],
      name: "teams_points_organization_id_training_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("teams_points_organization_id_settled_by_id_idx").on(t.organizationId, t.settledById),
    index("teams_points_organization_id_situation_id_idx").on(t.organizationId, t.situationId),
    index("teams_points_organization_id_training_id_idx").on(t.organizationId, t.trainingId),
    index("teams_points_source_id_idx").on(t.sourceId),
    uniqueIndex("teams_points_training_id_key_key").on(t.trainingId, t.key),
  ],
);
export type TeamsPoint = typeof teamsPoints.$inferSelect;

export const teamsPaths = pgTable(
  "teams_paths",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    rows: jsonb().notNull(),
    title: text().notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_paths_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("teams_paths_organization_id_id_key").on(t.organizationId, t.id),
    uniqueIndex("teams_paths_organization_id_title_key").on(t.organizationId, t.title),
  ],
);
export type TeamsPath = typeof teamsPaths.$inferSelect;

export const teamsAssignments = pgTable(
  "teams_assignments",
  {
    /** A class for this group alone, beside whatever else of the same law somebody in it has. */
    apart: boolean().default(false).notNull(),
    atTime: varchar("at_time", { length: 5 }),
    checkerId: uuid("checker_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** The day somebody last changed that, so the days count from it. Null: from the day it was given. */
    datedOn: date("dated_on", { mode: "date" }),
    /** So many days or months after each person's first day there, or one day for all (`dueOn`). None: no date. */
    dueInDays: integer("due_in_days"),
    dueInMonths: smallint("due_in_months"),
    dueOn: date("due_on", { mode: "date" }),
    /** Of a law's course, as often as the law asks today where the company is, but where it set its own. */
    everyMonths: smallint("every_months"),
    forEveryone: boolean("for_everyone").default(false).notNull(),
    givenById: uuid("given_by_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The company set `everyMonths` by itself, so no change of its law's dates moves it. */
    isRoundPicked: boolean("is_round_picked").default(false).notNull(),
    kind: teamsGivenKind().notNull(),
    language: varchar({ length: 10 }),
    /** Which of the people its law names they are, by the group's id on the law's card. */
    lawGroup: text("law_group"),
    /** The training's version its news brings people to. Whoever has it already isn't told. */
    newsVersion: integer("news_version"),
    organizationId: uuid("organization_id").notNull(),
    pathId: uuid("path_id"),
    showOne: boolean("show_one").default(false).notNull(),
    situationId: uuid("situation_id"),
    /** Nobody new gets it. What somebody started, they finish. */
    stoppedAt: timestamp("stopped_at", { precision: 3 }),
    trainingId: uuid("training_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    /** Also whoever joins later, the company or one of its groups. */
    whoeverJoins: boolean("whoever_joins").default(true).notNull(),
    words: text(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId, t.checkerId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_assignments_organization_id_checker_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_assignments_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.givenById],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_assignments_organization_id_given_by_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.pathId],
      foreignColumns: [teamsPaths.organizationId, teamsPaths.id],
      name: "teams_assignments_organization_id_path_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.situationId],
      foreignColumns: [teamsSituations.organizationId, teamsSituations.id],
      name: "teams_assignments_organization_id_situation_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.trainingId],
      foreignColumns: [teamsTrainings.organizationId, teamsTrainings.id],
      name: "teams_assignments_organization_id_training_id_fkey",
    }).onUpdate("cascade"),
    index("teams_assignments_live_idx")
      .on(t.organizationId, t.createdAt)
      .where(sql`(stopped_at IS NULL)`),
    index("teams_assignments_organization_id_checker_id_idx").on(t.organizationId, t.checkerId),
    index("teams_assignments_organization_id_given_by_id_idx").on(t.organizationId, t.givenById),
    uniqueIndex("teams_assignments_organization_id_id_key").on(t.organizationId, t.id),
    index("teams_assignments_organization_id_path_id_idx").on(t.organizationId, t.pathId),
    index("teams_assignments_organization_id_situation_id_idx").on(t.organizationId, t.situationId),
    index("teams_assignments_organization_id_training_id_idx").on(t.organizationId, t.trainingId),
    check(
      "teams_assignments_dates_check",
      sql`(num_nonnulls(due_on, due_in_days, due_in_months) <= 1)`,
    ),
    check(
      "teams_assignments_kind_check",
      sql`
CASE kind
    WHEN 'training'::"TeamsGivenKind" THEN (training_id IS NOT NULL)
    WHEN 'situation'::"TeamsGivenKind" THEN (situation_id IS NOT NULL)
    WHEN 'language'::"TeamsGivenKind" THEN (language IS NOT NULL)
    WHEN 'news'::"TeamsGivenKind" THEN ((training_id IS NOT NULL) AND (words IS NOT NULL) AND (news_version IS NOT NULL))
    ELSE (words IS NOT NULL)
END`,
    ),
  ],
);
export type TeamsAssignment = typeof teamsAssignments.$inferSelect;

/** A check asks for exactly one group or one person. */
export const teamsAssignmentTargets = pgTable(
  "teams_assignment_targets",
  {
    assignmentId: uuid("assignment_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    groupId: uuid("group_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    personId: uuid("person_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId, t.assignmentId],
      foreignColumns: [teamsAssignments.organizationId, teamsAssignments.id],
      name: "teams_assignment_targets_organization_id_assignment_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_assignment_targets_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.groupId],
      foreignColumns: [teamsGroups.organizationId, teamsGroups.id],
      name: "teams_assignment_targets_organization_id_group_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.personId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_assignment_targets_organization_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("teams_assignment_targets_assignment_id_group_id_key").on(
      t.assignmentId,
      t.groupId,
    ),
    uniqueIndex("teams_assignment_targets_assignment_id_person_id_key").on(
      t.assignmentId,
      t.personId,
    ),
    index("teams_assignment_targets_organization_id_assignment_id_idx").on(
      t.organizationId,
      t.assignmentId,
    ),
    index("teams_assignment_targets_organization_id_group_id_idx").on(t.organizationId, t.groupId),
    index("teams_assignment_targets_organization_id_person_id_idx").on(
      t.organizationId,
      t.personId,
    ),
    check("teams_assignment_targets_one_check", sql`(num_nonnulls(group_id, person_id) = 1)`),
  ],
);
export type TeamsAssignmentTarget = typeof teamsAssignmentTargets.$inferSelect;

/**
 * One person, one round. All the company knows about how it's going is here, in whole days: which lesson
 * they're in, their answers and their tries are in `TeamsOwnPart`.
 */
export const teamsWorks = pgTable(
  "teams_works",
  {
    assignmentId: uuid("assignment_id").notNull(),
    confirmedById: uuid("confirmed_by_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** The day its last part happened. Written by `finishWork`, and by `correctProof` when somebody typed it wrong. */
    doneOn: date("done_on", { mode: "date" }),
    /** It moves by the days they were away. */
    dueOn: date("due_on", { mode: "date" }),
    excusedUntil: date("excused_until", { mode: "date" }),
    excusedWhy: text("excused_why"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** The company chose this day or took it away, so no change of a law's dates moves it. */
    isDayPicked: boolean("is_day_picked").default(false).notNull(),
    /** The assignment's kind, here so that only one course or practice is open for each person whoever gave it. */
    /** What they do there, where a law wants it on their record. As whoever recorded the class said it. */
    jobTitle: text("job_title"),
    kind: teamsGivenKind().notNull(),
    language: varchar({ length: 10 }),
    /** Its assignment's group when that's apart, so somebody in two groups has one open for each. */
    lawGroup: text("law_group"),
    organizationId: uuid("organization_id").notNull(),
    personId: uuid("person_id").notNull(),
    /** The same for everybody: of the course, or of the class where that's all there is. Never how long this person took. */
    plannedMinutes: integer("planned_minutes"),
    /** The day they practiced. How it went isn't here. */
    practicedOn: date("practiced_on", { mode: "date" }),
    /** The day `finishWork` heard of it, later than `doneOn` when a paper came in afterwards. Payroll counts by it. */
    recordedOn: date("recorded_on", { mode: "date" }),
    /** Only for a check: the company never sees how many tries. */
    result: teamsResult(),
    round: smallint().default(1).notNull(),
    /** The policy, with its words' hash, and the sheet a law wants signed by hand, with its photo. */
    signature: jsonb(),
    situationId: uuid("situation_id"),
    /** The day of their first answer or second screen, never of a peek. */
    startedOn: date("started_on", { mode: "date" }),
    taughtAt: text("taught_at"),
    taughtBy: text("taught_by"),
    /** The part taught in person. `taughtBy` is a name, never an id. */
    taughtOn: date("taught_on", { mode: "date" }),
    /** What lets `taughtBy` teach it, where a law wants it on the certificate. */
    taughtQualification: text("taught_qualification"),
    /** When a message told them of it, or they came in and found it there. Null: nobody has yet (`giveMissing`). */
    toldAt: timestamp("told_at", { precision: 3 }).defaultNow().$defaultFn(appNow),
    trainingId: uuid("training_id"),
    /** Fixed at the start, with the language: they finish the one they started. */
    trainingVersion: integer("training_version"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId, t.assignmentId],
      foreignColumns: [teamsAssignments.organizationId, teamsAssignments.id],
      name: "teams_works_organization_id_assignment_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.confirmedById],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_works_organization_id_confirmed_by_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_works_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.personId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_works_organization_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.situationId],
      foreignColumns: [teamsSituations.organizationId, teamsSituations.id],
      name: "teams_works_organization_id_situation_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.trainingId],
      foreignColumns: [teamsTrainings.organizationId, teamsTrainings.id],
      name: "teams_works_organization_id_training_id_fkey",
    }).onUpdate("cascade"),
    uniqueIndex("teams_works_assignment_id_person_id_round_key").on(
      t.assignmentId,
      t.personId,
      t.round,
    ),
    uniqueIndex("teams_works_open_situation_key")
      .on(t.personId, t.situationId)
      .where(sql`((done_on IS NULL) AND (kind = 'situation'::"TeamsGivenKind"))`),
    uniqueIndex("teams_works_open_training_key")
      .on(t.personId, t.trainingId, sql`coalesce(law_group, '')`)
      .where(sql`((done_on IS NULL) AND (kind = 'training'::"TeamsGivenKind"))`),
    index("teams_works_organization_id_assignment_id_idx").on(t.organizationId, t.assignmentId),
    index("teams_works_organization_id_confirmed_by_id_idx").on(t.organizationId, t.confirmedById),
    index("teams_works_organization_id_done_on_idx").on(t.organizationId, t.doneOn),
    index("teams_works_organization_id_person_id_done_on_idx").on(
      t.organizationId,
      t.personId,
      t.doneOn,
    ),
    index("teams_works_organization_id_situation_id_idx").on(t.organizationId, t.situationId),
    index("teams_works_organization_id_training_id_done_on_idx").on(
      t.organizationId,
      t.trainingId,
      t.doneOn,
    ),
    check(
      "teams_works_kind_check",
      sql`
CASE kind
    WHEN 'training'::"TeamsGivenKind" THEN (training_id IS NOT NULL)
    WHEN 'news'::"TeamsGivenKind" THEN (training_id IS NOT NULL)
    WHEN 'situation'::"TeamsGivenKind" THEN (situation_id IS NOT NULL)
    ELSE true
END`,
    ),
  ],
);
export type TeamsWork = typeof teamsWorks.$inferSelect;

/**
 * That somebody was trained, as it was that day. A trigger refuses every change, and a deletion before
 * `keepUntil`. It names people by what they were called and points at nothing that can go: every id is plain
 * but the row it corrects.
 */
export const teamsProofs = pgTable(
  "teams_proofs",
  {
    cardHash: text("card_hash"),
    /** The hash is of what the card said, whose words are in `TeamsText`. */
    cardId: text("card_id"),
    /** Printed on the certificate. Its page says it's real, for as long as the record is kept. */
    code: text().notNull(),
    confirmedBy: text("confirmed_by"),
    correctsId: uuid("corrects_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    doneOn: date("done_on", { mode: "date" }).notNull(),
    fileName: text("file_name"),
    /** In our private storage. */
    fileUrl: text("file_url"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    importId: uuid("import_id"),
    /** `validUntil` is the day on the paper, so no correction moves it. False: worked out from `doneOn`. */
    isEndGiven: boolean("is_end_given").default(false).notNull(),
    /**
     * The last day a law might want it kept, as far as we knew the day it was made. Null: none that we knew.
     * It's never deleted before it, and whoever deletes one after somebody left has the law's card asked again, as it
     * and the company are that day.
     */
    keepUntil: date("keep_until", { mode: "date" }),
    jobTitle: text("job_title"),
    language: varchar({ length: 10 }),
    lawFields: jsonb("law_fields"),
    /** Of the people its law names, the ones this class was for. Null: for all it asks of them. */
    lawGroup: text("law_group"),
    /** Whether the time a law fixes was reached. Null when none does. */
    minimumMet: boolean("minimum_met"),
    organizationId: uuid("organization_id").notNull(),
    personId: uuid("person_id").notNull(),
    personName: text("person_name").notNull(),
    personNumber: text("person_number"),
    plannedMinutes: integer("planned_minutes"),
    result: teamsResult(),
    signature: jsonb(),
    /** Google, Apple or a code by email. Null: not recorded. */
    signedInWith: text("signed_in_with"),
    source: teamsProofSource().notNull(),
    startedOn: date("started_on", { mode: "date" }),
    taughtAt: text("taught_at"),
    taughtBy: text("taught_by"),
    taughtOn: date("taught_on", { mode: "date" }),
    taughtQualification: text("taught_qualification"),
    textHashes: text("text_hashes").array().notNull().default([]),
    title: text().notNull(),
    trainingId: uuid("training_id"),
    trainingVersion: integer("training_version"),
    validUntil: date("valid_until", { mode: "date" }),
    why: text(),
    /** The course opens with a practice, and practice was off, so it wasn't part of it. */
    withoutPractice: boolean("without_practice").default(false).notNull(),
    workId: uuid("work_id"),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId, t.correctsId],
      foreignColumns: [t.organizationId, t.id],
      name: "teams_proofs_organization_id_corrects_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_proofs_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("teams_proofs_code_key").on(t.code),
    index("teams_proofs_organization_id_card_id_idx").on(t.organizationId, t.cardId),
    index("teams_proofs_organization_id_corrects_id_idx").on(t.organizationId, t.correctsId),
    uniqueIndex("teams_proofs_organization_id_id_key").on(t.organizationId, t.id),
    index("teams_proofs_organization_id_import_id_idx").on(t.organizationId, t.importId),
    index("teams_proofs_organization_id_person_id_idx").on(t.organizationId, t.personId),
    index("teams_proofs_organization_id_training_id_done_on_idx").on(
      t.organizationId,
      t.trainingId,
      t.doneOn,
    ),
    uniqueIndex("teams_proofs_work_key")
      .on(t.workId)
      .where(sql`(corrects_id IS NULL)`),
  ],
);
export type TeamsProof = typeof teamsProofs.$inferSelect;

/** Once for each hash, for as long as a proof or a policy names it. */
export const teamsTexts = pgTable(
  "teams_texts",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    hash: text().notNull(),
    kind: teamsTextKind().notNull(),
    language: varchar({ length: 10 }).notNull(),
    organizationId: uuid("organization_id").notNull(),
    title: text(),
    words: text().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.hash], name: "teams_texts_pkey" }),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_texts_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
export type TeamsText = typeof teamsTexts.$inferSelect;

export const teamsNotes = pgTable(
  "teams_notes",
  {
    answer: text(),
    answerBy: date("answer_by", { mode: "date" }),
    answerSeenAt: timestamp("answer_seen_at", { precision: 3 }),
    answeredAt: timestamp("answered_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Always kept, or the answer couldn't reach them. The company sees it only with `showsName`. */
    fromId: uuid("from_id").notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: teamsNoteKind().notNull(),
    /** Plain ids. */
    lessonId: uuid("lesson_id"),
    organizationId: uuid("organization_id").notNull(),
    photoUrl: text("photo_url"),
    showsName: boolean("shows_name").default(true).notNull(),
    stepId: uuid("step_id"),
    /** As the person was told before sending it. */
    toId: uuid("to_id"),
    trainingId: uuid("training_id"),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    words: text().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_notes_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.fromId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_notes_organization_id_from_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.toId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_notes_organization_id_to_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.trainingId],
      foreignColumns: [teamsTrainings.organizationId, teamsTrainings.id],
      name: "teams_notes_organization_id_training_id_fkey",
    }).onUpdate("cascade"),
    index("teams_notes_organization_id_answered_at_created_at_idx").on(
      t.organizationId,
      t.answeredAt,
      t.createdAt,
    ),
    index("teams_notes_organization_id_from_id_idx").on(t.organizationId, t.fromId),
    index("teams_notes_organization_id_to_id_idx").on(t.organizationId, t.toId),
    index("teams_notes_organization_id_training_id_idx").on(t.organizationId, t.trainingId),
  ],
);
export type TeamsNote = typeof teamsNotes.$inferSelect;

/** Lessons are a `ContentFix`; this is what goes besides them. It waits for a person's yes. */
export const teamsProposals = pgTable(
  "teams_proposals",
  {
    appliedParts: integer("applied_parts").default(0).notNull(),
    askedById: uuid("asked_by_id").notNull(),
    batchId: uuid("batch_id"),
    clientId: text("client_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    decidedAt: timestamp("decided_at", { precision: 3 }),
    decidedById: uuid("decided_by_id"),
    /** What whoever decided was shown. Another one means it changed since, and the yes doesn't hold. */
    digest: text(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: teamsProposalKind().notNull(),
    /** A yes waits for all of its lessons and its practice. */
    openedIds: uuid("opened_ids").array().notNull().default([]),
    organizationId: uuid("organization_id").notNull(),
    /** It names groups and never a person. */
    payload: jsonb().notNull(),
    requestKey: text("request_key").notNull(),
    state: teamsProposalState().default("waiting").notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    why: text(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_proposals_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("teams_proposals_batch_id_idx").on(t.batchId),
    uniqueIndex("teams_proposals_organization_id_request_key_key").on(
      t.organizationId,
      t.requestKey,
    ),
    index("teams_proposals_organization_id_state_created_at_idx").on(
      t.organizationId,
      t.state,
      t.createdAt,
    ),
  ],
);
export type TeamsProposal = typeof teamsProposals.$inferSelect;

export const teamsSituations = pgTable(
  "teams_situations",
  {
    channels: practiceChannel().array().notNull().default([]),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** The page as somebody is writing it, which takes the other's place once it passes its test. */
    editedPage: jsonb("edited_page"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    isOpen: boolean("is_open").default(false).notNull(),
    language: varchar({ length: 10 }).notNull(),
    organizationId: uuid("organization_id").notNull(),
    /**
     * Whoever practices is shown only what they may know before it starts. Once it's ready, it's the one that
     * passed its test, which people have.
     */
    page: jsonb().notNull(),
    readyId: text("ready_id"),
    state: teamsContentState().default("draft").notNull(),
    test: jsonb(),
    testedHash: text("tested_hash"),
    title: text().notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_situations_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("teams_situations_organization_id_id_key").on(t.organizationId, t.id),
    index("teams_situations_organization_id_state_idx").on(t.organizationId, t.state),
  ],
);
export type TeamsSituation = typeof teamsSituations.$inferSelect;

/**
 * A copy of the one practice somebody picked to show, which carries nothing that leads to their own. Taking
 * it back deletes it, and so do 30 days.
 */
export const teamsShownPractices = pgTable(
  "teams_shown_practices",
  {
    answer: text(),
    answerLine: integer("answer_line"),
    answerSeenAt: timestamp("answer_seen_at", { precision: 3 }),
    answeredAt: timestamp("answered_at", { precision: 3 }),
    /** The assignment that asked for it. Null when they showed it by themselves. */
    assignmentId: uuid("assignment_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    personId: uuid("person_id").notNull(),
    situationId: uuid("situation_id"),
    toId: uuid("to_id").notNull(),
    until: timestamp({ precision: 3 }).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    words: jsonb().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId, t.assignmentId],
      foreignColumns: [teamsAssignments.organizationId, teamsAssignments.id],
      name: "teams_shown_practices_organization_id_assignment_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_shown_practices_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.personId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_shown_practices_organization_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.situationId],
      foreignColumns: [teamsSituations.organizationId, teamsSituations.id],
      name: "teams_shown_practices_organization_id_situation_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.organizationId, t.toId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_shown_practices_organization_id_to_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("teams_shown_practices_organization_id_assignment_id_idx").on(
      t.organizationId,
      t.assignmentId,
    ),
    index("teams_shown_practices_organization_id_person_id_idx").on(t.organizationId, t.personId),
    index("teams_shown_practices_organization_id_situation_id_idx").on(
      t.organizationId,
      t.situationId,
    ),
    index("teams_shown_practices_organization_id_to_id_idx").on(t.organizationId, t.toId),
    index("teams_shown_practices_until_idx").on(t.until),
  ],
);
export type TeamsShownPractice = typeof teamsShownPractices.$inferSelect;

/**
 * How five people or more are doing, made on Mondays from what stays the same whoever is taken out. It holds
 * no count and no person.
 */
export const teamsTopics = pgTable(
  "teams_topics",
  {
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    groupId: uuid("group_id"),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    kind: teamsTopicsKind().notNull(),
    organizationId: uuid("organization_id").notNull(),
    topics: jsonb().notNull(),
    trainingId: uuid("training_id"),
    week: date({ mode: "date" }).notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_topics_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.groupId],
      foreignColumns: [teamsGroups.organizationId, teamsGroups.id],
      name: "teams_topics_organization_id_group_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.trainingId],
      foreignColumns: [teamsTrainings.organizationId, teamsTrainings.id],
      name: "teams_topics_organization_id_training_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("teams_topics_organization_id_training_id_idx").on(t.organizationId, t.trainingId),
    // Two empty sides are the same week, so a team or a course left out counts too.
    unique("teams_topics_week_key")
      .on(t.organizationId, t.groupId, t.trainingId, t.week, t.kind)
      .nullsNotDistinct(),
  ],
);
export type TeamsTopics = typeof teamsTopics.$inferSelect;

export const teamsMessages = pgTable(
  "teams_messages",
  {
    about: text().notNull(),
    /** Somebody pressed to have it leave now, whatever hours the person works. */
    atAnyHour: boolean("at_any_hour").notNull().default(false),
    /** Since when a run is sending it. One that stays like this was left by a run that stopped. */
    claimedAt: timestamp("claimed_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    day: date({ mode: "date" }).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Of the key it carried, so an old link still says whose it was once a newer one ended it. */
    inviteDigest: text("invite_digest"),
    /** `kind` is as core's senders name it, and `about` is what it's about, such as a work's id. */
    kind: text().notNull(),
    /** Inside the working hours of where the person is. */
    notBefore: timestamp("not_before", { precision: 3 }).notNull(),
    organizationId: uuid("organization_id").notNull(),
    personId: uuid("person_id").notNull(),
    /** The first time the mail service refused it. */
    refusedAt: timestamp("refused_at", { precision: 3 }),
    /** When the mail service took it. */
    sentAt: timestamp("sent_at", { precision: 3 }),
    /** How many runs in a row may have sent it, and never said. */
    unsureTries: smallint("unsure_tries").notNull().default(0),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
    /** What somebody wrote themselves. Null: the message's own words, in the person's language, when it leaves. */
    words: text(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_messages_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.personId],
      foreignColumns: [teamsPeople.organizationId, teamsPeople.id],
      name: "teams_messages_organization_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("teams_messages_invite_digest_key").on(t.inviteDigest),
    index("teams_messages_organization_id_person_id_idx").on(t.organizationId, t.personId),
    index("teams_messages_owed_idx")
      .on(t.notBefore)
      .where(sql`(sent_at IS NULL)`),
    uniqueIndex("teams_messages_person_id_kind_about_day_key").on(
      t.personId,
      t.kind,
      t.about,
      t.day,
    ),
  ],
);
export type TeamsMessage = typeof teamsMessages.$inferSelect;

/** A trigger refuses every change and deletion. */
export const teamsHistories = pgTable(
  "teams_history",
  {
    aboutId: uuid("about_id"),
    after: jsonb(),
    before: jsonb(),
    by: teamsHistoryBy().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    /** The person, or whose AI it was. Null for Zoonk. A plain id beside the name as it was. */
    personId: uuid("person_id"),
    personName: text("person_name"),
    toolName: text("tool_name"),
    what: text().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId],
      foreignColumns: [teamsCompanies.organizationId],
      name: "teams_history_organization_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("teams_history_organization_id_about_id_idx").on(t.organizationId, t.aboutId),
    index("teams_history_organization_id_created_at_idx").on(
      t.organizationId,
      t.createdAt.desc().nullsFirst(),
    ),
  ],
);
export type TeamsHistory = typeof teamsHistories.$inferSelect;
