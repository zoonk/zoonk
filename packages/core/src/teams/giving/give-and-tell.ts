import "server-only";
import { type TeamsWork, type TransactionClient } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { inTurn } from "../../_utils/in-turn";
import { type SystemDb, systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { IN_A_MONTH } from "../path/_utils/in-a-month";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";

type Told = { about: string; kind: "firstMonth" | "given"; personId: string };

function toTime({ dueOn }: TeamsWork): number {
  return dueOn ? Number(dueOn) : Infinity;
}

function byDay(a: TeamsWork, b: TeamsWork): number {
  return (toTime(a) === toTime(b) ? 0 : toTime(a) - toTime(b)) || a.id.localeCompare(b.id);
}

/** Whoever had some of a month already is told of what's new in it, and not that it begins. */
async function findWhoIsInIt(
  db: SystemDb,
  { pathIds, works }: { pathIds: readonly string[]; works: readonly TeamsWork[] },
): Promise<ReadonlySet<string>> {
  const earlier =
    pathIds.length === 0
      ? []
      : await db.query.teamsWorks.findMany({
          columns: { personId: true },
          where: {
            ...IN_A_MONTH,
            assignment: { pathId: { in: [...pathIds] } },
            id: { notIn: works.map(({ id }) => id) },
            personId: { in: works.map(({ personId }) => personId) },
          },
          with: { assignment: { columns: { pathId: true } } },
        });

  return new Set(earlier.map(({ assignment, personId }) => `${personId}:${assignment.pathId}`));
}

async function pickWhatToTell(
  tx: TransactionClient,
  { organizationId, works }: { organizationId: string; works: readonly TeamsWork[] },
): Promise<Told[]> {
  const db = systemDb(tx, organizationId);

  const [months, there] = await Promise.all([
    db.query.teamsAssignments.findMany({
      columns: { id: true, pathId: true },
      where: {
        id: { in: works.map(({ assignmentId }) => assignmentId) },
        pathId: { isNotNull: true },
      },
    }),
    // Whoever starts on a day ahead hears it from their invitation.
    db.query.teamsStays.findMany({
      columns: { personId: true },
      where: {
        person: { leftOn: { isNull: true } },
        personId: { in: works.map(({ personId }) => personId) },
        toDay: { isNull: true },
      },
    }),
  ]);

  const pathOf = new Map(months.map(({ id, pathId }) => [id, pathId]));
  const isThere = new Set(there.map(({ personId }) => personId));

  const isInIt = await findWhoIsInIt(db, {
    pathIds: [...new Set(pathOf.values())].flatMap((id) => id ?? []),
    works,
  });

  return [...Map.groupBy(works, ({ personId }) => personId)]
    .filter(([personId]) => isThere.has(personId))
    .flatMap(([personId, theirs]): Told[] => {
      const pathId = theirs
        .map(({ assignmentId, round }) =>
          round === IN_A_MONTH.round ? pathOf.get(assignmentId) : null,
        )
        .find((id) => id && !isInIt.has(`${personId}:${id}`));

      if (pathId) {
        return [{ about: pathId, kind: "firstMonth", personId }];
      }

      const [first] = theirs.toSorted(byDay);
      return first ? [{ about: first.assignmentId, kind: "given", personId }] : [];
    });
}

type Given = Parameters<typeof giveMissing>[1];

/** Up to `GIVE_LOT` people: each thing somebody got is told by itself, whichever giving of it reached them first. */
export async function giveEach(tx: TransactionClient, given: Given): Promise<void> {
  const works = await giveMissing(tx, given);

  await inTurn(
    Map.groupBy(works, ({ assignmentId }) => assignmentId),
    ([about, theirs]) =>
      oweMessages(tx, {
        about,
        kind: "given",
        notBefore: given.now,
        personIds: theirs.map(({ personId }) => personId),
      }),
  );
}

async function giveLot(tx: TransactionClient, given: Given): Promise<void> {
  const { organizationId } = given;
  const works = await giveMissing(tx, given);

  if (works.length === 0) {
    return;
  }

  const told = await pickWhatToTell(tx, { organizationId, works });

  await Promise.all(
    [...Map.groupBy(told, ({ about, kind }) => `${kind}:${about}`).values()].map(
      async (together) => {
        const [first] = together;

        if (first) {
          const who = together.map(({ personId }) => personId);
          await oweMessages(tx, { about: first.about, kind: first.kind, personIds: who });
        }
      },
    ),
  );
}

/**
 * Call it after people's teams change, or once somebody is back. Whoever got something hears it once, however much a
 * new team or their days away bring.
 */
export async function giveAndTell(
  tx: TransactionClient,
  { personIds, ...given }: Given,
): Promise<void> {
  await chunk([...new Set(personIds)], GIVE_LOT).reduce<Promise<void>>(async (earlier, lot) => {
    await earlier;
    await giveLot(tx, { ...given, personIds: lot });
  }, Promise.resolve());
}
