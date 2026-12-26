import "server-only";
import { type Filter, foundRow, tables } from "@zoonk/db";
import { getClock } from "../../../requirements/clocks";
import { findLawCard } from "../../../requirements/requirements";
import { type PeopleDb } from "../../access/company-db";
import { dropUnbegun } from "../../work/_utils/drop-unbegun";
import { readPlacedCompany, toPersonFacts } from "../law-facts";

type Room = {
  db: PeopleDb;
  giverId: string;
  /** Of the people its law names, whom this class was for. Null: its law names only one, or none. */
  lawGroup: string | null;
  personIds: readonly string[];
  training: { cardId: string | null; id: string };
};

type Asked = Pick<Room, "lawGroup" | "personIds"> & { trainingId: string };

/** What stands for that group: a class for it alone, or a course given to them as that group. */
function forGroup(lawGroup: string | null): Filter<"teamsWorks"> {
  const isNobodys = { lawGroup: { isNull: true as const } };

  return lawGroup === null
    ? {}
    : { OR: [{ lawGroup }, { ...isNobodys, assignment: { OR: [isNobodys, { lawGroup }] } }] };
}

/**
 * `once`: without whoever has it from that same day, since it's the same class, sent again because its answer got
 * lost. They're held already, so two at once are one class too. `later`: whoever took it since, so what they have
 * to do now is another time.
 */
async function sortWhoWasThere(
  db: PeopleDb,
  { lawGroup, personIds, taughtOn, trainingId }: Asked & { taughtOn: Date },
): Promise<{ later: string[]; once: string[] }> {
  const people = await db.query.teamsPeople.findMany({
    columns: { id: true, userId: true },
    where: { id: { in: [...personIds] } },
  });

  const nowOf = await db.findEarlier(people);
  const theirs = { personId: { in: [...personIds] }, trainingId } satisfies Filter<"teamsWorks">;

  const records = {
    ...(lawGroup !== null && { AND: [{ OR: [{ lawGroup: { isNull: true } }, { lawGroup }] }] }),
    correctedBy: false,
    personId: { in: [...personIds, ...nowOf.keys()] },
    trainingId,
  } satisfies Filter<"teamsProofs">;

  const [same, before, since] = await Promise.all([
    db.query.teamsWorks.findMany({
      columns: { personId: true },
      where: {
        ...theirs,
        AND: [forGroup(lawGroup)],
        OR: [
          { doneOn: { eq: taughtOn } },
          { doneOn: { isNotNull: true }, taughtOn: { eq: taughtOn } },
        ],
      },
    }),
    // Their work goes a month after they leave, and its record stays.
    db.query.teamsProofs.findMany({
      columns: { personId: true },
      where: {
        ...records,
        OR: [{ doneOn: { eq: taughtOn } }, { taughtOn: { eq: taughtOn } }],
        personId: { in: [...nowOf.keys()] },
        source: { in: ["here", "inPerson"] },
      },
    }),
    db.query.teamsProofs.findMany({
      columns: { personId: true },
      where: { ...records, doneOn: { gt: taughtOn } },
    }),
  ]);

  const toNow = ({ personId }: { personId: string }) => nowOf.get(personId) ?? personId;
  const has = new Set([...same, ...before].map((row) => toNow(row)));
  const tookSince = new Set(since.map((row) => toNow(row)));
  const once = personIds.filter((id) => !has.has(id));
  return { later: once.filter((id) => tookSince.has(id)), once };
}

function findOpen(
  db: PeopleDb,
  { lawGroup, personIds, trainingId }: Asked,
): Promise<{ id: string; personId: string }[]> {
  return db.query.teamsWorks.findMany({
    columns: { id: true, personId: true },
    orderBy: { personId: "asc" },
    where: {
      AND: [forGroup(lawGroup)],
      doneOn: { isNull: true },
      kind: "training",
      personId: { in: [...personIds] },
      trainingId,
    },
  });
}

/** Whoever wasn't given it, or already had it, gets a round now. */
async function openRound({ db, giverId, lawGroup, personIds, training }: Room): Promise<void> {
  const trainingId = training.id;
  const have = await findOpen(db, { lawGroup, personIds, trainingId });

  const given = new Set(have.map(({ personId }) => personId));
  const without = personIds.filter((id) => !given.has(id));

  if (without.length === 0) {
    return;
  }

  const company = await readPlacedCompany(db);
  const card = training.cardId ? findLawCard(training.cardId) : null;

  const assignment = foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({
        apart: lawGroup !== null,
        everyMonths:
          card &&
          getClock(card, toPersonFacts(company, { card, lawGroup, leads: false })).everyMonths,
        givenById: giverId,
        kind: "training",
        lawGroup,
        trainingId,
        whoeverJoins: false,
      })
      .returning(),
  );

  await db
    .insert(tables.teamsAssignmentTargets)
    .values(without.map((personId) => ({ assignmentId: assignment.id, personId })));

  await db
    .insert(tables.teamsWorks)
    .values(
      without.map((personId) => ({
        assignmentId: assignment.id,
        kind: "training",
        lawGroup,
        personId,
        trainingId,
      })),
    )
    .onConflictDoNothing();
}

type Opened = { began: string[]; later: string[]; works: { id: string; personId: string }[] };

/** The works one class finishes for one group, and whoever took it since and already began the next time. */
export async function openClass(room: Room, taughtOn: Date): Promise<Opened> {
  const { db, lawGroup, personIds, training } = room;
  const asked = { lawGroup, trainingId: training.id };
  const { later, once } = await sortWhoWasThere(db, { ...asked, personIds, taughtOn });

  await dropUnbegun(db, { ...asked, personIds: later });
  const began = await findOpen(db, { ...asked, personIds: later });
  const nextTime = new Set(began.map(({ personId }) => personId));
  const there = once.filter((id) => !nextTime.has(id));

  await openRound({ ...room, personIds: there });
  return { began: [...nextTime], later, works: await findOpen(db, { ...asked, personIds: there }) };
}

/** For each of the groups it was for, one after another: a course given to one may be what the class finishes. */
export function openClasses(
  room: Omit<Room, "lawGroup">,
  { lawGroups, taughtOn }: { lawGroups: readonly string[]; taughtOn: Date },
): Promise<Opened> {
  const groups = lawGroups.length > 0 ? [...new Set(lawGroups)] : [null];

  return groups.reduce<Promise<Opened>>(
    async (earlier, lawGroup) => {
      const before = await earlier;
      const now = await openClass({ ...room, lawGroup }, taughtOn);

      return {
        began: [...new Set([...before.began, ...now.began])],
        later: [...new Set([...before.later, ...now.later])],
        works: [...before.works, ...now.works],
      };
    },
    Promise.resolve({ began: [], later: [], works: [] }),
  );
}
