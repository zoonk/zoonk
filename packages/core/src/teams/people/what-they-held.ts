import "server-only";
import { type Filter, type TransactionClient, desc, foundRow, sameAs, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { inTurn } from "../../_utils/in-turn";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { getCompanyDay } from "../required/_utils/today";

const HANDED = ["answererId", "keeperId", "otherAnswererId"] as const;
const ROLES = ["learns", "writes", "runs", "owns"] as const;

const idSchema = uuidSchema();

const movedSchema = z.object({ id: idSchema, to: idSchema.nullable() });

const givenBySchema = z.object({
  dueInDays: z.int().nullable(),
  dueInMonths: z.int().nullable().default(null),
  dueOn: z.iso.date().nullable(),
});

const heldSchema = z.object({
  buddyOf: z.array(z.object({ id: idSchema, until: z.iso.date().nullable() })),
  checks: z.array(movedSchema),
  courses: z.array(movedSchema.extend({ as: z.enum(HANDED) })),
  leads: z.array(z.object({ groupId: idSchema, others: z.array(idSchema) })),
  leavesOn: z.iso.date().nullable(),
  links: z.array(idSchema),
  notes: z.array(movedSchema),
  roleSince: z.iso.date().nullable().default(null),
  stoppedAt: z.iso.datetime(),
  works: z.array(
    z.object({
      assignmentId: idSchema,
      dueOn: z.iso.date().nullable(),
      excusedUntil: z.iso.date().nullable(),
      excusedWhy: z.string().nullable(),
      /** When everybody given it had to have it done, so a day somebody chose since stays. */
      givenBy: givenBySchema,
      isDayPicked: z.boolean().default(false),
    }),
  ),
});

export type Held = z.output<typeof heldSchema>;

const takenOutSchema = z.object({ held: heldSchema, role: z.enum(ROLES) });

type Person = { now: Date; organizationId: string; personId: string };

function toCourses(
  trainings: readonly (Record<(typeof HANDED)[number], string | null> & { id: string })[],
  personId: string,
) {
  return trainings.flatMap((training) =>
    HANDED.flatMap((as) => (training[as] === personId ? [{ as, id: training.id }] : [])),
  );
}

function idsOf(rows: readonly { id: string }[]) {
  return { id: { in: rows.map(({ id }) => id) } } satisfies Filter<"teamsTrainings">;
}

/** Call it before somebody leaves, and `finish` right after: it says where each thing went. */
export async function readHeld(
  tx: TransactionClient,
  { now, organizationId, personId }: Person,
): Promise<{ finish: () => Promise<Held> }> {
  const db = systemDb(tx, organizationId);

  const [person, works, trainings, assignments, notes, buddyOf, led, links] = await Promise.all([
    db.query.teamsPeople.findFirst({
      columns: { leavesOn: true, roleSince: true },
      where: { id: personId },
    }),
    db.query.teamsWorks.findMany({
      columns: {
        assignmentId: true,
        dueOn: true,
        excusedUntil: true,
        excusedWhy: true,
        isDayPicked: true,
      },
      where: { doneOn: { isNull: true }, personId, startedOn: { isNull: true } },
      with: { assignment: { columns: { dueInDays: true, dueInMonths: true, dueOn: true } } },
    }),
    db.query.teamsTrainings.findMany({
      where: {
        OR: [{ answererId: personId }, { keeperId: personId }, { otherAnswererId: personId }],
      },
    }),
    db.query.teamsAssignments.findMany({ columns: { id: true }, where: { checkerId: personId } }),
    db.query.teamsNotes.findMany({
      columns: { id: true },
      where: { answeredAt: { isNull: true }, toId: personId },
    }),
    db.query.teamsPeople.findMany({
      columns: { buddyUntil: true, id: true },
      where: { buddyId: personId },
    }),
    db.query.teamsGroupPeople.findMany({
      where: { leads: true, personId },
      with: { group: { with: { people: { where: { leads: true } } } } },
    }),
    db.query.teamsLinks.findMany({
      columns: { id: true },
      where: { madeById: personId, stoppedAt: { isNull: true } },
    }),
  ]);

  const gone = await db.query.teamsHistories.findMany({
    where: { createdAt: { gt: new Date(now.getTime() - MS_PER_DAY) }, what: "takeOutPerson" },
  });

  const mine = toCourses(trainings, personId);

  /** Whoever led it and was taken out just before. Back first, they aren't somebody chosen since. */
  const ledUntilToday = (groupId: string) =>
    gone.flatMap(({ aboutId, before }) =>
      aboutId &&
      takenOutSchema.safeParse(before).data?.held.leads.some((lead) => lead.groupId === groupId)
        ? [aboutId]
        : [],
    );

  return {
    finish: async () => {
      const [after, checked, told] = await Promise.all([
        db.query.teamsTrainings.findMany({ where: idsOf(trainings) }),
        db.query.teamsAssignments.findMany({
          columns: { checkerId: true, id: true },
          where: idsOf(assignments),
        }),
        db.query.teamsNotes.findMany({ columns: { id: true, toId: true }, where: idsOf(notes) }),
      ]);

      return {
        buddyOf: buddyOf.map(({ buddyUntil, id }) => ({
          id,
          until: buddyUntil && toIsoDay(buddyUntil),
        })),
        checks: checked.map(({ checkerId, id }) => ({ id, to: checkerId })),
        courses: mine.map(({ as, id }) => ({
          as,
          id,
          to: after.find((training) => training.id === id)?.[as] ?? null,
        })),
        leads: led.map(({ group, groupId }) => ({
          groupId,
          others: [
            ...group.people.map((other) => other.personId),
            ...ledUntilToday(groupId),
          ].filter((id) => id !== personId),
        })),
        leavesOn: person?.leavesOn ? toIsoDay(person.leavesOn) : null,
        links: links.map(({ id }) => id),
        notes: told.map(({ id, toId }) => ({ id, to: toId })),
        roleSince: person?.roleSince ? toIsoDay(person.roleSince) : null,
        stoppedAt: now.toISOString(),
        works: works.map(({ assignment, dueOn, excusedUntil, ...work }) => ({
          ...work,
          dueOn: dueOn && toIsoDay(dueOn),
          excusedUntil: excusedUntil && toIsoDay(excusedUntil),
          givenBy: {
            dueInDays: assignment.dueInDays,
            dueInMonths: assignment.dueInMonths,
            dueOn: assignment.dueOn && toIsoDay(assignment.dueOn),
          },
        })),
      };
    },
  };
}

const ABOUT_THEIR_PLACE = ["bringBackPerson", "changeRole", "takeOutPerson"] as const;

export type TakenOut = z.output<typeof takenOutSchema> & { isToday: boolean };

export async function readTakenOut(
  tx: TransactionClient,
  { now, organizationId, personId }: Person,
): Promise<TakenOut | null> {
  const db = systemDb(tx, organizationId);

  const [company, entry, stay] = await Promise.all([
    db.query.teamsCompanies.findFirst({ columns: { timeZone: true } }).then(foundRow),
    db.query.teamsHistories.findFirst({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { aboutId: personId, what: { in: [...ABOUT_THEIR_PLACE] } },
    }),
    db.query.teamsStays.findFirst({ orderBy: { fromDay: "desc" }, where: { personId } }),
  ]);

  const taken = takenOutSchema.safeParse(entry?.before).data;

  // Back since, or given another role, what an earlier press took says nothing of now.
  if (entry?.what !== "takeOutPerson" || !taken) {
    return null;
  }

  const day = getCompanyDay(company, entry.createdAt);

  // They were there after it, so that press isn't how they left this time. Whoever only waited has an older day, or none.
  if (stay?.toDay && stay.toDay > day) {
    return null;
  }

  return { ...taken, isToday: Number(day) === Number(getCompanyDay(company, now)) };
}

async function giveBackTeams(
  db: SystemDb,
  { held, personId }: { held: Held; personId: string },
): Promise<string[]> {
  const leading = await db.query.teamsGroupPeople.findMany({
    where: { groupId: { in: held.leads.map(({ groupId }) => groupId) }, leads: true },
  });

  const same = held.leads.flatMap(({ groupId, others }) =>
    leading.every((lead) => lead.groupId !== groupId || others.includes(lead.personId))
      ? [groupId]
      : [],
  );

  const back = await db
    .update(tables.teamsGroupPeople)
    .set({ leads: true })
    .where(matching.teamsGroupPeople({ groupId: { in: [...same] }, personId }))
    .returning();

  return back.map(({ groupId }) => groupId);
}

export function toDate(text: string | null): Date | null {
  return text ? new Date(text) : null;
}

/** Only where nobody chose again since. It answers which teams they lead. */
export async function giveBack(
  tx: TransactionClient,
  { held, organizationId, personId }: { held: Held; organizationId: string; personId: string },
): Promise<string[]> {
  const db = systemDb(tx, organizationId);
  const { buddyOf, checks, courses, links, notes, stoppedAt, works } = held;

  await inTurn(works, ({ assignmentId, dueOn, excusedUntil, excusedWhy, givenBy, isDayPicked }) =>
    db
      .update(tables.teamsWorks)
      .set({ dueOn: toDate(dueOn), excusedUntil: toDate(excusedUntil), excusedWhy, isDayPicked })
      .where(
        matching.teamsWorks({
          assignment: {
            dueInDays: sameAs(givenBy.dueInDays),
            dueInMonths: sameAs(givenBy.dueInMonths),
            dueOn: sameAs(toDate(givenBy.dueOn)),
            stoppedAt: { isNull: true },
          },
          assignmentId,
          doneOn: { isNull: true },
          personId,
          startedOn: { isNull: true },
        }),
      ),
  );

  await inTurn(checks, ({ id, to }) =>
    db
      .update(tables.teamsAssignments)
      .set({ checkerId: personId })
      .where(matching.teamsAssignments({ checkerId: sameAs(to), id })),
  );

  await inTurn(notes, ({ id, to }) =>
    db
      .update(tables.teamsNotes)
      .set({ toId: personId })
      .where(matching.teamsNotes({ answeredAt: { isNull: true }, id, toId: sameAs(to) })),
  );

  await inTurn(buddyOf, ({ id, until }) =>
    db
      .update(tables.teamsPeople)
      .set({ buddyId: personId, buddyUntil: toDate(until) })
      .where(matching.teamsPeople({ buddyId: { isNull: true }, id, leftOn: { isNull: true } })),
  );

  await db
    .update(tables.teamsLinks)
    .set({ stoppedAt: null })
    .where(matching.teamsLinks({ id: { in: [...links] }, stoppedAt: { eq: new Date(stoppedAt) } }));

  // Whoever asked them something was to hear they left, which isn't so anymore.
  await db
    .delete(tables.teamsMessages)
    .where(
      matching.teamsMessages({
        about: { in: notes.map(({ id }) => id) },
        kind: "answer",
        sentAt: { isNull: true },
      }),
    );

  // One course may be theirs in two ways, so one write at a time.
  await courses.reduce<Promise<unknown>>(async (earlier, { as, id, to }) => {
    await earlier;

    return db
      .update(tables.teamsTrainings)
      .set({ [as]: personId })
      .where(matching.teamsTrainings({ [as]: sameAs(to), id }));
  }, Promise.resolve());

  return giveBackTeams(db, { held, personId });
}
