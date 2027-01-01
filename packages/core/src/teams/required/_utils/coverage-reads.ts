import { tables } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { worksBy } from "../../people/_utils/works-by";
import { readRecords } from "./coverage-records";

/** Who's there, and by the row somebody had before, the one they have now. */
async function readWho(db: PeopleDb, { groupId, today }: { groupId?: string; today: Date }) {
  const people = await db.query.teamsPeople.findMany({
    columns: {
      awayFrom: true,
      awayUntil: true,
      id: true,
      lawGroups: true,
      name: true,
      userId: true,
    },
    where: { ...worksBy(today), ...(groupId && { groups: { groupId } }) },
    with: { stays: { columns: { id: true }, limit: 1, where: { toDay: { isNull: true } } } },
  });

  return { nowOf: await db.findEarlier(people), people };
}

/** What was given of these and to whom, what's open of it, and how many of each giving were in a class. */
function readAsked(db: PeopleDb, { ids, rows }: { ids: string[]; rows?: readonly string[] }) {
  return Promise.all([
    db.query.teamsGroupPeople.findMany({
      columns: { groupId: true, personId: true },
      where: { ...(rows && { personId: { in: [...rows] } }) },
    }),
    db.query.teamsAssignments.findMany({
      columns: { apart: true, forEveryone: true, id: true, lawGroup: true, trainingId: true },
      where: {
        kind: "training",
        newsVersion: { isNull: true },
        stoppedAt: { isNull: true },
        trainingId: { in: [...ids] },
      },
      with: { targets: { columns: { groupId: true, personId: true } } },
    }),
    db.query.teamsWorks.findMany({
      columns: {
        dueOn: true,
        excusedUntil: true,
        excusedWhy: true,
        id: true,
        lawGroup: true,
        personId: true,
        startedOn: true,
        trainingId: true,
      },
      where: {
        doneOn: { isNull: true },
        kind: "training",
        trainingId: { in: [...ids] },
        ...(rows && { personId: { in: [...rows] } }),
      },
      with: { assignment: { columns: { everyMonths: true, lawGroup: true } } },
    }),
    db.$groups(
      tables.teamsWorks,
      { by: ["assignmentId"] },
      matching.teamsWorks({
        kind: "training",
        taughtOn: { isNotNull: true },
        trainingId: { in: [...ids] },
      }),
    ),
    // Of everybody, also when it's read for one team.
    db.$groups(
      tables.teamsWorks,
      { by: ["trainingId"] },
      matching.teamsWorks({
        doneOn: { isNull: true },
        kind: "training",
        taughtOn: { isNull: true },
        trainingId: { in: [...ids] },
      }),
    ),
  ]);
}

export type Asked = {
  /** One team alone, so a company of thousands isn't read for it. */
  team?: string;
  today: Date;
  trainingIds: readonly string[];
};

export async function readAll(db: PeopleDb, { team, today, trainingIds }: Asked) {
  const ids = [...trainingIds];
  const reading = readWho(db, { groupId: team, today });
  const who = team ? await reading : null;
  // Every row of theirs, now and before.
  const rows = who ? [...who.people.map(({ id }) => id), ...who.nowOf.keys()] : undefined;

  const [{ nowOf, people }, [inGroups, given, works, taught, asked], kept] = await Promise.all([
    reading,
    readAsked(db, { ids, rows }),
    readRecords(db, { ids, rows }),
  ]);

  const isNow = <Row extends { personId: string }>(row: Row): Row => ({
    ...row,
    personId: nowOf.get(row.personId) ?? row.personId,
  });

  return {
    askedIds: new Set(asked.map(({ trainingId }) => trainingId)),
    company: kept.company,
    given,
    ids,
    inGroups,
    latestIn: Map.groupBy(
      kept.latestOf.map((row) => isNow(row)),
      ({ trainingId }) => trainingId,
    ),
    laws: kept.laws,
    people,
    recordsOf: Map.groupBy(
      kept.records.map((row) => isNow(row)),
      ({ trainingId }) => trainingId,
    ),
    taught,
    theirEarliest: Map.groupBy(
      kept.earliestOf.map((row) => isNow(row)),
      ({ personId }) => personId,
    ),
    works,
  };
}
