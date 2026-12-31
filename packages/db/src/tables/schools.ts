import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  doublePrecision,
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
import { organizations, users } from "./accounts";
import { appNow } from "./column-types";
import {
  absenceState,
  answerVerdict,
  answerVia,
  assignmentKind,
  attendanceMeaning,
  buddyKind,
  cefrLevel,
  classSessionState,
  contactChannel,
  contentStage,
  curriculumTextUse,
  deliveryState,
  enrollmentKind,
  masteryState,
  personNoteArea,
  receiptOutcome,
  resultTallyAbout,
  schoolAction,
  schoolImportState,
  schoolKeyKind,
  schoolKind,
  schoolReach,
  schoolSessionKind,
  schoolYearState,
  workState,
} from "./enums";

/** One of the official lists of schools, loaded by staff. */
export const officialSchools = pgTable.withRLS(
  "official_schools",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    /** Who publishes the list, such as a ministry. */
    authority: text().notNull(),
    number: text().notNull(),
    name: text().notNull(),
    searchName: text("search_name").notNull(),
    /** ISO 3166, a country or a region. */
    place: varchar({ length: 6 }).notNull(),
    town: text(),
    stages: text().array().notNull().default([]),
    isPublic: boolean("is_public"),
    email: text(),
    phone: text(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    uniqueIndex("official_schools_authority_number_key").on(t.authority, t.number),
    index("official_schools_search_name_idx").using("gin", t.searchName.op("gin_trgm_ops")),
  ],
);
export type OfficialSchool = typeof officialSchools.$inferSelect;

/**
 * One tenant. Its id is its organization's. A network is a town or a group, and lends its schools its
 * agreement and its plan.
 */
export const schools = pgTable.withRLS(
  "schools",
  {
    id: uuid().primaryKey(),
    kind: schoolKind().default("school").notNull(),
    parentId: uuid("parent_id"),
    name: text().notNull(),
    crestUrl: text("crest_url"),
    /** `#rrggbb`. */
    color: varchar({ length: 7 }),
    /** ISO 3166, a country or a region. */
    place: varchar({ length: 6 }).notNull(),
    /** As its people write it: "Alder, OR". */
    town: text(),
    officialSchoolId: uuid("official_school_id"),
    officialNumber: text("official_number"),
    timeZone: text("time_zone").notNull(),
    settings: jsonb().default({}).notNull(),
    /** When our team confirmed who answers for its records. A network's covers its schools. */
    confirmedAt: timestamp("confirmed_at", { precision: 3 }),
    /** When our team let a teacher alone bring their own students in. Null again once that was stopped. */
    admitsStudentsAt: timestamp("admits_students_at", { precision: 3 }),
    /** The last account that said it works here while nobody was in to answer, so our team does. */
    joinAskedAt: timestamp("join_asked_at", { precision: 3 }),
    joinAskedById: uuid("join_asked_by_id"),
    /** When it was given days to pick a plan after leaving a town. A school gets them once. */
    daysAfterTownAt: timestamp("days_after_town_at", { precision: 3 }),
    /** Invitations it emailed before our team knew who answers for it. */
    invitesEmailed: integer("invites_emailed").default(0).notNull(),
    /** Counts by month for our Admin, which never reads the records they count. */
    monthlyUse: jsonb("monthly_use").default([]).notNull(),
    /** Since when a trial has no AI left, and until when. */
    aiStop: jsonb("ai_stop"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({ columns: [t.id], foreignColumns: [organizations.id], name: "schools_id_fkey" })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.officialSchoolId],
      foreignColumns: [officialSchools.id],
      name: "schools_official_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    foreignKey({ columns: [t.parentId], foreignColumns: [t.id], name: "schools_parent_id_fkey" })
      .onUpdate("cascade")
      .onDelete("set null"),
    // A school's students come in with its agreement, never this way.
    check("schools_admits_students_check", sql`((admits_students_at IS NULL) OR (kind = 'solo'))`),
    uniqueIndex("schools_confirmed_official_school_key")
      .on(t.officialSchoolId)
      .where(sql`(confirmed_at IS NOT NULL)`),
    index("schools_official_school_id_idx").on(t.officialSchoolId),
    index("schools_parent_id_idx").on(t.parentId),
  ],
);
export type School = typeof schools.$inferSelect;

/** Who answers for a school's records. The names stay when the person goes. */
export const schoolAgreements = pgTable.withRLS(
  "school_agreements",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    version: text().notNull(),
    acceptedAt: timestamp("accepted_at", { precision: 3 }).notNull(),
    acceptedById: uuid("accepted_by_id").notNull(),
    acceptedByName: text("accepted_by_name").notNull(),
    /** What they said they are there, such as the principal. */
    acceptedAs: text("accepted_as").notNull(),
    checkedAt: timestamp("checked_at", { precision: 3 }),
    refusedAt: timestamp("refused_at", { precision: 3 }),
    /** The staff account that checked it. */
    checkedById: uuid("checked_by_id"),
    checkNote: text("check_note"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_agreements_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    uniqueIndex("school_agreements_school_id_version_key").on(t.schoolId, t.version),
    index("school_agreements_waiting_idx")
      .on(t.createdAt)
      .where(sql`((checked_at IS NULL) AND (refused_at IS NULL))`),
  ],
);
export type SchoolAgreement = typeof schoolAgreements.$inferSelect;

/**
 * A teacher alone asks to let their own students in: where they teach, their address there, the colleague who answers
 * with them, and what they agreed to. One is open at a time, and what became of the others stays.
 */
export const schoolAdmissions = pgTable.withRLS(
  "school_admissions",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    /** The teacher, by their id in their own space. */
    askedById: uuid("asked_by_id").notNull(),
    /** Where they say they teach, from the official list. Null for one they typed. */
    officialSchoolId: uuid("official_school_id"),
    schoolName: text("school_name").notNull(),
    schoolTown: text("school_town"),
    /** Their own address at that school, set only once a code sent there came back right. */
    email: text(),
    colleagueName: text("colleague_name"),
    colleagueEmail: text("colleague_email"),
    /** The colleague's id in the teacher's space, once the teacher agreed and they were written to. */
    colleagueId: uuid("colleague_id"),
    version: text(),
    acceptedAt: timestamp("accepted_at", { precision: 3 }),
    acceptedByName: text("accepted_by_name"),
    /** Only the colleague's own link writes these two. */
    colleagueSaidYesAt: timestamp("colleague_said_yes_at", { precision: 3 }),
    colleagueSaidNoAt: timestamp("colleague_said_no_at", { precision: 3 }),
    /** Our team's answer. */
    approvedAt: timestamp("approved_at", { precision: 3 }),
    refusedAt: timestamp("refused_at", { precision: 3 }),
    /** It ended: our team stopped it, the colleague left, or the teacher named somebody else. */
    stoppedAt: timestamp("stopped_at", { precision: 3 }),
    /** The staff account that answered last. */
    checkedById: uuid("checked_by_id"),
    checkNote: text("check_note"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_admissions_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.officialSchoolId],
      foreignColumns: [officialSchools.id],
      name: "school_admissions_official_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("set null"),
    uniqueIndex("school_admissions_open_key")
      .on(t.schoolId)
      .where(
        sql`((colleague_said_no_at IS NULL) AND (refused_at IS NULL) AND (stopped_at IS NULL))`,
      ),
    index("school_admissions_school_id_idx").on(t.schoolId),
    check(
      "school_admissions_approved_check",
      sql`((approved_at IS NULL) OR ((email IS NOT NULL) AND (accepted_at IS NOT NULL) AND (colleague_said_yes_at IS NOT NULL) AND (colleague_said_no_at IS NULL) AND (refused_at IS NULL)))`,
    ),
  ],
);
export type SchoolAdmission = typeof schoolAdmissions.$inferSelect;

/** A Zoonk account to its person at a school. It goes with the account, and the person stays. */
export const schoolLogins = pgTable.withRLS(
  "school_logins",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    userId: uuid("user_id").notNull(),
    personId: uuid("person_id").notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_logins_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "school_logins_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: "school_logins_user_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("school_logins_person_id_idx").on(t.personId),
    index("school_logins_school_id_idx").on(t.schoolId),
    uniqueIndex("school_logins_user_id_school_id_key").on(t.userId, t.schoolId),
  ],
);
export type SchoolLogin = typeof schoolLogins.$inferSelect;

/**
 * Only digests: what opens is never stored. A picture key's digest includes its enrollment, since two
 * children may pick the same three.
 */
