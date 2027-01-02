import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type Concern, eq, foundRow, sql, tables } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { seal } from "../access/seal";
import { finishSchoolWork, hurrySchoolWorks, oweSchoolWork } from "../due/school-due";
import { toJson } from "../work/to-json";
import { HURT, WHY, WROTE } from "./ask-reasons";
import { type Helper } from "./helpers";
import { listWhoKnows, readTold } from "./plan-telling";

/** `Concern.seen` of something serious: the notes that say it. */
export const seenNotesSchema = z.array(z.object({ noteId: z.string() }));

export function openAsks(db: SchoolsDb, personId?: string) {
  return db.query.concerns.findMany({
    orderBy: { createdAt: "asc" },
    where: { closedAt: { isNull: true }, why: { in: [...WHY] }, ...(personId && { personId }) },
  });
}

export function whoKnows({
  concern,
  helpers,
  now,
  settings,
}: {
  concern: Pick<Concern, "createdAt" | "told">;
  helpers: readonly Helper[];
  now: Date;
  settings: SchoolFacts["settings"];
}): Helper[] {
  const known = listWhoKnows({
    askedAt: concern.createdAt,
    helperIds: helpers.map(({ personId }) => personId),
    minutes: settings.helperMinutes,
    now,
    told: readTold(concern.told),
  });

  return known.flatMap((id) => helpers.find(({ personId }) => personId === id) ?? []);
}

/** Who answers changed, so whoever is next for each open ask hears now and not when the last one's time runs out. */
export async function moveAsks({ db, now }: { db: SchoolsDb; now: Date }): Promise<void> {
  const open = await openAsks(db);
  const rowIds = open.map(({ id }) => id);
  await hurrySchoolWorks(db, { dueAt: now, kind: "tellHelpers", rowIds });
}

export async function holdAsks(db: SchoolsDb, personId: string) {
  await db.execute(sql`
    SELECT id FROM concerns WHERE person_id = ${personId}::uuid AND closed_at IS NULL FOR UPDATE`);

  return openAsks(db, personId);
}

/** Opens it once however often they press, with the telling it owes. Null when it was already open. */
export async function openAsk({
  askedId = null,
  db,
  now,
  personId,
  seen = [],
  why,
}: {
  /** Whom the student picked. */
  askedId?: string | null;
  db: SchoolsDb;
  now: Date;
  personId: string;
  /** What to read about it, when nobody pressed anything. */
  seen?: readonly object[];
  why: (typeof WHY)[number];
}): Promise<string | null> {
  const id = randomUUIDv7();
  const told = askedId ? [{ at: now, personId: askedId, step: "asked" as const }] : [];

  const count =
    (
      await db
        .insert(tables.concerns)
        .values({ createdAt: now, id, personId, seen: toJson(seen), told: toJson(told), why })
        .onConflictDoNothing()
    ).rowCount ?? 0;

  if (count === 0) {
    await db.execute(sql`
      UPDATE concerns SET seen = seen || ${JSON.stringify(seen)}::jsonb, updated_at = now()
      WHERE person_id = ${personId}::uuid AND why = ${why} AND closed_at IS NULL`);

    return null;
  }

  await oweSchoolWork(db, { dueAt: now, kind: "tellHelpers", rowId: id });
  return id;
}

/** `Concern.seen` of something a student wrote: their words then, sealed. */
export const seenWordsSchema = z.array(z.object({ words: z.string() }));

/**
 * Something a student wrote that a person should read. Called by our own gate, never by a screen. The words are
 * kept here as they were, since the student may take the work back and change it before anyone reads them.
 * They go when this row does.
 */
export async function reportWords({
  words,
  ...about
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  words: string;
}): Promise<void> {
  await openAsk({ ...about, seen: [{ words: seal(words) }], why: WROTE });
}

/** Something serious an adult wrote down about a student, in the change that saves the note. */
export async function reportNote({
  noteId,
  ...about
}: {
  db: SchoolsDb;
  noteId: string;
  now: Date;
  personId: string;
}): Promise<void> {
  await openAsk({ ...about, seen: [{ noteId }], why: HURT });
}

/** A note taken back is nothing to look at anymore. */
export async function unreportNote({
  db,
  noteId,
  personId,
}: {
  db: SchoolsDb;
  noteId: string;
  personId: string;
}): Promise<void> {
  const held = await holdAsks(db, personId);
  const concern = held.find(({ why }) => why === HURT);

  if (!concern) {
    return;
  }

  const seen = seenNotesSchema.parse(concern.seen).filter((one) => one.noteId !== noteId);

  if (seen.length > 0) {
    foundRow(
      await db
        .update(tables.concerns)
        .set({ seen })
        .where(eq(tables.concerns.id, concern.id))
        .returning({ id: tables.concerns.id }),
    );

    return;
  }

  foundRow(
    await db
      .delete(tables.concerns)
      .where(eq(tables.concerns.id, concern.id))
      .returning({ id: tables.concerns.id }),
  );

  await finishSchoolWork(db, { kind: "tellHelpers", rowId: concern.id });
}
