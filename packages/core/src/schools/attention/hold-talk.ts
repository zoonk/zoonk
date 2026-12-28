import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type Concern, desc, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { toJson } from "../work/to-json";
import { type Rule, type Seen } from "./notice-rules";
import { type TalkedAbout, readNoticed } from "./read-noticed";
import { RULES, TALK, TALKS, toRule } from "./talk-reasons";

const seenSchema = z.discriminatedUnion("is", [
  z.object({ away: z.number(), is: z.literal("awayOften"), of: z.number() }),
  z.object({ away: z.number(), is: z.literal("awayWeekday"), of: z.number(), weekday: z.number() }),
  z.object({
    falls: z.array(z.object({ from: z.number(), subjectKey: z.string(), to: z.number() })),
    is: z.literal("marksFell"),
  }),
  z.object({ count: z.number(), is: z.literal("notHandedIn") }),
  z.object({
    is: z.literal("nearMinimum"),
    least: z.number(),
    missed: z.number(),
    standing: z.enum(["below", "close", "plan"]),
  }),
]);

/** What somebody of the team said, sealed. */
const saidSchema = z.object({ byId: z.string(), is: z.literal("said"), words: z.string() });
export type Said = z.infer<typeof saidSchema>;

/** A step somebody took that didn't help, kept when the talk goes on to another. */
const triedSchema = z.object({ is: z.literal("tried"), step: z.string() });

/**
 * On a step somebody left for a day of their own. Nobody took it yet, so `lookAgainOn` is the day it's to be done, and
 * without this it's the day somebody asks if it helped.
 */
const forDaySchema = z.object({ is: z.literal("forDay") });

export const FOR_DAY = { is: "forDay" } as const satisfies z.infer<typeof forDaySchema>;

const isForDayMark = (one: unknown) => forDaySchema.safeParse(one).success;

export function isForDay({ seen }: Pick<Concern, "seen">): boolean {
  return z
    .array(z.unknown())
    .parse(seen)
    .some((one) => isForDayMark(one));
}

/** What was seen, once the step isn't waiting for its day anymore. */
export function withoutDay({ seen }: Pick<Concern, "seen">) {
  return toJson(
    z
      .array(z.unknown())
      .parse(seen)
      .filter((one) => !isForDayMark(one)),
  );
}

export function readSeen({ seen }: Pick<Concern, "seen">): Seen[] {
  return z
    .array(z.unknown())
    .parse(seen)
    .flatMap((one) => seenSchema.safeParse(one).data ?? []);
}

export function readSaid({ seen }: Pick<Concern, "seen">): Said[] {
  return z
    .array(z.unknown())
    .parse(seen)
    .flatMap((one) => saidSchema.safeParse(one).data ?? []);
}

/** The steps the team really took in these talks, first to last. One that was only planned isn't here. */
export function listStepsTaken(
  talks: readonly Pick<Concern, "helped" | "lookAgainOn" | "nextStep" | "seen">[],
): string[] {
  const steps = talks.flatMap(({ helped, lookAgainOn, nextStep, seen }) => [
    ...z
      .array(z.unknown())
      .parse(seen)
      .flatMap((one) => triedSchema.safeParse(one).data?.step ?? []),
    ...(nextStep && ((lookAgainOn && !isForDay({ seen })) || helped) ? [nextStep] : []),
  ]);

  return [...new Set(steps)];
}

/** The last talk about each thing, with whoever's. */
export async function readTalked(db: SchoolsDb, personId?: string): Promise<TalkedAbout> {
  const { closedAt, personId: ofPerson, why } = tables.concerns;

  const closed = await db
    .selectDistinctOn([ofPerson, why])
    .from(tables.concerns)
    .where(
      matching.concerns({
        closedAt: { isNotNull: true },
        ...(personId !== undefined && { personId }),
        why: { in: [...RULES] },
      }),
    )
    .orderBy(ofPerson, why, desc(closedAt));

  return new Map(
    [...Map.groupBy(closed, (concern) => concern.personId)].map(([id, own]) => [
      id,
      Object.fromEntries(
        own.flatMap((concern): [Rule, { at: Date; seen: Seen[] }][] => {
          const rule = toRule(concern.why);

          return rule && concern.closedAt
            ? [[rule, { at: concern.closedAt, seen: readSeen(concern) }]]
            : [];
        }),
      ),
    ]),
  );
}