export const schoolKeys = pgTable.withRLS(
  "school_keys",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    kind: schoolKeyKind().notNull(),
    digest: text().notNull(),
    /** Whose class a class code opens. */
    classId: uuid("class_id"),
    /** Whose card or pictures. */
    enrollmentId: uuid("enrollment_id"),
    /** Whom an invitation is for, null for one anybody on the staff may take. For a reply, whose phone it is. */
    personId: uuid("person_id"),
    /** The roles an invitation gives, or the delivery a reply answers. */
    offers: jsonb(),
    /** The digest of the phone a message went to, which every message that may be answered from it shares. */
    phone: text(),
    /** Wrong tries on `triedOn`, by the school's clock. A class code counts its whole class's. */
    wrongTries: smallint("wrong_tries").default(0).notNull(),
    triedOn: date("tried_on", { mode: "date" }),
    stoppedAt: timestamp("stopped_at", { precision: 3 }),
    endsAt: timestamp("ends_at", { precision: 3 }),
    usedAt: timestamp("used_at", { precision: 3 }),
    /** When an invitation's email went. Null for one that was only printed, or whose email failed. */
    emailedAt: timestamp("emailed_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classId],
      foreignColumns: [schoolClasses.schoolId, schoolClasses.id],
      name: "school_keys_school_id_class_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.enrollmentId],
      foreignColumns: [enrollments.schoolId, enrollments.id],
      name: "school_keys_school_id_enrollment_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_keys_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "school_keys_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("school_keys_class_id_idx").on(t.classId),
    uniqueIndex("school_keys_digest_key").on(t.digest),
    index("school_keys_enrollment_id_idx").on(t.enrollmentId),
    uniqueIndex("school_keys_live_pictures_key")
      .on(t.enrollmentId)
      .where(sql`((kind = 'pictures'::"SchoolKeyKind") AND (stopped_at IS NULL))`),
    index("school_keys_person_id_idx").on(t.personId),
    index("school_keys_phone_idx").on(t.phone),
    uniqueIndex("school_keys_school_id_id_key").on(t.schoolId, t.id),
  ],
);
export type SchoolKey = typeof schoolKeys.$inferSelect;

/** One person a device has proven it is. A family's device has a row for each, under one digest. */
export const schoolSessions = pgTable.withRLS(
  "school_sessions",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    tokenDigest: text("token_digest").notNull(),
    kind: schoolSessionKind().notNull(),
    personId: uuid("person_id").notNull(),
    /** The key a student signed in with. */
    keyId: uuid("key_id"),
    /** The phone or address a family proved, so taking it out ends the session. */
    contactId: uuid("contact_id"),
    /** The same for a student who signed in with their own email. */
    emailId: uuid("email_id"),
    endsAt: timestamp("ends_at", { precision: 3 }).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.contactId],
      foreignColumns: [contacts.schoolId, contacts.id],
      name: "school_sessions_school_id_contact_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.emailId],
      foreignColumns: [studentEmails.schoolId, studentEmails.id],
      name: "school_sessions_school_id_email_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_sessions_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.keyId],
      foreignColumns: [schoolKeys.schoolId, schoolKeys.id],
      name: "school_sessions_school_id_key_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "school_sessions_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("school_sessions_contact_id_idx").on(t.contactId),
    index("school_sessions_email_id_idx").on(t.emailId),
    index("school_sessions_ends_at_idx").on(t.endsAt),
    index("school_sessions_key_id_idx").on(t.keyId),
    index("school_sessions_person_id_idx").on(t.personId),
    uniqueIndex("school_sessions_student_key")
      .on(t.tokenDigest)
      .where(sql`(kind = 'student'::"SchoolSessionKind")`),
    uniqueIndex("school_sessions_token_digest_school_id_person_id_key").on(
      t.tokenDigest,
      t.schoolId,
      t.personId,
    ),
  ],
);
export type SchoolSession = typeof schoolSessions.$inferSelect;

/** Work a change owes, written with it and deleted by the work. What a sweep reads. */
export const schoolDues = pgTable.withRLS(
  "school_dues",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    kind: text().notNull(),
    rowId: uuid("row_id").notNull(),
    /** A sweep that takes it moves this forward, so work that dies is taken again. */
    dueAt: timestamp("due_at", { precision: 3 }).notNull(),
    /** When a deletion passed its last check. From then on no hold is taken for what it deletes. */
    begunAt: timestamp("begun_at", { precision: 3 }),
    tries: smallint().default(0).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_dues_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    index("school_dues_due_at_idx").on(t.dueAt),
    uniqueIndex("school_dues_school_id_kind_row_id_key").on(t.schoolId, t.kind, t.rowId),
  ],
);
export type SchoolDue = typeof schoolDues.$inferSelect;

/** Everyone a school knows. A student is only this: no account, so nothing outside the school has them. */
export const schoolPeople = pgTable.withRLS(
  "school_people",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    givenName: text("given_name").notNull(),
    familyName: text("family_name"),
    /** What they're called, when it isn't their given name. */
    calledName: text("called_name"),
    searchName: text("search_name").notNull(),
    birthDate: date("birth_date", { mode: "date" }),
    languages: text().array().notNull().default([]),
    photoUrl: text("photo_url"),
    /** A student's own, which no screen shows anybody else. Null until they pick one. */
    buddyKind: buddyKind("buddy_kind"),
    /** Null for the buddy's own name, which each language says its way. */
    buddyName: varchar("buddy_name", { length: 24 }),
    /** A student's own choice to have lessons signed, which nobody else is shown. */
    wantsSigning: boolean("wants_signing").default(false).notNull(),
    /** Sealed. */
    officialNumbers: text("official_numbers"),
    /** Where a student lives, sealed. Read with the family's contacts and never on a phone app. */
    homeAddress: text("home_address"),
    /** Finds the same number again without opening any. */
    officialNumberDigest: text("official_number_digest"),
    /** The row they turned out to be. Emptying it undoes the merge. */
    mergedIntoId: uuid("merged_into_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_people_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.mergedIntoId],
      foreignColumns: [t.schoolId, t.id],
      name: "school_people_school_id_merged_into_id_fkey",
    }).onUpdate("cascade"),
    index("school_people_merged_into_id_idx").on(t.mergedIntoId),
    uniqueIndex("school_people_school_id_id_key").on(t.schoolId, t.id),
    uniqueIndex("school_people_school_id_official_number_digest_key").on(
      t.schoolId,
      t.officialNumberDigest,
    ),
    index("school_people_school_id_search_name_idx").on(t.schoolId, t.searchName),
  ],
);
export type SchoolPerson = typeof schoolPeople.$inferSelect;

/** What an adult is, for what, from when to when. A co-teacher and a substitute are rows too. */
export const schoolRoles = pgTable.withRLS(
  "school_roles",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    /** A ready-made role of the place, or one the school made. */
    role: text().notNull(),
    reach: schoolReach().notNull(),
    classId: uuid("class_id"),
    classSubjectId: uuid("class_subject_id"),
    studentId: uuid("student_id"),
    startsAt: timestamp("starts_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    endsAt: timestamp("ends_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classId],
      foreignColumns: [schoolClasses.schoolId, schoolClasses.id],
      name: "school_roles_school_id_class_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.classSubjectId],
      foreignColumns: [classSubjects.schoolId, classSubjects.id],
      name: "school_roles_school_id_class_subject_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "school_roles_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.studentId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "school_roles_school_id_student_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("school_roles_class_id_idx").on(t.classId),
    index("school_roles_class_subject_id_idx").on(t.classSubjectId),
    // `NULLS NOT DISTINCT`, which Drizzle can't say: its migration does.
    uniqueIndex("school_roles_open_key")
      .on(t.personId, t.role, t.reach, t.classId, t.classSubjectId, t.studentId)
      .where(sql`(ends_at IS NULL)`),
    index("school_roles_person_id_idx").on(t.personId),
    index("school_roles_school_id_role_idx").on(t.schoolId, t.role),
    index("school_roles_student_id_idx").on(t.studentId),
  ],
);
export type SchoolRole = typeof schoolRoles.$inferSelect;

/** What one adult may do for one child. Read again each time a message goes out or a link opens. */
export const guardians = pgTable.withRLS(
  "guardians",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    childId: uuid("child_id").notNull(),
    adultId: uuid("adult_id").notNull(),
    relation: text().notNull(),
    maySee: boolean("may_see").default(false).notNull(),
    mayPickUp: boolean("may_pick_up").default(false).notNull(),
    getsMessages: boolean("gets_messages").default(false).notNull(),
    /** What a family asked to change, waiting for the office. */
    asked: jsonb(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.adultId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "guardians_school_id_adult_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.childId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "guardians_school_id_child_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("guardians_adult_id_idx").on(t.adultId),
    index("guardians_asked_idx")
      .on(t.schoolId)
      .where(sql`(asked IS NOT NULL)`),
    uniqueIndex("guardians_child_id_adult_id_key").on(t.childId, t.adultId),
  ],
);
export type Guardian = typeof guardians.$inferSelect;

