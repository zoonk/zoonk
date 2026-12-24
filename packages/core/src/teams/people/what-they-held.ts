import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SystemDb, systemDb } from "../access/system-db";
import { getCompanyDay, toIsoDay } from "../required/_utils/today";

const HANDED = ["answererId", "keeperId", "otherAnswererId"] as const;
const ROLES = ["learns", "writes", "runs", "owns"] as const;

const idSchema = uuidSchema();

/** Something of theirs, and whom it went to. Null: to nobody. */
const movedSchema = z.object({ id: idSchema, to: idSchema.nullable() });

/** What leaving took from somebody, by id, kept with the line that says they were taken out. */
const heldSchema = z.object({
  /** Whom they were the buddy of. */
  buddyOf: z.array(z.object({ id: idSchema, until: z.iso.date().nullable() })),
  checks: z.array(movedSchema),
  /** What they kept right or answered about. */
  courses: z.array(movedSchema.extend({ as: z.enum(HANDED) })),
  /** The teams they led, with whoever led them too. */
  leads: z.array(z.object({ groupId: idSchema, others: z.array(idSchema) })),
  /** The last day somebody had set for them. */
  leavesOn: z.iso.date().nullable(),
  links: z.array(idSchema),
  /** What waited for their answer. */
  notes: z.array(movedSchema),
  /** The instant their links stopped. */
  stoppedAt: z.iso.datetime(),
  /** What they hadn't begun, which leaves their list: its day, and whether somebody excused them from it. */
  works: z.array(
    z.object({
      assignmentId: idSchema,
      dueOn: z.iso.date().nullable(),
      excusedUntil: z.iso.date().nullable(),
      excusedWhy: z.string().nullable(),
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

function toDay(date: Date | null | undefined): string | null {
  return date ? toIsoDay(date) : null;
}

function idsOf(rows: readonly { id: string }[]) {
  return { id: { in: rows.map(({ id }) => id) } };
}

/** Read before somebody leaves, and again right after: `finish` says where each thing went. */
export async function readHeld(
  tx: TransactionClient,
  { now, organizationId, personId }: Person,
): Promise<{ finish: () => Promise<Held> }> {
  const db = systemDb(tx, organizationId);

  const [person, works, trainings, assignments, notes, buddyOf, led, links] = await Promise.all([
    db.teamsPerson.findFirst({ select: { leavesOn: true }, where: { id: personId } }),
    db.teamsWork.findMany({
      select: { assignmentId: true, dueOn: true, excusedUntil: true, excusedWhy: true },
      where: { doneOn: null, personId, startedOn: null },
    }),
    db.teamsTraining.findMany({
      where: {
        OR: [{ answererId: personId }, { keeperId: personId }, { otherAnswererId: personId }],
      },
    }),
    db.teamsAssignment.findMany({ select: { id: true }, where: { checkerId: personId } }),
    db.teamsNote.findMany({ select: { id: true }, where: { answeredAt: null, toId: personId } }),
    db.teamsPerson.findMany({
      select: { buddyUntil: true, id: true },
      where: { buddyId: personId },
    }),
    db.teamsGroupPerson.findMany({
      include: { group: { include: { people: { where: { leads: true } } } } },
      where: { leads: true, personId },
    }),
    db.teamsLink.findMany({ select: { id: true }, where: { madeById: personId, stoppedAt: null } }),
  ]);

  const gone = await db.teamsHistory.findMany({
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
        db.teamsTraining.findMany({ where: idsOf(trainings) }),
        db.teamsAssignment.findMany({
          select: { checkerId: true, id: true },
          where: idsOf(assignments),
        }),
        db.teamsNote.findMany({ select: { id: true, toId: true }, where: idsOf(notes) }),
      ]);

      return {
        buddyOf: buddyOf.map(({ buddyUntil, id }) => ({ id, until: toDay(buddyUntil) })),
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
        leavesOn: toDay(person?.leavesOn),
        links: links.map(({ id }) => id),
        notes: told.map(({ id, toId }) => ({ id, to: toId })),
        stoppedAt: now.toISOString(),
        works: works.map(({ dueOn, excusedUntil, ...work }) => ({
          ...work,
          dueOn: toDay(dueOn),
          excusedUntil: toDay(excusedUntil),
        })),
      };
    },
  };
}

/** What the history says of somebody's place there. Only the last of them counts. */
const ABOUT_THEIR_PLACE = ["bringBackPerson", "changeRole", "takeOutPerson"] as const;

export type TakenOut = z.output<typeof takenOutSchema> & {
  /** Taken out the same day, so bringing them back undoes that press. */
  isToday: boolean;
};

/** What the press that took them out took from them. Null when they left another way, such as by their last day. */
export async function readTakenOut(
  tx: TransactionClient,
  { now, organizationId, personId }: Person,
): Promise<TakenOut | null> {
  const db = systemDb(tx, organizationId);

  const [company, entry, stay] = await Promise.all([
    db.teamsCompany.findFirstOrThrow({ select: { timeZone: true } }),
    db.teamsHistory.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      where: { aboutId: personId, what: { in: [...ABOUT_THEIR_PLACE] } },
    }),
    db.teamsStay.findFirst({ orderBy: { fromDay: "desc" }, where: { personId } }),
  ]);

  const taken = takenOutSchema.safeParse(entry?.before).data;

  // Back since, or given another role, what an earlier press took says nothing of now.
  if (entry?.what !== "takeOutPerson" || !taken) {
    return null;
  }

  const day = getCompanyDay(company, entry.createdAt);

  // An older press isn't how they left this time.
  if (stay?.toDay && Number(stay.toDay) !== Number(day)) {
    return null;
  }

  return { ...taken, isToday: Number(day) === Number(getCompanyDay(company, now)) };
}

/** The teams where whoever leads now led then, or nobody does. A lead chosen since stays the only one. */
async function giveBackTeams(
  db: SystemDb,
  { held, personId }: { held: Held; personId: string },
): Promise<string[]> {
  const leading = await db.teamsGroupPerson.findMany({
    where: { groupId: { in: held.leads.map(({ groupId }) => groupId) }, leads: true },
  });

  const same = held.leads.flatMap(({ groupId, others }) =>
    leading.every((lead) => lead.groupId !== groupId || others.includes(lead.personId))
      ? [groupId]
      : [],
  );

  const back = await db.teamsGroupPerson.updateManyAndReturn({
    data: { leads: true },
    where: { groupId: { in: same }, personId },
  });

  return back.map(({ groupId }) => groupId);
}

/** Gives back what leaving handed over, where nobody chose again since. It answers which teams they lead. */
export async function giveBack(
  tx: TransactionClient,
  { held, organizationId, personId }: { held: Held; organizationId: string; personId: string },
): Promise<string[]> {
  const db = systemDb(tx, organizationId);
  const { buddyOf, checks, courses, leavesOn, links, notes, stoppedAt, works } = held;

  await Promise.all([
    db.teamsPerson.updateMany({
      data: { leavesOn: leavesOn && new Date(leavesOn) },
      where: { id: personId },
    }),
    ...works.map(({ assignmentId, dueOn, excusedUntil, excusedWhy }) =>
      db.teamsWork.updateMany({
        data: {
          dueOn: dueOn && new Date(dueOn),
          excusedUntil: excusedUntil && new Date(excusedUntil),
          excusedWhy,
        },
        // Given a new day while they were out, it keeps that one.
        where: {
          assignment: { updatedAt: { lte: new Date(stoppedAt) } },
          assignmentId,
          doneOn: null,
          personId,
          startedOn: null,
        },
      }),
    ),
    ...checks.map(({ id, to }) =>
      db.teamsAssignment.updateMany({
        data: { checkerId: personId },
        where: { checkerId: to, id },
      }),
    ),
    ...notes.map(({ id, to }) =>
      db.teamsNote.updateMany({
        data: { toId: personId },
        where: { answeredAt: null, id, toId: to },
      }),
    ),
    ...buddyOf.map(({ id, until }) =>
      db.teamsPerson.updateMany({
        data: { buddyId: personId, buddyUntil: until && new Date(until) },
        where: { buddyId: null, id, leftOn: null },
      }),
    ),
    db.teamsLink.updateMany({
      data: { stoppedAt: null },
      where: { id: { in: links }, stoppedAt: new Date(stoppedAt) },
    }),
    // Whoever asked them something was to hear they left, which isn't so anymore.
    db.teamsMessage.deleteMany({
      where: { about: { in: notes.map(({ id }) => id) }, kind: "answer", sentAt: null },
    }),
  ]);

  // One course may be theirs in two ways, so one write at a time.
  await courses.reduce<Promise<unknown>>(async (earlier, { as, id, to }) => {
    await earlier;
    return db.teamsTraining.updateMany({ data: { [as]: personId }, where: { [as]: to, id } });
  }, Promise.resolve());

  return giveBackTeams(db, { held, personId });
}
