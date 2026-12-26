import "server-only";
import { asc, db, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { type PersonScores, findHardest, findSteps } from "../work/same-without-anyone";

/** What a team learned longer ago says little of what's hard for it now. */
const REMEMBERED_DAYS = 120;

const HELPED = "helped";

type Week = { organizationId: string; week: Date };

type FirstAnswer = { personId: string; score: number; subject: string; trainingId: string };

const mean = (scores: readonly number[]) =>
  scores.reduce((sum, score) => sum + score, 0) / scores.length;

/** A course somebody picked alone isn't here: the company isn't told they took it. */
async function readFirstAnswers(
  client: SystemDb,
  { personIds, trainingId, week }: { personIds?: string[]; trainingId?: string; week: Date },
): Promise<FirstAnswer[]> {
  const since = new Date(week.getTime() - REMEMBERED_DAYS * MS_PER_DAY);

  const works = await client.query.teamsWorks.findMany({
    columns: { id: true, personId: true },
    where: {
      kind: "training",
      person: { leftOn: { isNull: true } },
      ...(personIds && { personId: { in: [...personIds] } }),
      ...(trainingId && { trainingId }),
      startedOn: { gte: since },
    },
  });

  const personOf = new Map(works.map(({ id, personId }) => [id, personId]));

  const parts = await client.query.teamsOwnParts.findMany({
    columns: { id: true, lessonId: true, trainingId: true, workId: true },
    where: { workId: { in: [...personOf.keys()] } },
  });

  const every = await client.query.teamsOwnAnswers.findMany({
    columns: { partId: true, score: true, stepId: true },
    orderBy: (row) => [asc(row.partId), asc(row.stepId), asc(row.createdAt)],
    where: {
      isReturn: false,
      partId: { in: parts.map(({ id }) => id) },
      score: { isNotNull: true },
    },
  });

  // The first try of each screen.
  const answers = every.filter(
    ({ partId, stepId }, index) =>
      partId !== every[index - 1]?.partId || stepId !== every[index - 1]?.stepId,
  );

  const [steps, lessons] = await Promise.all([
    db.query.steps.findMany({
      columns: { id: true },
      where: { id: { in: [...new Set(answers.map(({ stepId }) => stepId))] } },
      with: { skill: { columns: { name: true } } },
    }),
    db.query.lessons.findMany({
      columns: { id: true, title: true },
      where: { id: { in: [...new Set(parts.map(({ lessonId }) => lessonId))] } },
    }),
  ]);

  const partOf = new Map(parts.map((part) => [part.id, part]));
  const skillOf = new Map(steps.map(({ id, skill }) => [id, skill?.name]));
  const titleOf = new Map(lessons.map(({ id, title }) => [id, title]));

  return answers.flatMap(({ partId, score, stepId }) => {
    const part = partOf.get(partId);
    const personId = personOf.get(part?.workId ?? "");
    const subject = skillOf.get(stepId) ?? titleOf.get(part?.lessonId ?? "");

    return part && personId && subject && score !== null
      ? [{ personId, score, subject, trainingId: part.trainingId }]
      : [];
  });
}

/** One score for each person and subject, so whoever answered more doesn't weigh more. */
function scoreBy(answers: readonly FirstAnswer[], key: "subject" | "trainingId"): PersonScores[] {
  return [...Map.groupBy(answers, ({ personId }) => personId).values()].map(
    (theirs) =>
      new Map(
        [...Map.groupBy(theirs, (answer) => answer[key])].map(([subject, some]) => [
          subject,
          mean(some.map(({ score }) => score)),
        ]),
      ),
  );
}

/** The hardest first, without what they already know. No single person decides either. */
function listHard(answers: readonly FirstAnswer[]): string[] {
  const people = scoreBy(answers, "subject");
  const steps = findSteps(people);

  return findHardest(people).filter(
    (subject) => steps.has(subject) && steps.get(subject) !== "yes",
  );
}

type Topics = Omit<typeof tables.teamsTopics.$inferInsert, "organizationId">;

async function saveTopics(client: SystemDb, topics: readonly Topics[]): Promise<void> {
  if (topics.length > 0) {
    await client.insert(tables.teamsTopics).values(topics).onConflictDoNothing();
  }
}

async function readHelped(client: SystemDb, trainingId: string) {
  const works = await client.query.teamsWorks.findMany({
    columns: { id: true, personId: true },
    where: {
      doneOn: { isNotNull: true },
      kind: "training",
      person: { leftOn: { isNull: true } },
      trainingId,
    },
  });

  const personOf = new Map(works.map(({ id, personId }) => [id, personId]));

  const said = await client.query.teamsOwnParts.findMany({
    columns: { helped: true, workId: true },
    orderBy: { updatedAt: "asc" },
    where: { helped: { isNotNull: true }, workId: { in: [...personOf.keys()] } },
  });

  // Whoever took it twice counts once, by what they said last.
  const byPerson = new Map(
    said.map(({ helped, workId }) => [personOf.get(workId ?? "") ?? "", Number(helped)]),
  );

  const scores = [...byPerson.values()].map((score) => new Map([[HELPED, score]]));
  return findSteps(scores).get(HELPED) ?? null;
}

async function listTeams(client: SystemDb) {
  const groups = await client.query.teamsGroups.findMany({
    with: {
      people: { columns: { personId: true }, where: { person: { leftOn: { isNull: true } } } },
    },
  });

  return groups.map(({ id, people }) => ({
    id,
    personIds: people.map(({ personId }) => personId),
  }));
}

export async function makeCourseTopics({
  organizationId,
  trainingId,
  week,
}: Week & { trainingId: string }): Promise<void> {
  const client = systemDb(db, organizationId);

  const [answers, helped, teams] = await Promise.all([
    readFirstAnswers(client, { trainingId, week }),
    readHelped(client, trainingId),
    listTeams(client),
  ]);

  const orders = [
    { groupId: null, topics: listHard(answers) },
    ...teams.map(({ id, personIds }) => ({
      groupId: id,
      topics: listHard(answers.filter(({ personId }) => personIds.includes(personId))),
    })),
  ];

  await saveTopics(client, [
    ...orders
      .filter(({ topics }) => topics.length > 0)
      .map((order) => ({ ...order, kind: "hardLessons" as const, trainingId, week })),
    ...(helped
      ? [{ groupId: null, kind: "helped" as const, topics: { step: helped }, trainingId, week }]
      : []),
  ]);
}

export async function makeTeamTopics({
  groupId,
  organizationId,
  week,
}: Week & { groupId: string }): Promise<void> {
  const client = systemDb(db, organizationId);
  const teams = await listTeams(client);
  const team = teams.find(({ id }) => id === groupId);
  const answers = team ? await readFirstAnswers(client, { personIds: team.personIds, week }) : [];
  const hard = listHard(answers);

  const knows = [...findSteps(scoreBy(answers, "trainingId"))].map(([trainingId, step]) => ({
    step,
    trainingId,
  }));

  const ofTeam = { groupId, trainingId: null, week };

  await saveTopics(client, [
    ...(hard.length > 0 ? [{ ...ofTeam, kind: "hardLessons" as const, topics: hard }] : []),
    ...(knows.length > 0 ? [{ ...ofTeam, kind: "knows" as const, topics: knows }] : []),
  ]);
}

export async function listTopicsToMake(
  organizationId: string,
): Promise<{ groupIds: string[]; trainingIds: string[] }> {
  const client = systemDb(db, organizationId);

  const [groups, works] = await Promise.all([
    client.query.teamsGroups.findMany({ columns: { id: true } }),
    client.$groups(
      tables.teamsWorks,
      { by: ["trainingId"] },
      matching.teamsWorks({ kind: "training", startedOn: { isNotNull: true } }),
    ),
  ]);

  return {
    groupIds: groups.map(({ id }) => id),
    trainingIds: works.flatMap(({ trainingId }) => trainingId ?? []),
  };
}