export const contacts = pgTable.withRLS(
  "contacts",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    channel: contactChannel().notNull(),
    /** Normalized: an address in lowercase, a phone in E.164. */
    address: text().notNull(),
    language: varchar({ length: 10 }),
    verifiedAt: timestamp("verified_at", { precision: 3 }),
    /** Their yes to messages here, with its proof. */
    agreedAt: timestamp("agreed_at", { precision: 3 }),
    agreedHow: jsonb("agreed_how"),
    stoppedAt: timestamp("stopped_at", { precision: 3 }),
    /** What we sent came back: there's nobody there. Emptied when someone writes the address again. */
    returnedAt: timestamp("returned_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "contacts_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("contacts_address_school_id_idx").on(t.address, t.schoolId),
    uniqueIndex("contacts_person_id_channel_address_key").on(t.personId, t.channel, t.address),
    uniqueIndex("contacts_school_id_id_key").on(t.schoolId, t.id),
  ],
);
export type Contact = typeof contacts.$inferSelect;

/**
 * An email the school wrote as a student's own, which lets them in. Never in `contacts`, where a row may be a
 * family's: nothing that writes to families or opens their page reads this one.
 */
export const studentEmails = pgTable.withRLS(
  "student_emails",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    /** In lowercase. One student's at each school, so it never opens two. */
    address: text().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "student_emails_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("student_emails_address_school_id_key").on(t.address, t.schoolId),
    index("student_emails_person_id_idx").on(t.personId),
    uniqueIndex("student_emails_school_id_id_key").on(t.schoolId, t.id),
  ],
);
export type StudentEmail = typeof studentEmails.$inferSelect;

export const studentCourses = pgTable.withRLS(
  "student_courses",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    courseId: uuid("course_id").notNull(),
    chapterId: uuid("chapter_id"),
    level: cefrLevel(),
    check: jsonb(),
    movedById: uuid("moved_by_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "student_courses_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("student_courses_person_id_course_id_key").on(t.personId, t.courseId),
  ],
);
export type StudentCourse = typeof studentCourses.$inferSelect;

export const studentWords = pgTable.withRLS(
  "student_words",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    wordId: uuid("word_id").notNull(),
    text: text().notNull(),
    language: varchar({ length: 10 }).notNull(),
    learnedAt: timestamp("learned_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    stage: smallint().default(0).notNull(),
    dueOn: date("due_on", { mode: "date" }),
    recalledOn: date("recalled_on", { mode: "date" }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "student_words_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("student_words_person_id_word_id_key").on(t.personId, t.wordId),
    index("student_words_person_id_language_due_on_idx").on(t.personId, t.language, t.dueOn),
  ],
);
export type StudentWord = typeof studentWords.$inferSelect;

/** Today's answer for one purpose. The earlier ones are in the history. */
export const schoolConsents = pgTable.withRLS(
  "school_consents",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    purpose: text().notNull(),
    answer: boolean().notNull(),
    answeredAt: timestamp("answered_at", { precision: 3 }).notNull(),
    /** The adult's id and name then. */
    answeredById: uuid("answered_by_id"),
    answeredBy: text("answered_by").notNull(),
    /** The notice they read, and how they answered. */
    proof: jsonb().notNull(),
    withdrawnAt: timestamp("withdrawn_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "school_consents_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("school_consents_person_id_purpose_key").on(t.personId, t.purpose),
  ],
);
export type SchoolConsent = typeof schoolConsents.$inferSelect;

export const personNotes = pgTable.withRLS(
  "person_notes",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    area: personNoteArea().notNull(),
    /** One of the school's own choices, such as an allergy or something good. */
    kind: text().notNull(),
    /** Sealed. */
    words: text(),
    /**
     * Everyone with this child must know it: an allergy, a medicine to give in an emergency. It's read with
     * their name, by any of the staff who have them that day.
     */
    isAlert: boolean("is_alert").default(false).notNull(),
    /** Their family may read it too. Whoever writes it says so. */
    familySees: boolean("family_sees").default(false).notNull(),
    happenedOn: date("happened_on", { mode: "date" }).notNull(),
    writtenById: uuid("written_by_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "person_notes_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("person_notes_alerts_idx")
      .on(t.personId)
      .where(sql`is_alert`),
    index("person_notes_person_id_happened_on_idx").on(t.personId, t.happenedOn),
    check(
      "person_notes_alert_is_health",
      sql`((NOT is_alert) OR (area = 'health'::"PersonNoteArea"))`,
    ),
  ],
);
export type PersonNote = typeof personNotes.$inferSelect;

/** Records nobody may delete yet, for a court case or an open dispute. No person is the whole school. */
export const recordHolds = pgTable.withRLS(
  "record_holds",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id"),
    why: text().notNull(),
    /** Who needs them kept, such as a court or a lawyer. */
    askedBy: text("asked_by").notNull(),
    /** The last day it holds. */
    until: date({ mode: "date" }).notNull(),
    madeById: uuid("made_by_id"),
    endedAt: timestamp("ended_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "record_holds_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "record_holds_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    index("record_holds_person_id_idx").on(t.personId),
    index("record_holds_school_id_until_idx").on(t.schoolId, t.until),
  ],
);
export type RecordHold = typeof recordHolds.$inferSelect;

/** A file on its way in. Gone 30 days after it's saved, and undoing it goes with it. */
export const schoolImports = pgTable.withRLS(
  "school_imports",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    state: schoolImportState().default("reading").notNull(),
    fileName: text("file_name").notNull(),
    /** Sealed: its columns, its rows and what we doubt. */
    content: text().notNull(),
    /** The ids it made. */
    made: jsonb(),
    startedById: uuid("started_by_id"),
    savedAt: timestamp("saved_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_imports_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    index("school_imports_school_id_created_at_idx").on(t.schoolId, t.createdAt),
  ],
);
export type SchoolImport = typeof schoolImports.$inferSelect;

/**
 * `rules` is its own copy of the place's rules with the school's changes, so an old mark is never
 * worked out again by a newer rule.
 */
export const schoolYears = pgTable.withRLS(
  "school_years",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    name: text().notNull(),
    startsOn: date("starts_on", { mode: "date" }).notNull(),
    endsOn: date("ends_on", { mode: "date" }).notNull(),
    state: schoolYearState().default("draft").notNull(),
    rules: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_years_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    uniqueIndex("school_years_school_id_id_key").on(t.schoolId, t.id),
    uniqueIndex("school_years_school_id_name_key").on(t.schoolId, t.name),
  ],
);
export type SchoolYear = typeof schoolYears.$inferSelect;

export const schoolClasses = pgTable.withRLS(
  "school_classes",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    yearId: uuid("year_id").notNull(),
    name: text().notNull(),
    gradeKeys: text("grade_keys").array().notNull().default([]),
    shift: text(),
    /** What it has: a projector, tablets, one phone, only a board. */
    room: jsonb().default({}).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.yearId],
      foreignColumns: [schoolYears.schoolId, schoolYears.id],
      name: "school_classes_school_id_year_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    uniqueIndex("school_classes_school_id_id_key").on(t.schoolId, t.id),
    uniqueIndex("school_classes_year_id_name_key").on(t.yearId, t.name),
  ],
);
export type SchoolClass = typeof schoolClasses.$inferSelect;

export const classSubjects = pgTable.withRLS(
  "class_subjects",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    classId: uuid("class_id").notNull(),
    subjectKey: text("subject_key").notNull(),
    /** When it meets, by day of the cycle. */
    meets: jsonb().default([]).notNull(),
    /** Its curriculum and course for each grade in the class. */
    grades: jsonb().default([]).notNull(),
    /** A student may open lessons the class hasn't reached. */
    mayGoAhead: boolean("may_go_ahead").default(false).notNull(),
    weekly: jsonb().default([]).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classId],
      foreignColumns: [schoolClasses.schoolId, schoolClasses.id],
      name: "class_subjects_school_id_class_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("class_subjects_class_id_subject_key_key").on(t.classId, t.subjectKey),
    uniqueIndex("class_subjects_school_id_class_id_id_key").on(t.schoolId, t.classId, t.id),
    uniqueIndex("class_subjects_school_id_id_key").on(t.schoolId, t.id),
  ],
);
export type ClassSubject = typeof classSubjects.$inferSelect;

