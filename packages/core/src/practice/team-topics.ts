import "server-only";
import { prisma } from "@zoonk/db";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { everyCompanyDb, systemDb } from "../teams/access/system-db";
import { FEWEST_PEOPLE, type PersonScores, findHardest } from "../teams/work/same-without-anyone";
import { type HardTopic, hardTopicsSchema } from "./hard-topics";
import { heardSchema, lastState, playRun, runPageSchema } from "./practice-run";

const DAYS_READ = 30;
const DAYS_KEPT = 365;
const TOPICS_SHOWN = 3;
const MONDAY = 1;

type EndedRun = TeamsRow<"PracticeRun"> & { lines: TeamsRow<"PracticeLine">[] };

/** Each goal of what somebody practiced, from 0, never done, to 1, done every time. */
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

async function writeForGroup({
  groupId,
  now,
  organizationId,
}: {
  groupId: string;
  now: Date;
  organizationId: string;
}): Promise<number> {
  const db = systemDb(prisma, organizationId);

  const members = await db.teamsGroupPerson.findMany({
    include: { person: { select: { userId: true } } },
    where: { groupId, person: { leftOn: null } },
  });

  const userIds = members.flatMap(({ person }) => person.userId ?? []);

  if (userIds.length < FEWEST_PEOPLE) {
    return 0;
  }

  const runs = await db.practiceRun.findMany({
    include: { lines: { orderBy: { position: "asc" } } },
    where: {
      createdAt: { gte: new Date(now.getTime() - DAYS_READ * MS_PER_DAY) },
      endedAt: { not: null },
      // One of somebody's own is theirs alone, so a team never hears of it.
      situationId: { not: null },
      userId: { in: userIds },
    },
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

  const { count } = await db.teamsTopics.createMany({
    data: [
      {
        groupId,
        kind: "hardPractice",
        topics: hardTopicsSchema.parse(topics),
        week: new Date(now.toISOString().slice(0, "2026-12-28".length)),
      },
    ],
    skipDuplicates: true,
  });

  return count;
}

/**
 * On Mondays: what's hard for each team of five or more, in an order that stays the same whoever is taken out, so
 * looking twice tells nobody how one person did. It keeps no count and no name.
 */
export async function writeTeamTopics({ now }: { now: Date }): Promise<number> {
  if (now.getUTCDay() !== MONDAY) {
    return 0;
  }

  const groups = await everyCompanyDb(prisma).teamsGroup.findMany({
    select: { id: true, organizationId: true },
  });

  const written = await groups.reduce<Promise<number>>(
    async (earlier, { id: groupId, organizationId }) =>
      (await earlier) + (await writeForGroup({ groupId, now, organizationId })),
    Promise.resolve(0),
  );

  await everyCompanyDb(prisma)
    .teamsTopics.findMany({
      select: { id: true, organizationId: true },
      where: { week: { lt: new Date(now.getTime() - DAYS_KEPT * MS_PER_DAY) } },
    })
    .then((old) =>
      Promise.all(
        old.map(({ id, organizationId }) =>
          systemDb(prisma, organizationId).teamsTopics.deleteMany({ where: { id } }),
        ),
      ),
    );

  return written;
}
