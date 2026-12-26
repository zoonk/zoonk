import { type TeamsPerson, eq, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { omitKeys } from "@zoonk/utils/records";
import { inTurn } from "../../../_utils/in-turn";
import { type SystemDb } from "../../access/system-db";
import { type Made, type Member, agreedSchema, madeSchema } from "./list-contract";

type Moved = { from: string; to: string };

/** Not the name, which whoever joined the two said. */
const FACTS = ["email", "language", "number", "place"] as const;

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

type Changed = Made["changed"][number];

/**
 * A list may have changed both entries of somebody. Where it wrote the same in each, they go back to what either had
 * before, since that's what the one that stays would have without it.
 */
function joinChanged(changed: readonly Changed[]): Changed[] {
  return [...Map.groupBy(changed, ({ id }) => id).values()].flatMap((theirs) =>
    theirs.reduce<Changed[]>((earlier, one) => {
      const same = Object.keys(one.after).filter((key) =>
        earlier.some(({ after }) => Reflect.get(after, key) === Reflect.get(one.after, key)),
      );

      const filled = earlier.map(({ before, ...other }) => ({
        ...other,
        before: Object.fromEntries(
          Object.entries(before).map(([key, value]) => [
            key,
            value ?? (same.includes(key) ? Reflect.get(one.before, key) : value),
          ]),
        ),
      }));

      return [
        ...filled,
        { ...one, after: omitKeys(one.after, same), before: omitKeys(one.before, same) },
      ];
    }, []),
  );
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
  {
    lists,
    moved,
    toMade,
  }: { lists: readonly List[]; moved: Moved; toMade: (made: Made, listId: string) => Made },
): Promise<void> {
  await inTurn(lists, ({ agreed, id, made }) => {
    const rows = renameInAgreed(agreed, moved);

    return db
      .update(tables.teamsImports)
      .set({ made: toMade(made, id), ...(rows && { rows }) })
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
function toChanged({ gone, kept }: { gone: TeamsPerson; kept: TeamsPerson }): Changed {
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

/** An email somebody's account never came by is no one to go back to, so undoing leaves them the one they had. */
function toTheirs(one: Changed, { gone, kept }: { gone: TeamsPerson; kept: TeamsPerson }): Changed {
  return one.id === gone.id && kept.userId !== null
    ? {
        ...one,
        before: { ...one.before, ...("email" in one.before && { email: kept.email }) },
        hadCome: true,
      }
    : one;
}

const keysOf = (members: readonly Member[]) => new Set(members.map((member) => keyOf(member)));

/**
 * Two entries become one, and what a list did to the one that goes is the other's to undo. A team either had with no
 * list's help is theirs, and stays. One that a list gave each of them goes with the later list. Call it while both are
 * still in their teams.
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
  const joined = keysOf(lists.flatMap(({ made }) => made.joined));

  const given = keysOf(
    lists.flatMap(({ made }) => [...made.joined.filter(({ leads }) => leads), ...made.promoted]),
  );

  const ownTeams = new Set(
    members.filter((member) => !joined.has(keyOf(member))).map(({ groupId }) => groupId),
  );

  const ownLeads = new Set(
    members
      .filter((member) => member.leads && !given.has(keyOf(member)))
      .map(({ groupId }) => groupId),
  );

  const lastOf = new Map(
    lists.flatMap(({ id, made }) =>
      renameInMade(made, moved).joined.map((member) => [keyOf(member), id] as const),
    ),
  );

  const isTheirs = ({ personId }: Member) => personId === kept.id;
  const isOwnTeam = (one: Member) => isTheirs(one) && ownTeams.has(one.groupId);

  await saveLists(db, {
    lists,
    moved,
    toMade: (made, listId) => {
      const theirs = { ...made, changed: made.changed.map((one) => toTheirs(one, { gone, kept })) };
      const next = renameInMade(theirs, moved);

      const isToUndo = (one: Member) =>
        !isTheirs(one) || (!isOwnTeam(one) && lastOf.get(keyOf(one)) === listId);

      // Whoever stays in a team still stops leading it.
      const leading = [
        ...next.promoted,
        ...next.joined.filter((one) => one.leads && !isToUndo(one)),
      ];

      return {
        ...next,
        changed: joinChanged([
          ...next.changed,
          ...(made.added.includes(gone.id) ? [toChanged({ gone, kept })] : []),
        ]),
        joined: next.joined.filter((one) => isToUndo(one)),
        promoted: leading.filter((one) => !isTheirs(one) || !ownLeads.has(one.groupId)),
      };
    },
  });
}