/** A student in a class. `endsOn` is their last day, and a move is a new row. */
export const enrollments = pgTable.withRLS(
  "enrollments",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    classId: uuid("class_id").notNull(),
    gradeKey: text("grade_key").notNull(),
    /** Their number in the class, which their card and the sign-in tile show. */
    number: smallint(),
    kind: enrollmentKind().default("main").notNull(),
    startsOn: date("starts_on", { mode: "date" }).notNull(),
    endsOn: date("ends_on", { mode: "date" }),
    whyEnded: text("why_ended"),
    /** Results and attendance from their last school, with who said so. */
    brought: jsonb(),
    /** Who sits next to them and shows them around, when they join a class that already began. */
    besideId: uuid("beside_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classId, t.besideId],
      foreignColumns: [t.schoolId, t.classId, t.id],
      name: "enrollments_school_id_class_id_beside_id_fkey",
    }).onUpdate("cascade"),
    foreignKey({
      columns: [t.schoolId, t.classId],
      foreignColumns: [schoolClasses.schoolId, schoolClasses.id],
      name: "enrollments_school_id_class_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "enrollments_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("enrollments_beside_id_idx").on(t.besideId),
    index("enrollments_class_id_number_idx").on(t.classId, t.number),
    uniqueIndex("enrollments_open_main_key")
      .on(t.personId)
      .where(sql`((kind = 'main'::"EnrollmentKind") AND (ends_on IS NULL))`),
    uniqueIndex("enrollments_open_number_key")
      .on(t.classId, t.number)
      .where(sql`((number IS NOT NULL) AND (ends_on IS NULL))`),
    index("enrollments_person_id_idx").on(t.personId),
    uniqueIndex("enrollments_school_id_class_id_id_key").on(t.schoolId, t.classId, t.id),
    uniqueIndex("enrollments_school_id_class_id_id_person_id_key").on(
      t.schoolId,
      t.classId,
      t.id,
      t.personId,
    ),
    uniqueIndex("enrollments_school_id_id_key").on(t.schoolId, t.id),
  ],
);
export type Enrollment = typeof enrollments.$inferSelect;

/** One subject on one day: the plan, then the class diary. */
export const classSessions = pgTable.withRLS(
  "class_sessions",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    classSubjectId: uuid("class_subject_id").notNull(),
    day: date({ mode: "date" }).notNull(),
    /** From 1, in the day's order. */
    slot: smallint().default(1).notNull(),
    /** Null for the whole class. */
    gradeKey: text("grade_key"),
    state: classSessionState().default("planned").notNull(),
    /** What it's planned to teach, before anyone says it was. */
    itemIds: uuid("item_ids").array().notNull().default([]),
    /** The shared plan, whose version never changes. A plain id. Null while nobody has written one. */
    planId: uuid("plan_id"),
    /** The newest version whoever teaches it has answered: taken, or left. A plain id. */
    seenPlanId: uuid("seen_plan_id"),
    /** A plain id. Null for what only the diary says. */
    plannedById: uuid("planned_by_id"),
    /** The school's own copy, once someone edits it. */
    ownPlan: jsonb("own_plan"),
    taughtItemIds: uuid("taught_item_ids").array().notNull().default([]),
    note: text(),
    /** What the coordinator said about the plan. */
    review: jsonb(),
    /** While it's in the future, a teacher has the class open. */
    openUntil: timestamp("open_until", { precision: 3 }),
    /** What's on the board now. */
    board: jsonb(),
    /** Photos of what was on the board, for whoever was away. Private paths, on the whole class's row alone. */
    photoUrls: text("photo_urls").array().notNull().default([]),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classSubjectId],
      foreignColumns: [classSubjects.schoolId, classSubjects.id],
      name: "class_sessions_school_id_class_subject_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    // `NULLS NOT DISTINCT`, which Drizzle can't say: its migration does.
    uniqueIndex("class_sessions_place_key").on(t.classSubjectId, t.day, t.slot, t.gradeKey),
    index("class_sessions_school_id_day_idx").on(t.schoolId, t.day),
  ],
);
export type ClassSession = typeof classSessions.$inferSelect;

/**
 * What was given. `content` is its own frozen copy of any question, and the only change it ever takes is
 * a wrong key corrected.
 */
export const assignments = pgTable.withRLS(
  "assignments",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    classId: uuid("class_id").notNull(),
    classSubjectId: uuid("class_subject_id").notNull(),
    kind: assignmentKind().notNull(),
    title: text(),
    /** A plain id, and the version every student plays. */
    lessonId: uuid("lesson_id"),
    lessonVersion: integer("lesson_version"),
    content: jsonb(),
    /** Null for the class's next lesson, which the first student to open it makes. */
    givenById: uuid("given_by_id"),
    /** Whom it's for. Empty means the whole class. */
    enrollmentIds: uuid("enrollment_ids").array().notNull().default([]),
    /** The one grade it's for, in a class that may have several. Null for all of them. */
    gradeKey: text("grade_key"),
    opensAt: timestamp("opens_at", { precision: 3 }),
    dueAt: timestamp("due_at", { precision: 3 }),
    /** The clock, the tries, the versions. */
    rules: jsonb().default({}).notNull(),
    /** When students see how they did. */
    resultsAt: timestamp("results_at", { precision: 3 }),
    /** The town's or the school's test it's a copy of, by a plain id, and the change it last followed. */
    roundTestId: uuid("round_test_id"),
    roundRevision: integer("round_revision"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classId, t.classSubjectId],
      foreignColumns: [classSubjects.schoolId, classSubjects.classId, classSubjects.id],
      name: "assignments_school_id_class_id_class_subject_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    index("assignments_class_id_created_at_idx").on(t.classId, t.createdAt),
    index("assignments_class_subject_id_due_at_idx").on(t.classSubjectId, t.dueAt),
    uniqueIndex("assignments_next_lesson_key")
      .on(t.classSubjectId, t.lessonId)
      .where(sql`((given_by_id IS NULL) AND (lesson_id IS NOT NULL))`),
    uniqueIndex("assignments_class_subject_id_round_test_id_key").on(
      t.classSubjectId,
      t.roundTestId,
    ),
    uniqueIndex("assignments_school_id_class_id_id_key").on(t.schoolId, t.classId, t.id),
    uniqueIndex("assignments_school_id_id_key").on(t.schoolId, t.id),
  ],
);
export type Assignment = typeof assignments.$inferSelect;

/**
 * A test given to many classes at once, such as a town's in March: when it's on and which schools have it. It
 * belongs to whoever gives it, a town or one school, and each class gets an ordinary test of its own.
 */
export const testRounds = pgTable.withRLS(
  "test_rounds",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    title: text().notNull(),
    /** Null until it's decided, which giving it needs. */
    firstDay: date("first_day", { mode: "date" }),
    lastDay: date("last_day", { mode: "date" }),
    /** Plain ids of a town's schools. Empty is all of them. */
    forSchoolIds: uuid("for_school_ids").array().notNull().default([]),
    /** The one it started from, whose questions it may ask again. */
    beforeId: uuid("before_id"),
    givenAt: timestamp("given_at", { precision: 3 }),
    /** Goes up with every change a class's copy has to follow. */
    revision: integer().default(0).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.beforeId],
      foreignColumns: [t.schoolId, t.id],
      name: "test_rounds_school_id_before_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    uniqueIndex("test_rounds_school_id_id_key").on(t.schoolId, t.id),
  ],
);
export type TestRound = typeof testRounds.$inferSelect;

/** What one grade is asked in one subject. Its questions never change once the round is given. */
export const roundTests = pgTable.withRLS(
  "round_tests",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    roundId: uuid("round_id").notNull(),
    gradeKey: text("grade_key").notNull(),
    subjectKey: text("subject_key").notNull(),
    /** The questions and their versions, as a test's `content`. */
    content: jsonb().notNull(),
    /** The clock, the versions and the keys put right since. Never anything about a student. */
    rules: jsonb().default({}).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.roundId],
      foreignColumns: [testRounds.schoolId, testRounds.id],
      name: "round_tests_school_id_round_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("round_tests_round_id_grade_key_subject_key_key").on(
      t.roundId,
      t.gradeKey,
      t.subjectKey,
    ),
  ],
);
export type RoundTest = typeof roundTests.$inferSelect;

/**
 * What one grade of a school did in one subject, counted, so a town reads its schools without reading a student.
 * Its rows are written whole from the answers each time, never added to.
 */
