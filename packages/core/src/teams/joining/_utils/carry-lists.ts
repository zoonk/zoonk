import { type TeamsPerson, eq, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { inTurn } from "../../../_utils/in-turn";
import { type SystemDb } from "../../access/system-db";
import { type Made, type Member, agreedSchema, madeSchema } from "./list-contract";

type Moved = { from: string; to: string };

const FACTS = ["email", "language", "name", "number", "place"] as const;

const keyOf = ({ groupId, personId }: Pick<Member, "groupId" | "personId">) =>
  `${groupId}:${personId}`;

/** What a list did to one entry, as done to the other. Whoever is there again was brought back by hand since. */
export function renameInMade(made: Made, { from, to }: Moved): Made {
  const nameNow = (id: string) => (id === from ? to : id);

  const rename = (members: readonly Member[]): Member[] => [
    ...new Map(
      members
        .map((member) => ({ ...member, personId: nameNow(member.personId) }))
        .map((member) => [keyOf(member), member]),
    ).values(),
  ];

  return {
    ...made,
    changed: made.changed.map((one) => ({ ...one, id: nameNow(one.id) })),
    ended: made.ended.filter(({ id }) => id !== from),
    joined: rename(made.joined),
    left: rename(made.left),
    promoted: rename(made.promoted),
  };
}

type List = { agreed: unknown; id: string; made: Made };

async function readLists(db: SystemDb): Promise<List[]> {
  const lists = await db.query.teamsImports.findMany({
    orderBy: { id: "asc" },
    where: { kind: "people", made: { isNotNull: true } },
  });

  return lists.flatMap(({ id, made, rows }) => {
    const read = madeSchema.safeParse(made);
    return read.success ? [{ agreed: rows, id, made: read.data }] : [];
  });
}

/** What a list still being added has to do to one of them, it does to the other. */
function renameInAgreed(rows: unknown, { from, to }: Moved): object | null {
  const { data } = agreedSchema.safeParse(rows);

  return data?.change.some(({ id }) => id === from)
    ? { ...data, change: data.change.map((one) => (one.id === from ? { ...one, id: to } : one)) }
    : null;
}

async function saveLists(
  db: SystemDb,
  { lists, moved, toMade }: { lists: readonly List[]; moved: Moved; toMade: (made: Made) => Made },
): Promise<void> {
  await inTurn(lists, ({ agreed, id, made }) => {
    const rows = renameInAgreed(agreed, moved);

    return db
      .update(tables.teamsImports)
      .set({ made: toMade(made), ...(rows && { rows }) })
      .where(eq(tables.teamsImports.id, id));
  });
}

/** Somebody the company has under a new entry, which every list that changed the one before means from now on. */
export async function carryListsToNew(db: SystemDb, moved: Moved): Promise<void> {
  const nameNow = (id: string) => (id === moved.from ? moved.to : id);

  await saveLists(db, {
    lists: await readLists(db),
    moved,
    toMade: (made) => renameInMade({ ...made, added: made.added.map((id) => nameNow(id)) }, moved),
  });
}

const factsOf = ({ firstDay, ...person }: TeamsPerson) => ({
  ...Object.fromEntries(FACTS.map((key) => [key, person[key]])),
  firstDay: firstDay && toIsoDay(firstDay),
});

/** Whoever came on their own keeps nothing of a list that added their other entry, once it's undone. */
function toChanged({
  gone,
  kept,
}: {
  gone: TeamsPerson;
  kept: TeamsPerson;
}): Made["changed"][number] {
  const before = factsOf(kept);

  const after = Object.fromEntries(
    Object.entries(factsOf(gone)).filter(
      ([key, value]) => value !== null && value !== Reflect.get(before, key),
    ),
  );

  return {
    after,
    before: Object.fromEntries(Object.keys(after).map((key) => [key, Reflect.get(before, key)])),
    hadCome: true,
    id: kept.id,
  };
}

/**
 * Two entries become one, and what a list did to the one that goes is the other's to undo. A team either had with no
 * help of that list is theirs, and stays. Call it while both are still in their teams.
 */
export async function carryLists(
  db: SystemDb,
  { gone, kept }: { gone: TeamsPerson; kept: TeamsPerson },
): Promise<void> {
  const [lists, members] = await Promise.all([
    readLists(db),
    db.query.teamsGroupPeople.findMany({ where: { personId: { in: [gone.id, kept.id] } } }),
  ]);

  const moved = { from: gone.id, to: kept.id };

  const toMade = (made: Made): Made => {
    const joined = new Set(made.joined.map((member) => keyOf(member)));
    const lead = new Set([...made.joined, ...made.promoted].map((member) => keyOf(member)));
    const own = members.filter((member) => !joined.has(keyOf(member)));
    const ownTeams = new Set(own.map(({ groupId }) => groupId));

    const ownLeads = new Set(
      members.flatMap((member) =>
        member.leads && !lead.has(keyOf(member)) ? [member.groupId] : [],
      ),
    );

    const next = renameInMade(made, moved);

    const isOwn = (teams: ReadonlySet<string>, { groupId, personId }: Member) =>
      personId === kept.id && teams.has(groupId);

    return {
      ...next,
      changed: [
        ...next.changed.map((one) =>
          one.id === kept.id ? { ...one, hadCome: one.hadCome || kept.userId !== null } : one,
        ),
        ...(made.added.includes(gone.id) ? [toChanged({ gone, kept })] : []),
      ],
      joined: next.joined.filter((member) => !isOwn(ownTeams, member)),
      promoted: next.promoted.filter((member) => !isOwn(ownLeads, member)),
    };
  };

  await saveLists(db, { lists, moved, toMade });
}
