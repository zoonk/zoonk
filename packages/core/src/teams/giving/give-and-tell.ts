import "server-only";
import { type TeamsWork, type TransactionClient } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";

type Told = { about: string; kind: "firstMonth" | "given"; personId: string };

function toTime({ dueOn }: TeamsWork): number {
  return dueOn ? Number(dueOn) : Infinity;
}

function byDay(a: TeamsWork, b: TeamsWork): number {
  return (toTime(a) === toTime(b) ? 0 : toTime(a) - toTime(b)) || a.id.localeCompare(b.id);
}

/** Of everything that came to somebody at once, what their one message is about: their first month, or the nearest. */
async function pickWhatToTell(
  tx: TransactionClient,
  { organizationId, works }: { organizationId: string; works: readonly TeamsWork[] },
): Promise<Told[]> {
  const db = systemDb(tx, organizationId);

  const [months, there] = await Promise.all([
    db.teamsAssignment.findMany({
      select: { id: true, pathId: true },
      where: { id: { in: works.map(({ assignmentId }) => assignmentId) }, pathId: { not: null } },
    }),
    // Whoever starts on a day ahead hears it from their invitation.
    db.teamsStay.findMany({
      select: { personId: true },
      where: { personId: { in: works.map(({ personId }) => personId) }, toDay: null },
    }),
  ]);

  const pathOf = new Map(months.map(({ id, pathId }) => [id, pathId]));
  const isThere = new Set(there.map(({ personId }) => personId));

  return [...Map.groupBy(works, ({ personId }) => personId)]
    .filter(([personId]) => isThere.has(personId))
    .flatMap(([personId, theirs]): Told[] => {
      const pathId = theirs.map(({ assignmentId }) => pathOf.get(assignmentId)).find(Boolean);

      if (pathId) {
        return [{ about: pathId, kind: "firstMonth", personId }];
      }

      const [first] = theirs.toSorted(byDay);
      return first ? [{ about: first.assignmentId, kind: "given", personId }] : [];
    });
}

async function giveLot(
  tx: TransactionClient,
  { now, organizationId, personIds }: { now: Date; organizationId: string; personIds: string[] },
): Promise<void> {
  const works = await giveMissing(tx, { now, organizationId, personIds });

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
 * Call it after people's teams change: their lists become what reaches them now, and whoever got something hears it
 * once, however much a new team brings.
 */
export async function giveAndTell(
  tx: TransactionClient,
  { personIds, ...given }: { now: Date; organizationId: string; personIds: readonly string[] },
): Promise<void> {
  await chunk([...new Set(personIds)], GIVE_LOT).reduce<Promise<void>>(async (earlier, lot) => {
    await earlier;
    await giveLot(tx, { ...given, personIds: lot });
  }, Promise.resolve());
}