export const resultTallies = pgTable.withRLS(
  "result_tallies",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    gradeKey: text("grade_key").notNull(),
    subjectKey: text("subject_key").notNull(),
    /** Everyday work counts in the month it was answered, by its first day. Null for a round's test. */
    month: date("month", { mode: "date" }),
    /** A plain id, of the school's own or its town's. Null for everyday work. */
    roundTestId: uuid("round_test_id"),
    about: resultTallyAbout().notNull(),
    /** Which skill, question or point of writing. Empty for the whole. */
    aboutKey: text("about_key").default("").notNull(),
    /** Different people, so two rows never add up. */
    students: integer().notNull(),
    asked: integer().default(0).notNull(),
    right: integer().default(0).notNull(),
    /** How many students stand at each level of a point of writing, the first level first. */
    levels: integer().array().notNull().default([]),
    /** How many stand higher or lower on it than in their text before. */
    up: integer().default(0).notNull(),
    down: integer().default(0).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    index("result_tallies_school_id_month_idx").on(t.schoolId, t.month),
    index("result_tallies_school_id_round_test_id_idx").on(t.schoolId, t.roundTestId),
  ],
);
export type ResultTally = typeof resultTallies.$inferSelect;

/** One student's try. `personId` is the enrollment's, held to it by the key. */
export const works = pgTable.withRLS(
  "works",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    classId: uuid("class_id").notNull(),
    assignmentId: uuid("assignment_id").notNull(),
    enrollmentId: uuid("enrollment_id").notNull(),
    personId: uuid("person_id").notNull(),
    try: smallint().default(1).notNull(),
    state: workState().default("started").notNull(),
    /** Where they are, so another day or device goes on from it. */
    place: jsonb(),
    seconds: integer().default(0).notNull(),
    /** Which version of the questions they got. */
    variant: varchar({ length: 1 }),
    /** The printed sheet it was read from, by the number in its code. It goes wherever the answers go. */
    sheet: integer(),
    fileUrls: text("file_urls").array().notNull().default([]),
    /** Sealed. */
    words: text(),
    /** Sealed. */
    conversation: text(),
    /**
     * What a model said first, kept beside what the teacher decided. It points at places in `words`, and
     * never quotes them.
     */
    firstRead: jsonb("first_read"),
    decision: jsonb(),
    /** The teacher's words to the student. */
    reply: text(),
    /** Nothing of the teacher's reaches the student before it. */
    sentAt: timestamp("sent_at", { precision: 3 }),
    startedAt: timestamp("started_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** When a test's clock stops, set by the server. */
    endsAt: timestamp("ends_at", { precision: 3 }),
    finishedAt: timestamp("finished_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classId, t.assignmentId],
      foreignColumns: [assignments.schoolId, assignments.classId, assignments.id],
      name: "works_school_id_class_id_assignment_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.classId, t.enrollmentId, t.personId],
      foreignColumns: [
        enrollments.schoolId,
        enrollments.classId,
        enrollments.id,
        enrollments.personId,
      ],
      name: "works_school_id_class_id_enrollment_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("works_assignment_id_enrollment_id_try_key").on(
      t.assignmentId,
      t.enrollmentId,
      t.try,
    ),
    uniqueIndex("works_assignment_id_sheet_key").on(t.assignmentId, t.sheet),
    index("works_enrollment_id_updated_at_idx").on(t.enrollmentId, t.updatedAt),
    index("works_handed_in_idx")
      .on(t.classId)
      .where(sql`(state = 'handedIn'::"WorkState")`),
    uniqueIndex("works_school_id_assignment_id_id_person_id_key").on(
      t.schoolId,
      t.assignmentId,
      t.id,
      t.personId,
    ),
  ],
);
export type Work = typeof works.$inferSelect;

export const workAnswers = pgTable.withRLS(
  "work_answers",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    assignmentId: uuid("assignment_id").notNull(),
    workId: uuid("work_id").notNull(),
    personId: uuid("person_id").notNull(),
    /** A plain id. */
    skillId: uuid("skill_id"),
    /** The question's id in the assignment's content, or the lesson screen's. */
    questionKey: text("question_key").notNull(),
    round: smallint().default(1).notNull(),
    /** The question as they saw it, only when the assignment's own copy had changed by then. */
    question: jsonb(),
    answer: jsonb(),
    /** Sealed: what they wrote or said. */
    words: text(),
    via: answerVia().notNull(),
    verdict: answerVerdict().notNull(),
    points: doublePrecision(),
    /** Null when code decided. */
    markedById: uuid("marked_by_id"),
    /** Made by the device, so sending twice saves once. */
    submissionId: uuid("submission_id").notNull(),
    answeredAt: timestamp("answered_at", { precision: 3 }).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.assignmentId, t.workId, t.personId],
      foreignColumns: [works.schoolId, works.assignmentId, works.id, works.personId],
      name: "work_answers_school_id_assignment_id_work_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("work_answers_assignment_id_question_key_idx").on(t.assignmentId, t.questionKey),
    index("work_answers_person_id_skill_id_answered_at_idx").on(
      t.personId,
      t.skillId,
      t.answeredAt,
    ),
    uniqueIndex("work_answers_school_id_submission_id_key").on(t.schoolId, t.submissionId),
    index("work_answers_skill_id_idx").on(t.skillId),
    index("work_answers_waiting_idx")
      .on(t.assignmentId)
      .where(sql`(verdict = 'waiting'::"AnswerVerdict")`),
    uniqueIndex("work_answers_work_id_question_key_round_key").on(t.workId, t.questionKey, t.round),
  ],
);
export type WorkAnswer = typeof workAnswers.$inferSelect;

/**
 * Made again from what they brought and their answers when one of those changes, so it's never the
 * only place a fact is.
 */
export const masteries = pgTable.withRLS(
  "masteries",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    /** A plain id. */
    skillId: uuid("skill_id").notNull(),
    state: masteryState().default("new").notNull(),
    stability: doublePrecision().default(0).notNull(),
    difficulty: doublePrecision().default(0).notNull(),
    due: timestamp({ precision: 3 }),
    lastReviewedAt: timestamp("last_reviewed_at", { precision: 3 }),
    reps: integer().default(0).notNull(),
    lapses: integer().default(0).notNull(),
    recallDays: integer("recall_days").default(0).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "masteries_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("masteries_person_id_skill_id_key").on(t.personId, t.skillId),
    index("masteries_school_id_skill_id_idx").on(t.schoolId, t.skillId),
    index("masteries_skill_id_idx").on(t.skillId),
  ],
);
export type Mastery = typeof masteries.$inferSelect;

export const attendanceRolls = pgTable.withRLS(
  "attendance_rolls",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    classId: uuid("class_id").notNull(),
    day: date({ mode: "date" }).notNull(),
    /**
     * The day is 1 and a session its number, from 1. A lesson is its start in minutes after midnight, so a
     * timetable changed later never moves a roll.
     */
    slot: smallint().default(1).notNull(),
    /** Set when it's taken by lesson. */
    classSubjectId: uuid("class_subject_id"),
    /** The enrollments that were due that day. */
    expected: uuid().array().notNull().default([]),
    /** Goes up with each change, so a phone that was offline knows it's behind. */
    revision: integer().default(1).notNull(),
    takenById: uuid("taken_by_id"),
    takenAt: timestamp("taken_at", { precision: 3 }).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classId, t.classSubjectId],
      foreignColumns: [classSubjects.schoolId, classSubjects.classId, classSubjects.id],
      name: "attendance_rolls_school_id_class_id_class_subject_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.classId],
      foreignColumns: [schoolClasses.schoolId, schoolClasses.id],
      name: "attendance_rolls_school_id_class_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    uniqueIndex("attendance_rolls_class_id_day_slot_key").on(t.classId, t.day, t.slot),
    uniqueIndex("attendance_rolls_school_id_class_id_id_key").on(t.schoolId, t.classId, t.id),
    index("attendance_rolls_school_id_day_idx").on(t.schoolId, t.day),
  ],
);
export type AttendanceRoll = typeof attendanceRolls.$inferSelect;

