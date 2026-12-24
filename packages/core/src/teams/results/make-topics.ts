import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type SystemDb, systemDb } from "../access/system-db";
import { type PersonScores, findHardest, findSteps } from "../work/same-without-anyone";

/** What a team learned longer ago says little of what's hard for it now. */
const REMEMBERED_DAYS = 120;

const HELPED = "helped";

type Week = { organizationId: string; week: Date };

type FirstAnswer = { personId: string; score: number; subject: string; trainingId: string };

const mean = (scores: readonly number[]) =>
  scores.reduce((sum, score) => sum + score, 0) / scores.length;

/**
 * Each person's first answer to each question of what somebody gave them, with what the question is about. A
 * course somebody picked alone isn't here: the company isn't told they took it.
 */
async function readFirstAnswers(
  db: SystemDb,
  { personIds, trainingId, week }: { personIds?: string[]; trainingId?: string; week: Date },
): Promise<FirstAnswer[]> {
  const since = new Date(week.getTime() - REMEMBERED_DAYS * MS_PER_DAY);

  const works = await db.teamsWork.findMany({
    select: { id: true, personId: true },
    where: {
      kind: "training",
      person: { leftOn: null },
      ...(personIds && { personId: { in: personIds } }),
      ...(trainingId && { trainingId }),
      startedOn: { gte: since },
    },
  });

  const personOf = new Map(works.map(({ id, personId }) => [id, personId]));

  const parts = await db.teamsOwnPart.findMany({
    select: { id: true, lessonId: true, trainingId: true, workId: true },
    where: { workId: { in: [...personOf.keys()] } },
  });

  const answers = await db.teamsOwnAnswer.findMany({
    distinct: ["partId", "stepId"],
    orderBy: [{ partId: "asc" }, { stepId: "asc" }, { createdAt: "asc" }],
    select: { partId: true, score: true, stepId: true },
    where: { isReturn: false, partId: { in: parts.map(({ id }) => id) }, score: { not: null } },
  });

  const [steps, lessons] = await Promise.all([
    prisma.step.findMany({
      select: { id: true, skill: { select: { name: true } } },
      where: { id: { in: [...new Set(answers.map(({ stepId }) => stepId))] } },
    }),
    prisma.lesson.findMany({
      select: { id: true, title: true },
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

/** What's hard, the hardest first, without what they already know. No single person decides either. */
function listHard(answers: readonly FirstAnswer[]): string[] {
  const people = scoreBy(answers, "subject");
  const steps = findSteps(people);

  return findHardest(people).filter(
    (subject) => steps.has(subject) && steps.get(subject) !== "yes",
  );
}

type Topics = Parameters<SystemDb["teamsTopics"]["createMany"]>[0]["data"][number];

function saveTopics(db: SystemDb, data: readonly Topics[]) {
  return db.teamsTopics.createMany({ data, skipDuplicates: true });
}

async function readHelped(db: SystemDb, trainingId: string) {
  const works = await db.teamsWork.findMany({
    select: { id: true, personId: true },
    where: { doneOn: { not: null }, kind: "training", person: { leftOn: null }, trainingId },
  });

  const personOf = new Map(works.map(({ id, personId }) => [id, personId]));

  const said = await db.teamsOwnPart.findMany({
    orderBy: { updatedAt: "asc" },
    select: { helped: true, workId: true },
    where: { helped: { not: null }, workId: { in: [...personOf.keys()] } },
  });

  // Whoever took it twice counts once, by what they said last.
  const byPerson = new Map(
    said.map(({ helped, workId }) => [personOf.get(workId ?? "") ?? "", Number(helped)]),
  );

  const scores = [...byPerson.values()].map((score) => new Map([[HELPED, score]]));
  return findSteps(scores).get(HELPED) ?? null;
}

async function listTeams(db: SystemDb) {
  const groups = await db.teamsGroup.findMany({
    include: { people: { select: { personId: true }, where: { person: { leftOn: null } } } },
  });

  return groups.map(({ id, people }) => ({
    id,
    personIds: people.map(({ personId }) => personId),
  }));
}

/** What's hard in one course, for everybody and for each team, and whether it helped. */
export async function makeCourseTopics({
  organizationId,
  trainingId,
  week,
}: Week & { trainingId: string }): Promise<void> {
  const db = systemDb(prisma, organizationId);

  const [answers, helped, teams] = await Promise.all([
    readFirstAnswers(db, { trainingId, week }),
    readHelped(db, trainingId),
    listTeams(db),
  ]);

  const orders = [
    { groupId: null, topics: listHard(answers) },
    ...teams.map(({ id, personIds }) => ({
      groupId: id,
      topics: listHard(answers.filter(({ personId }) => personIds.includes(personId))),
    })),
  ];

  await saveTopics(db, [
    ...orders
      .filter(({ topics }) => topics.length > 0)
      .map((order) => ({ ...order, kind: "hardLessons" as const, trainingId, week })),
    ...(helped
      ? [{ groupId: null, kind: "helped" as const, topics: { step: helped }, trainingId, week }]
      : []),
  ]);
}

/** What one team finds hard in everything it learned, and how well it knows each course. */
export async function makeTeamTopics({
  groupId,
  organizationId,
  week,
}: Week & { groupId: string }): Promise<void> {
  const db = systemDb(prisma, organizationId);
  const teams = await listTeams(db);
  const team = teams.find(({ id }) => id === groupId);
  const answers = team ? await readFirstAnswers(db, { personIds: team.personIds, week }) : [];
  const hard = listHard(answers);

  const knows = [...findSteps(scoreBy(answers, "trainingId"))].map(([trainingId, step]) => ({
    step,
    trainingId,
  }));

  const ofTeam = { groupId, trainingId: null, week };

  await saveTopics(db, [
    ...(hard.length > 0 ? [{ ...ofTeam, kind: "hardLessons" as const, topics: hard }] : []),
    ...(knows.length > 0 ? [{ ...ofTeam, kind: "knows" as const, topics: knows }] : []),
  ]);
}

/** Everything to look at on a Monday, one write each. */
export async function listTopicsToMake(
  organizationId: string,
): Promise<{ groupIds: string[]; trainingIds: string[] }> {
  const db = systemDb(prisma, organizationId);

  const [groups, works] = await Promise.all([
    db.teamsGroup.findMany({ select: { id: true } }),
    db.teamsWork.findMany({
      distinct: ["trainingId"],
      select: { trainingId: true },
      where: { kind: "training", startedOn: { not: null } },
    }),
  ]);

  return {
    groupIds: groups.map(({ id }) => id),
    trainingIds: works.flatMap(({ trainingId }) => trainingId ?? []),
  };
}
