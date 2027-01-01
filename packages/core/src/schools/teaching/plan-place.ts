import "server-only";
import { type ClassSession, eq, foundRow, sameAs, sql, tables } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { listMeetings } from "../day/class-meets";
import { type ClassDays, readClassDays } from "../day/read-class";
import { toJson } from "../work/to-json";
import { type OwnPlan } from "./own-plan";

const MOST_IN_A_DAY = 20;

export const placeSchema = z.strictObject({
  day: z.iso.date(),
  /** Which of its subject's classes of the day it is, from 1. */
  slot: z.int().min(1).max(MOST_IN_A_DAY),
});
export type PlanPlace = z.output<typeof placeSchema>;

export const planTimeSchema = placeSchema.extend({
  ends: z.string().nullable(),
  /** What another plan there is about. Null for a free time. */
  itemId: z.string().nullable(),
  starts: z.string().nullable(),
});

/** A class of several grades plans each on its own. */
export const gradeKeySchema = z.string().nullable();

/** The class behind one of its subjects, with its days. */
export async function readPlannedClass({
  classSubjectId,
  db,
}: {
  classSubjectId: string;
  db: SchoolsDb;
}) {
  const subject = foundRow(
    await db.query.classSubjects.findFirst({
      where: { id: classSubjectId },
      with: { schoolClass: { columns: { gradeKeys: true } } },
    }),
  );

  const { schoolClass, ...own } = subject;

  return {
    classDays: await readClassDays({ classId: subject.classId, db }),
    gradeKeys: schoolClass.gradeKeys,
    subject: own,
  };
}

/**
 * Keeps a class's hours as they are until what's planned on them is saved. Before any of its plans is held, as a
 * change of its hours does, so neither waits for the other.
 */
export async function holdHours(db: SchoolsDb, classSubjectId: string): Promise<void> {
  await db.execute(sql`SELECT id FROM class_subjects WHERE id = ${classSubjectId}::uuid FOR SHARE`);
}

/** Whether the class meets then. A holiday, or a time that isn't its own, takes no plan. */
export function meetsAt({
  classDays: { calendar, rules },
  meets,
  place: { day, slot },
}: {
  classDays: Pick<ClassDays, "calendar" | "rules">;
  meets: unknown;
  place: PlanPlace;
}): boolean {
  return listMeetings({ calendar, date: day, meets, rules }).length >= slot;
}

/** The row for that time, made if nothing was there, and held until the change is saved. */
export async function holdSession({
  classSubjectId,
  db,
  gradeKey,
  place: { day, slot },
}: {
  classSubjectId: string;
  db: SchoolsDb;
  gradeKey: string | null;
  place: PlanPlace;
}): Promise<ClassSession> {
  const on = parseIsoDay(day);

  await db
    .insert(tables.classSessions)
    .values({ classSubjectId, day: on, gradeKey, slot })
    .onConflictDoNothing();

  const { id } = foundRow(
    await db.query.classSessions.findFirst({
      columns: { id: true },
      where: { classSubjectId, day: { eq: on }, gradeKey: sameAs(gradeKey), slot },
    }),
  );

  return lockSession(db, id);
}

/** Where a row waits while another takes its place: before any class of the day. */
const NOWHERE = 0;

/** Puts a plan in another place, and the row that's there in its own. A place is unique, so one steps aside. */
export async function swapPlaces({
  db,
  from,
  otherId,
  sessionId,
  to,
}: {
  db: SchoolsDb;
  from: PlanPlace;
  otherId: string;
  sessionId: string;
  to: PlanPlace;
}): Promise<void> {
  const settle = (id: string, { day, slot }: PlanPlace) =>
    db
      .update(tables.classSessions)
      .set({ day: parseIsoDay(day), slot })
      .where(eq(tables.classSessions.id, id))
      .returning()
      .then(foundRow);

  await settle(sessionId, { day: to.day, slot: NOWHERE });
  await settle(otherId, from);
  await settle(sessionId, to);
}

/** Two people, or two tabs, changing one plan take turns. */
export async function lockSession(db: SchoolsDb, id: string): Promise<ClassSession> {
  await db.execute(sql`SELECT id FROM class_sessions WHERE id = ${id}::uuid FOR UPDATE`);
  return db.query.classSessions.findFirst({ where: { id } }).then(foundRow);
}

/** A plan that can still change: something is planned, and nobody said the class is over. */
export async function lockPlan(db: SchoolsDb, id: string): Promise<ClassSession> {
  const session = await lockSession(db, id);

  if (session.itemIds.length === 0) {
    return refuse("notThere");
  }

  return session.state === "taught" ? refuse("taught") : session;
}

/** The class's own copy after a change that leaves everything else about it as it was. */
export async function saveOwnPlan({
  db,
  own,
  sessionId,
}: {
  db: SchoolsDb;
  own: OwnPlan;
  sessionId: string;
}): Promise<void> {
  foundRow(
    await db
      .update(tables.classSessions)
      .set({ ownPlan: toJson(own) })
      .where(eq(tables.classSessions.id, sessionId))
      .returning({ id: tables.classSessions.id }),
  );
}

export const onPlan = z.strictObject({ sessionId: uuidSchema() });
export const aboutPlan = ({ sessionId }: { sessionId: string }) => ({ session: sessionId });