/** Only what isn't "here". No row on a roll that expected them means they were there. */
export const attendanceMarks = pgTable.withRLS(
  "attendance_marks",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    classId: uuid("class_id").notNull(),
    rollId: uuid("roll_id").notNull(),
    enrollmentId: uuid("enrollment_id").notNull(),
    meaning: attendanceMeaning().notNull(),
    /** The key of the year's own code. */
    code: text().notNull(),
    minutes: smallint(),
    reason: text(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classId, t.enrollmentId],
      foreignColumns: [enrollments.schoolId, enrollments.classId, enrollments.id],
      name: "attendance_marks_school_id_class_id_enrollment_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.classId, t.rollId],
      foreignColumns: [attendanceRolls.schoolId, attendanceRolls.classId, attendanceRolls.id],
      name: "attendance_marks_school_id_class_id_roll_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("attendance_marks_enrollment_id_idx").on(t.enrollmentId),
    uniqueIndex("attendance_marks_roll_id_enrollment_id_key").on(t.rollId, t.enrollmentId),
  ],
);
export type AttendanceMark = typeof attendanceMarks.$inferSelect;

/** One child on one day. `story` says everything, and `state` and `reason` are what it comes to, for queries. */
export const absences = pgTable.withRLS(
  "absences",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    day: date({ mode: "date" }).notNull(),
    state: absenceState().notNull(),
    reason: text(),
    /** What the class, the family and the school said and did, in order. Its words are sealed. */
    story: jsonb().default([]).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "absences_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("absences_person_id_day_key").on(t.personId, t.day),
    index("absences_school_id_day_idx").on(t.schoolId, t.day),
    uniqueIndex("absences_school_id_id_key").on(t.schoolId, t.id),
  ],
);
export type Absence = typeof absences.$inferSelect;

/** A column of marks. An assignment's has its id as `key`, so it's made once. */
export const markColumns = pgTable.withRLS(
  "mark_columns",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    classId: uuid("class_id").notNull(),
    classSubjectId: uuid("class_subject_id").notNull(),
    /** The year's own key for the term. */
    termKey: text("term_key").notNull(),
    key: text().notNull(),
    title: text().notNull(),
    assignmentId: uuid("assignment_id"),
    weight: doublePrecision().default(1).notNull(),
    isRecovery: boolean("is_recovery").default(false).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.assignmentId],
      foreignColumns: [assignments.schoolId, assignments.id],
      name: "mark_columns_school_id_assignment_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.classId, t.classSubjectId],
      foreignColumns: [classSubjects.schoolId, classSubjects.classId, classSubjects.id],
      name: "mark_columns_school_id_class_id_class_subject_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    index("mark_columns_assignment_id_idx").on(t.assignmentId),
    uniqueIndex("mark_columns_class_subject_id_key_key").on(t.classSubjectId, t.key),
    uniqueIndex("mark_columns_school_id_class_id_id_key").on(t.schoolId, t.classId, t.id),
  ],
);
export type MarkColumn = typeof markColumns.$inferSelect;

/** No row is a mark still owed, never a zero. */
export const marks = pgTable.withRLS(
  "marks",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    classId: uuid("class_id").notNull(),
    columnId: uuid("column_id").notNull(),
    enrollmentId: uuid("enrollment_id").notNull(),
    number: doublePrecision(),
    /** The key of the scale's level, where marks aren't numbers. */
    level: text(),
    /** They don't owe this one. */
    isExcused: boolean("is_excused").default(false).notNull(),
    changedById: uuid("changed_by_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classId, t.columnId],
      foreignColumns: [markColumns.schoolId, markColumns.classId, markColumns.id],
      name: "marks_school_id_class_id_column_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.classId, t.enrollmentId],
      foreignColumns: [enrollments.schoolId, enrollments.classId, enrollments.id],
      name: "marks_school_id_class_id_enrollment_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("marks_column_id_enrollment_id_key").on(t.columnId, t.enrollmentId),
    index("marks_enrollment_id_idx").on(t.enrollmentId),
  ],
);
export type Mark = typeof marks.$inferSelect;

/**
 * No subject is the whole term, and no term is the year. `decided` is a person's and stays beside
 * `calculated`.
 */
export const termResults = pgTable.withRLS(
  "term_results",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    classId: uuid("class_id").notNull(),
    enrollmentId: uuid("enrollment_id").notNull(),
    classSubjectId: uuid("class_subject_id"),
    termKey: text("term_key"),
    calculated: jsonb(),
    decided: jsonb(),
    why: text(),
    /** The names of who decided together. */
    present: text().array().notNull().default([]),
    commentDraft: text("comment_draft"),
    comment: text(),
    closedAt: timestamp("closed_at", { precision: 3 }),
    /** The student sees it first, then the family. */
    studentSeesAt: timestamp("student_sees_at", { precision: 3 }),
    familySeesAt: timestamp("family_sees_at", { precision: 3 }),
    /** The hour a student first had it, once it's shared again. Never cleared. */
    firstSeenAt: timestamp("first_seen_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.classId, t.classSubjectId],
      foreignColumns: [classSubjects.schoolId, classSubjects.classId, classSubjects.id],
      name: "term_results_school_id_class_id_class_subject_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.classId, t.enrollmentId],
      foreignColumns: [enrollments.schoolId, enrollments.classId, enrollments.id],
      name: "term_results_school_id_class_id_enrollment_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("term_results_class_id_idx").on(t.classId),
    // `NULLS NOT DISTINCT`, which Drizzle can't say: its migration does.
    uniqueIndex("term_results_place_key").on(t.enrollmentId, t.classSubjectId, t.termKey),
  ],
);
export type TermResult = typeof termResults.$inferSelect;

/** Stays open until someone closes it. */
export const concerns = pgTable.withRLS(
  "concerns",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    /** The rule that noticed, or that they asked for someone, a key stopped, the team wants to talk. */
    why: text().notNull(),
    /** What was seen, never a score. */
    seen: jsonb().notNull(),
    /** Each time someone the school named was told, or said they're going, in order. */
    told: jsonb().default([]).notNull(),
    nextStep: text("next_step"),
    /** Who has it now. */
    ownerId: uuid("owner_id"),
    lookAgainOn: date("look_again_on", { mode: "date" }),
    helped: boolean(),
    closedAt: timestamp("closed_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "concerns_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("concerns_open_idx")
      .on(t.schoolId)
      .where(sql`(closed_at IS NULL)`),
    uniqueIndex("concerns_open_key")
      .on(t.personId, t.why)
      .where(sql`((closed_at IS NULL) AND (next_step IS NULL))`),
    index("concerns_person_id_idx").on(t.personId),
  ],
);
export type Concern = typeof concerns.$inferSelect;

