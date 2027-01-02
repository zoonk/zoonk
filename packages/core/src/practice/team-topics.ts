import "server-only";
import {
  type PracticeLine,
  type PracticeRun,
  type TransactionClient,
  db,
  eq,
  tables,
} from "@zoonk/db";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { everyCompanyDb, systemDb } from "../teams/access/system-db";
import { FEWEST_PEOPLE, type PersonScores, findHardest } from "../teams/work/same-without-anyone";
import { type HardTopic, hardTopicsSchema } from "./hard-topics";
import { heardSchema, lastState, playRun, runPageSchema } from "./practice-run";

const DAYS_READ = 30;
const DAYS_KEPT = 365;
const TOPICS_SHOWN = 3;
const MONDAY = 1;

type EndedRun = PracticeRun & { lines: PracticeLine[] };

function scorePerson(runs: readonly EndedRun[]): PersonScores {
  const tries = runs.flatMap((run) => {
    const page = runPageSchema.safeParse(run.page).data;

    if (!page || run.lines.length === 0) {
      return [];
    }

    const lines = run.lines.map(({ marks, ...line }) => ({
      ...line,
      heard: marks === null ? null : heardSchema.parse(marks),
    }));

    const { goals } = lastState(playRun({ lines, page }));

    return page.scene.goals.map((goal, index) => {
      const { brokenAt = null, metAt = null } = goals[index] ?? {};
      const topic: HardTopic = { goal, title: page.scene.title };
      return { key: JSON.stringify(topic), score: Number(metAt !== null && brokenAt === null) };
    });
  });

  return new Map(
    [...Map.groupBy(tries, ({ key }) => key)].map(([key, ofGoal]) => [
      key,
      ofGoal.reduce((total, { score }) => total + score, 0) / ofGoal.length,
    ]),
  );
}

type OneGroup = { groupId: string; now: Date; organizationId: string };

async function writeForGroup(
  tx: TransactionClient,
  { groupId, now, organizationId }: OneGroup,
): Promise<number> {
  // Every team was found before this. One deleted since, alone or with its company, has nobody here.
  await tx
    .select({ id: tables.teamsGroups.id })
    .from(tables.teamsGroups)
    .where(eq(tables.teamsGroups.id, groupId))
    .for("key share");

  const client = systemDb(tx, organizationId);

  const members = await client.query.teamsGroupPeople.findMany({
    where: { groupId, person: { leftOn: { isNull: true } } },
    with: { person: { columns: { userId: true } } },
  });

  const userIds = members.flatMap(({ person }) => person.userId ?? []);

  if (userIds.length < FEWEST_PEOPLE) {
    return 0;
  }

  const runs = await client.query.practiceRuns.findMany({
    where: {
      createdAt: { gte: new Date(now.getTime() - DAYS_READ * MS_PER_DAY) },
      endedAt: { isNotNull: true },
      situationId: { isNotNull: true },
      userId: { in: [...userIds] },
    },
    with: { lines: { orderBy: { position: "asc" } } },
  });

  const people = [...Map.groupBy(runs, ({ userId }) => userId).values()].map((ofPerson) =>
    scorePerson(ofPerson),
  );

  const topics = findHardest(people)
    .slice(0, TOPICS_SHOWN)
    .map((key): unknown => JSON.parse(key));

  if (topics.length === 0) {
    return 0;
  }

  const count =
    (
      await client
        .insert(tables.teamsTopics)
        .values([
          {
            groupId,
            kind: "hardPractice",
            topics: hardTopicsSchema.parse(topics),
            week: toUTCMidnight(now),
          },
        ])
        .onConflictDoNothing()
    ).rowCount ?? 0;

  return count;
}

/**
 * Only for teams of five or more, in an order that stays the same whoever is taken out, so looking twice
 * tells nobody how one person did. It keeps no count and no name.
 */
export async function writeTeamTopics({ now }: { now: Date }): Promise<number> {
  if (now.getUTCDay() !== MONDAY) {
    return 0;
  }

  const groups = await everyCompanyDb(db).query.teamsGroups.findMany({
    columns: { id: true, organizationId: true },
  });

  const written = await groups.reduce<Promise<number>>(
    async (earlier, { id: groupId, organizationId }) =>
      (await earlier) +
      (await db.transaction((tx) => writeForGroup(tx, { groupId, now, organizationId }))),
    Promise.resolve(0),
  );

  await everyCompanyDb(db)
    .query.teamsTopics.findMany({
      columns: { id: true, organizationId: true },
      where: { week: { lt: new Date(now.getTime() - DAYS_KEPT * MS_PER_DAY) } },
    })
    .then((old) =>
      Promise.all(
        old.map(({ id, organizationId }) =>
          systemDb(db, organizationId)
            .delete(tables.teamsTopics)
            .where(eq(tables.teamsTopics.id, id)),
        ),
      ),
    );

  return written;
}
