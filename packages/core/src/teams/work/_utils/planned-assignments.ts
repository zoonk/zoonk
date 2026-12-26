import { type TeamsCompany } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type SystemDb } from "../../access/system-db";
import { type GivenRow, readGivenRows } from "../../path/_utils/month-rows";
import { type HeldRow } from "../../path/_utils/month-start";
import { readLawRound } from "../../required/law-reader";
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

type ForPerson = (said: readonly string[]) => PlannedAssignment[];

/** Its law's dates are each person's own: the company may have said one is under 18. */
export async function listAssignments(
  db: SystemDb,
  {
    company,
    groupIds,
    personIds,
  }: { company: PlannedCompany; groupIds: string[]; personIds: string[] },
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
      training: { columns: { cardId: true, lawPlace: true, lawSchedule: true, state: true } },
    },
  });

  const rows = await readGivenRows(db, live);

  const planned = live
    .filter(({ training }) => !training || training.state === "ready")
    .map(({ targets, training, ...assignment }) => {
      const given = rows.get(assignment.id);
      const givenOn = getDateInTimeZone({ date: assignment.createdAt, timeZone: company.timeZone });

      return {
        assignment: {
          ...assignment,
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