export const schoolMessages = pgTable.withRLS(
  "school_messages",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    /** Null when the school's own rules sent it. */
    senderId: uuid("sender_id"),
    /** A family wrote it to the school. A teacher may be a parent here too, so the sender alone doesn't say. */
    fromFamily: boolean("from_family").default(false).notNull(),
    /** Whom it was sent to, as they were then: a class, some of it, or the whole school. */
    audience: jsonb(),
    words: text().notNull(),
    language: varchar({ length: 10 }).notNull(),
    /** By language. */
    translations: jsonb().default({}).notNull(),
    voice: jsonb().default({}).notNull(),
    aboutId: uuid("about_id"),
    absenceId: uuid("absence_id"),
    /** What it asks for: a yes or no, a choice, a file, a signature. */
    asks: jsonb(),
    /** The first message of the talk it belongs to. */
    threadId: uuid("thread_id"),
    isUrgent: boolean("is_urgent").default(false).notNull(),
    /** Until then its sender may take it back, and nobody else sees it. Null for what can't be taken back. */
    undoUntil: timestamp("undo_until", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.aboutId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "school_messages_school_id_about_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.absenceId],
      foreignColumns: [absences.schoolId, absences.id],
      name: "school_messages_school_id_absence_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_messages_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    foreignKey({
      columns: [t.schoolId, t.senderId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "school_messages_school_id_sender_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.threadId],
      foreignColumns: [t.schoolId, t.id],
      name: "school_messages_school_id_thread_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("school_messages_about_id_idx").on(t.aboutId),
    index("school_messages_absence_id_idx").on(t.absenceId),
    index("school_messages_school_id_created_at_idx").on(t.schoolId, t.createdAt),
    uniqueIndex("school_messages_school_id_id_key").on(t.schoolId, t.id),
    index("school_messages_sender_id_created_at_idx").on(t.senderId, t.createdAt),
    index("school_messages_thread_id_idx").on(t.threadId),
  ],
);
export type SchoolMessage = typeof schoolMessages.$inferSelect;

/** One person's copy. Another channel is another try here, so nobody gets it twice. */
export const messageDeliveries = pgTable.withRLS(
  "message_deliveries",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    messageId: uuid("message_id").notNull(),
    personId: uuid("person_id").notNull(),
    /**
     * One conversation between a family and the school: a first message's copy starts it, and every copy after it,
     * of either side, has the same.
     */
    talkId: uuid("talk_id")
      .default(sql`uuidv7()`)
      .notNull(),
    /** The children they got it for, when it isn't about one. Their right to hear about one of them opens it. */
    childIds: uuid("child_ids").array().notNull().default([]),
    state: deliveryState().default("waiting").notNull(),
    /** Each with its own id, written before it's sent. */
    tries: jsonb().default([]).notNull(),
    openedAt: timestamp("opened_at", { precision: 3 }),
    answer: jsonb(),
    answeredAt: timestamp("answered_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.messageId],
      foreignColumns: [schoolMessages.schoolId, schoolMessages.id],
      name: "message_deliveries_school_id_message_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "message_deliveries_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("message_deliveries_message_id_person_id_key").on(t.messageId, t.personId),
    index("message_deliveries_person_id_created_at_idx").on(t.personId, t.createdAt),
    uniqueIndex("message_deliveries_school_id_id_key").on(t.schoolId, t.id),
    index("message_deliveries_talk_id_idx").on(t.talkId),
  ],
);
export type MessageDelivery = typeof messageDeliveries.$inferSelect;

/** A time a teacher offers. `takenById` is the adult who took it. */
export const meetingSlots = pgTable.withRLS(
  "meeting_slots",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    teacherId: uuid("teacher_id").notNull(),
    startsAt: timestamp("starts_at", { precision: 3 }).notNull(),
    endsAt: timestamp("ends_at", { precision: 3 }).notNull(),
    /** `inPerson`, `phone` or `video`. */
    how: text().notNull(),
    /** The room, or the video's address. */
    place: text(),
    takenById: uuid("taken_by_id"),
    childId: uuid("child_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.childId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "meeting_slots_school_id_child_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.teacherId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "meeting_slots_school_id_teacher_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("meeting_slots_child_id_idx").on(t.childId),
    index("meeting_slots_taken_by_id_idx").on(t.takenById),
    uniqueIndex("meeting_slots_teacher_id_starts_at_key").on(t.teacherId, t.startsAt),
  ],
);
export type MeetingSlot = typeof meetingSlots.$inferSelect;

/**
 * What came of a change a device may send twice. It answers only for the same person, capability, target
 * and words, which `digest` covers.
 */
export const schoolReceipts = pgTable.withRLS(
  "school_receipts",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    /** Made by the device. */
    key: uuid().notNull(),
    capability: text().notNull(),
    digest: text().notNull(),
    outcome: receiptOutcome().notNull(),
    /** Sealed: what it answered. */
    output: jsonb(),
    /** Sealed: what was sent, while the office has it. */
    asked: text(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "school_receipts_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("school_receipts_created_at_idx").on(t.createdAt),
    index("school_receipts_held_idx")
      .on(t.schoolId)
      .where(sql`(outcome = 'held'::"ReceiptOutcome")`),
    uniqueIndex("school_receipts_person_id_key_key").on(t.personId, t.key),
  ],
);
export type SchoolReceipt = typeof schoolReceipts.$inferSelect;

/** An account that says it works here. Their name and address stay the account's own, and are read from it. */
export const schoolJoinAsks = pgTable.withRLS(
  "school_join_asks",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    userId: uuid("user_id").notNull(),
    askedAt: timestamp("asked_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** They were invited, or somebody said they don't work here. */
    closedAt: timestamp("closed_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_join_asks_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("restrict"),
    uniqueIndex("school_join_asks_school_id_user_id_key").on(t.schoolId, t.userId),
  ],
);
export type SchoolJoinAsk = typeof schoolJoinAsks.$inferSelect;

/**
 * A town that wants a school somebody already opened, and hasn't got its yes. A yes puts the school in the town and
 * deletes this. Until then the town reads nothing of the school.
 */
export const schoolTownAsks = pgTable.withRLS(
  "school_town_asks",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id").notNull(),
    townId: uuid("town_id").notNull(),
    askedAt: timestamp("asked_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** Who asked, as the town knows them. */
    askedByName: text("asked_by_name").notNull(),
    /** The school said no, or left. The town can't ask again, and the school can still say yes. */
    refusedAt: timestamp("refused_at", { precision: 3 }),
    /** The account that said yes for the school. It gives nothing until the town's office lets that person in. */
    acceptedById: uuid("accepted_by_id"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId],
      foreignColumns: [schools.id],
      name: "school_town_asks_school_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.townId],
      foreignColumns: [schools.id],
      name: "school_town_asks_town_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    index("school_town_asks_town_id_idx").on(t.townId),
    uniqueIndex("school_town_asks_school_id_town_id_key").on(t.schoolId, t.townId),
  ],
);
export type SchoolTownAsk = typeof schoolTownAsks.$inferSelect;

/**
 * Added to and read, never changed: the migration gives no other right. Every person here is a plain id
 * with the name as it was, so it outlives them.
 */
export const schoolHistories = pgTable.withRLS(
  "school_history",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    /** Null when the school's own rules did it. A network's person is one of another school. */
    actorId: uuid("actor_id"),
    actorName: text("actor_name").notNull(),
    actorRole: text("actor_role").notNull(),
    capability: text().notNull(),
    area: text().notNull(),
    action: schoolAction().notNull(),
    personId: uuid("person_id"),
    classId: uuid("class_id"),
    targetId: uuid("target_id").notNull(),
    /** What's sealed in its table is sealed here. */
    before: jsonb(),
    after: jsonb(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
  },
  (t) => [
    index("school_history_actor_id_created_at_idx").on(t.actorId, t.createdAt),
    index("school_history_person_id_created_at_idx").on(t.personId, t.createdAt),
    index("school_history_school_id_created_at_idx").on(t.schoolId, t.createdAt),
    index("school_history_target_id_idx").on(t.targetId),
  ],
);
export type SchoolHistory = typeof schoolHistories.$inferSelect;

/**
 * The library's `schoolId` is `SHARED_LIBRARY` for what's everyone's, so a key can carry it: a null
 * would let a public item sit under a school's own curriculum.
 */
export const curriculumFrameworks = pgTable.withRLS(
  "curriculum_frameworks",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    /** The publisher's own id. */
    publisherId: text("publisher_id").notNull(),
    publisher: text().notNull(),
    name: text().notNull(),
    version: text().notNull(),
    /** ISO 3166. Null for one that belongs to no country. */
    place: varchar({ length: 6 }),
    language: varchar({ length: 10 }).notNull(),
    source: text(),
    license: text(),
    credit: text(),
    textUse: curriculumTextUse("text_use").notNull(),
    /** What an official exam asks, by the codes of a curriculum. Nobody teaches from it. */
    isExam: boolean("is_exam").default(false).notNull(),
    validFrom: date("valid_from", { mode: "date" }),
    validTo: date("valid_to", { mode: "date" }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    index("curriculum_frameworks_publisher_id_idx").on(t.publisherId),
    uniqueIndex("curriculum_frameworks_school_id_id_key").on(t.schoolId, t.id),
    uniqueIndex("curriculum_frameworks_school_id_publisher_name_version_key").on(
      t.schoolId,
      t.publisher,
      t.name,
      t.version,
    ),
  ],
);
export type CurriculumFramework = typeof curriculumFrameworks.$inferSelect;

export const curriculumItems = pgTable.withRLS(
  "curriculum_items",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    frameworkId: uuid("framework_id").notNull(),
    /** The publisher's own id, which stays the same when the item is updated. */
    publisherId: text("publisher_id").notNull(),
    code: text(),
    otherCodes: text("other_codes").array().notNull().default([]),
    /** For an exam's: the publisher's ids of the curriculum's items it asks about. */
    covers: text().array().notNull().default([]),
    text: text().notNull(),
    /** Ours, so it can always be shown. */
    shortTitle: text("short_title"),
    /** The library's picture (`lessonIcons.name`) it wears until a lesson of its own has one. */
    picture: text(),
    /** The publisher's word for this kind of item. */
    kind: text().notNull(),
    parentId: uuid("parent_id"),
    position: integer().notNull(),
    gradeKeys: text("grade_keys").array().notNull().default([]),
    subjectKeys: text("subject_keys").array().notNull().default([]),
    /** False for the headings items sit under. */
    isTeachable: boolean("is_teachable").notNull(),
    /** Its list puts it among what students write. */
    isWriting: boolean("is_writing").default(false).notNull(),
    /** The publisher's id of what took its place. */
    replacedBy: text("replaced_by"),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.frameworkId],
      foreignColumns: [curriculumFrameworks.schoolId, curriculumFrameworks.id],
      name: "curriculum_items_school_id_framework_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    foreignKey({
      columns: [t.schoolId, t.parentId],
      foreignColumns: [t.schoolId, t.id],
      name: "curriculum_items_school_id_parent_id_fkey",
    }).onUpdate("cascade"),
    index("curriculum_items_framework_id_position_idx").on(t.frameworkId, t.position),
    uniqueIndex("curriculum_items_framework_id_publisher_id_key").on(t.frameworkId, t.publisherId),
    index("curriculum_items_parent_id_idx").on(t.parentId),
    uniqueIndex("curriculum_items_school_id_id_key").on(t.schoolId, t.id),
  ],
);
export type CurriculumItem = typeof curriculumItems.$inferSelect;