export function listOpenTalks(db: SchoolsDb, personId?: string) {
  return db.query.concerns.findMany({
    orderBy: { createdAt: "asc" },
    where: {
      closedAt: { isNull: true },
      ...(personId !== undefined && { personId }),
      why: { in: [...TALKS] },
    },
  });
}

/** Two people of the meeting may press at once, and what they press is one student's. */
export async function holdTalks(db: SchoolsDb, personId: string) {
  await db.execute(
    sql`SELECT id FROM school_people WHERE id = ${personId}::uuid FOR NO KEY UPDATE`,
  );

  return listOpenTalks(db, personId);
}

/**
 * A student's open talks, with a row for each thing the rules see now, as they see it. A row is written only
 * here, when somebody does something about it, so nothing is on record about a child nobody talked about.
 */
export async function openTalks({
  db,
  now,
  personId,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: SchoolFacts;
}) {
  const open = await holdTalks(db, personId);
  const talked = await readTalked(db, personId);
  const noticed = await readNoticed({ db, now, personId, school, talked });
  const known = new Set(open.map(({ why }) => why));
  const news = (noticed.get(personId) ?? []).filter(({ is }) => !known.has(is));

  if (news.length === 0) {
    return open;
  }

  if (news.length > 0) {
    await db
      .insert(tables.concerns)
      .values(
        news.map((seen) => ({
          createdAt: now,
          id: randomUUIDv7(),
          personId,
          seen: toJson([seen]),
          why: seen.is,
        })),
      )
      .onConflictDoNothing();
  }

  return listOpenTalks(db, personId);
}

const readAll = ({ seen }: Pick<Concern, "seen">) => z.array(z.unknown()).parse(seen);

/** Added to what the team already said, when somebody put this student on the list before and nothing was decided. */
export async function addSaid({
  db,
  now,
  personId,
  said,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  said: Said | null;
}): Promise<void> {
  const open = await holdTalks(db, personId);
  const talk = open.find(({ nextStep, why }) => why === TALK && nextStep === null);
  const seen = toJson([...(talk ? readAll(talk) : []), ...(said ? [said] : [])]);

  if (talk) {
    foundRow(
      await db
        .update(tables.concerns)
        .set({ seen })
        .where(eq(tables.concerns.id, talk.id))
        .returning({ id: tables.concerns.id }),
    );

    return;
  }

  await db
    .insert(tables.concerns)
    .values({ createdAt: now, id: randomUUIDv7(), personId, seen, why: TALK });
}

/**
 * Puts a concern back with nothing decided, and its step among those that were tried. What somebody added about the
 * same thing meanwhile goes on with it, since it's one thing to talk about.
 */
export async function putBack(db: SchoolsDb, concern: Concern): Promise<void> {
  const { helped, id, nextStep, personId, why } = concern;

  const added = await db.query.concerns.findFirst({
    where: {
      closedAt: { isNull: true },
      id: { ne: id },
      nextStep: { isNull: true },
      personId,
      why,
    },
  });

  if (added) {
    foundRow(
      await db
        .delete(tables.concerns)
        .where(eq(tables.concerns.id, added.id))
        .returning({ id: tables.concerns.id }),
    );
  }

  foundRow(
    await db
      .update(tables.concerns)
      .set({
        closedAt: null,
        helped: nextStep ? false : helped,
        lookAgainOn: null,
        nextStep: null,
        ownerId: null,
        seen: toJson([
          ...readAll(concern),
          ...(nextStep ? [{ is: "tried", step: nextStep }] : []),
          ...(added ? readAll(added) : []),
        ]),
      })
      .where(eq(tables.concerns.id, id))
      .returning({ id: tables.concerns.id }),
  );
}
