import { type TeamsCompany, type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type SystemDb } from "../../access/system-db";
import { type GivenRow, readGivenRows } from "../../path/_utils/month-rows";
import { type HeldRow } from "../../path/_utils/month-start";
import { readLawRound } from "../../required/law-reader";
import { findWhenLawsCame } from "../../writing/law-courses";
import { type PlannedAssignment } from "./planned";

export type PlannedCompany = Pick<TeamsCompany, "country" | "region" | "timeZone" | "workingHours">;

export function toHeldRow(given: GivenRow): HeldRow;
export function toHeldRow(given: GivenRow | undefined): HeldRow | null;

export function toHeldRow(given: GivenRow | undefined): HeldRow | null {
  return given
    ? {
        day: given.row.thing.day,
        kind: given.row.thing.kind,
        pathId: given.pathId,
        rowId: given.row.id,
      }
    : null;
}

type Given = {
  pathId: string | null;
  training: { cardId: string | null; editions: readonly { readyAt: Date | null }[] } | null;
};

/** In a first month alone. A law's course of ours has no edition of the company's, so it's known by its law. */
function listInMonths(given: readonly Given[]) {
  return given.flatMap(({ pathId, training }) => (pathId && training ? [training] : []));
}

function readWhenItCame(
  given: Given,
  laws: Awaited<ReturnType<typeof findWhenLawsCame>>,
): Date | null {
  const [training] = listInMonths([given]);
  const days = training?.editions.flatMap(({ readyAt }) => readyAt ?? []) ?? [];
  const last = days.toSorted((a, b) => Number(a) - Number(b)).at(-1);
  return last ?? laws.get(training?.cardId ?? "") ?? null;
}

type ForPerson = (said: readonly string[]) => PlannedAssignment[];

/** Its law's dates are each person's own: the company may have said one is under 18. */
export async function listAssignments(
  db: SystemDb,
  {
    company,
    groupIds,
    personIds,
    tx,
  }: { company: PlannedCompany; groupIds: string[]; personIds: string[]; tx: TransactionClient },
): Promise<ForPerson> {
  const live = await db.query.teamsAssignments.findMany({
    where: {
      OR: [
        { forEveryone: true },
        {
          targets: {
            OR: [{ groupId: { in: [...groupIds] } }, { personId: { in: [...personIds] } }],
          },
        },
      ],
      stoppedAt: { isNull: true },
    },
    with: {
      targets: true,
      training: {
        columns: { cardId: true, lawPlace: true, lawSchedule: true, state: true },
        with: { editions: { columns: { readyAt: true } } },
      },
    },
  });

  const cardIds = listInMonths(live).flatMap(({ cardId, editions }) =>
    cardId && editions.length === 0 ? [cardId] : [],
  );

  const [rows, laws] = await Promise.all([
    readGivenRows(db, live),
    findWhenLawsCame(tx, [...new Set(cardIds)]),
  ]);

  const toDay = (date: Date) => getDateInTimeZone({ date, timeZone: company.timeZone });

  const planned = live
    .filter(({ training }) => !training || training.state === "ready")
    .map(({ targets, training, ...assignment }) => {
      const given = rows.get(assignment.id);
      const givenOn = toDay(assignment.createdAt);
      const came = readWhenItCame({ pathId: assignment.pathId, training }, laws);

      return {
        assignment: {
          ...assignment,
          cameOn: came && toDay(came),
          datedOn: assignment.datedOn ?? givenOn,
          givenOn,
          groupIds: new Set(targets.flatMap(({ groupId }) => groupId ?? [])),
          month: given ? { ...toHeldRow(given), from: given.from } : null,
          personIds: new Set(targets.flatMap(({ personId }) => personId ?? [])),
        },
        training,
      };
    });

  const listFor: ForPerson = (said) =>
    planned.map(({ assignment, training }) => ({
      ...assignment,
      law: training?.cardId
        ? readLawRound(company, { lawGroup: assignment.lawGroup, said, training })
        : null,
    }));

  const forMost = listFor([]);
  return (said) => (said.length > 0 ? listFor(said) : forMost);
}