/** It suggests lessons. Only `CurriculumItemLesson` proves one teaches the item. */
export const curriculumItemSkills = pgTable.withRLS(
  "curriculum_item_skills",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    itemId: uuid("item_id").notNull(),
    /** A plain id. Merging two skills moves it. */
    skillId: uuid("skill_id").notNull(),
    /** How much of the item it covers, from 0 to 1. */
    share: doublePrecision().notNull(),
    linkedBy: text("linked_by").notNull(),
    checkedBy: text("checked_by"),
    checkedAt: timestamp("checked_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.itemId],
      foreignColumns: [curriculumItems.schoolId, curriculumItems.id],
      name: "curriculum_item_skills_school_id_item_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("curriculum_item_skills_item_id_skill_id_key").on(t.itemId, t.skillId),
    index("curriculum_item_skills_skill_id_idx").on(t.skillId),
  ],
);
export type CurriculumItemSkill = typeof curriculumItemSkills.$inferSelect;

export const curriculumItemLessons = pgTable.withRLS(
  "curriculum_item_lessons",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    itemId: uuid("item_id").notNull(),
    /** A plain id. */
    lessonId: uuid("lesson_id").notNull(),
    /** Which parts of the item it teaches. Empty means all of it. */
    parts: text().array().notNull().default([]),
    checkedBy: text("checked_by"),
    checkedAt: timestamp("checked_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.itemId],
      foreignColumns: [curriculumItems.schoolId, curriculumItems.id],
      name: "curriculum_item_lessons_school_id_item_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("curriculum_item_lessons_item_id_lesson_id_key").on(t.itemId, t.lessonId),
    index("curriculum_item_lessons_lesson_id_idx").on(t.lessonId),
  ],
);
export type CurriculumItemLesson = typeof curriculumItemLessons.$inferSelect;

/**
 * What a teacher asked for from their own file: a lesson only this school sees, or, where the topic is anybody's,
 * the lesson everyone gets.
 */
export const ownLessons = pgTable.withRLS(
  "own_lessons",
  {
    /** A private lesson's own id, which is a plain one. */
    id: uuid().primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    subjectKey: text("subject_key").notNull(),
    gradeKey: text("grade_key").notNull(),
    title: text().notNull(),
    /** The official item it teaches, which is mostly everyone's. A plain id. Null for something of the school's own. */
    itemId: uuid("item_id"),
    /** Written for everyone, with nothing of the file in it. */
    isShared: boolean("is_shared").default(false).notNull(),
    /** Everyone's lesson. A plain id. Null for a private one, and for an official item's, which may be several. */
    lessonId: uuid("lesson_id"),
    /** What an official item's are asked in, and for whom. The rest say it themselves. */
    language: varchar({ length: 10 }),
    stage: contentStage(),
    /** Who brought the file and said they may use it. A plain id. */
    madeById: uuid("made_by_id").notNull(),
    /** When somebody last asked for it, which is after its writing ended when they asked again. */
    askedAt: timestamp("asked_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [index("own_lessons_school_id_idx").on(t.schoolId)],
);
export type OwnLesson = typeof ownLessons.$inferSelect;

/**
 * A lesson someone who works at the school takes for themselves. It says how long it took and never what they
 * answered: their answers are sealed in `place` while the lesson is open and go when it ends.
 */
export const trainingLessons = pgTable.withRLS(
  "training_lessons",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    personId: uuid("person_id").notNull(),
    /** Plain ids. The course is the one it was opened from. */
    courseId: uuid("course_id").notNull(),
    lessonId: uuid("lesson_id").notNull(),
    version: integer().notNull(),
    /** Null when nothing is open. */
    place: jsonb(),
    startedAt: timestamp("started_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    /** The first time. Doing it again adds no time. */
    finishedAt: timestamp("finished_at", { precision: 3 }),
    seconds: integer().default(0).notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    foreignKey({
      columns: [t.schoolId, t.personId],
      foreignColumns: [schoolPeople.schoolId, schoolPeople.id],
      name: "training_lessons_school_id_person_id_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    uniqueIndex("training_lessons_person_id_lesson_id_key").on(t.personId, t.lessonId),
    index("training_lessons_school_id_person_id_idx").on(t.schoolId, t.personId),
  ],
);
export type TrainingLesson = typeof trainingLessons.$inferSelect;

/**
 * One class for one or more items. A row is one version and never changes, so what a teacher printed is
 * what the class gets.
 */
export const teachingPlans = pgTable.withRLS(
  "teaching_plans",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    itemIds: uuid("item_ids").array().notNull().default([]),
    /** The items' ids in order, as one text. */
    itemsKey: text("items_key").notNull(),
    /** Null for the ages today's lessons are for. */
    stage: contentStage(),
    language: varchar({ length: 10 }).notNull(),
    version: integer().notNull(),
    content: jsonb().notNull(),
    /** How it was checked, and what each check said. */
    checks: jsonb().notNull(),
    /** The one thing to do at home, by the language a family reads. */
    atHomeIn: jsonb("at_home_in").default({}).notNull(),
    model: text(),
    promptVersion: text("prompt_version"),
    runId: text("run_id"),
    generatedAt: timestamp("generated_at", { precision: 3 }),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    index("teaching_plans_item_ids_idx").using("gin", t.itemIds),
    // `NULLS NOT DISTINCT`, which Drizzle can't say: its migration does.
    uniqueIndex("teaching_plans_version_key").on(
      t.schoolId,
      t.itemsKey,
      t.stage,
      t.language,
      t.version,
    ),
  ],
);
export type TeachingPlan = typeof teachingPlans.$inferSelect;

/**
 * A text to give students to write, for an official item that's about writing. A version never changes: a
 * better one is another.
 */
export const writingTasks = pgTable.withRLS(
  "writing_tasks",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    /** A plain id. */
    itemId: uuid("item_id").notNull(),
    /** Null for the ages today's lessons are for. */
    stage: contentStage(),
    language: varchar({ length: 10 }).notNull(),
    version: integer().notNull(),
    content: jsonb().notNull(),
    /** How it was checked, and what each check said. */
    checks: jsonb().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    // `NULLS NOT DISTINCT`, which Drizzle can't say: its migration does.
    uniqueIndex("writing_tasks_version_key").on(
      t.schoolId,
      t.itemId,
      t.stage,
      t.language,
      t.version,
    ),
  ],
);
export type WritingTask = typeof writingTasks.$inferSelect;

/**
 * A text to read aloud, shared by every school. It says no grade: which texts fit a class comes from its
 * language and its students' age, so a country that counts otherwise needs no rows of its own.
 */
export const readingTexts = pgTable.withRLS(
  "reading_texts",
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey(),
    schoolId: uuid("school_id")
      .default(sql`((current_setting('app.school_id'::text))::uuid)`)
      .notNull(),
    /** Ours, the same through every rewrite. */
    key: text().notNull(),
    language: varchar({ length: 10 }).notNull(),
    title: text().notNull(),
    text: text().notNull(),
    /** Whoever wrote one in the public domain, and where it was read. */
    author: text(),
    source: text(),
    words: integer().notNull(),
    /** How hard it is to read, as `measure` counts it. */
    level: doublePrecision().notNull(),
    measure: text().notNull(),
    createdAt: timestamp("created_at", { precision: 3 }).defaultNow().$defaultFn(appNow).notNull(),
    updatedAt: timestamp("updated_at", { precision: 3 })
      .defaultNow()
      .$defaultFn(appNow)
      .notNull()
      .$onUpdate(appNow),
  },
  (t) => [
    index("reading_texts_language_level_idx").on(t.language, t.level),
    uniqueIndex("reading_texts_school_id_key_key").on(t.schoolId, t.key),
  ],
);
export type ReadingText = typeof readingTexts.$inferSelect;
