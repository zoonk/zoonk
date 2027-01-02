import "server-only";
import { type AnyPgColumn, asc, db } from "@zoonk/db";
import { runPageSchema, runResultSchema } from "../../practice/practice-run";
import { shownWordsSchema } from "../../practice/show-practice";
import { everyCompanyDb } from "../access/system-db";
import { nameLawGroups } from "../required/_utils/said-groups";

const byCreation = (row: { createdAt: AnyPgColumn; id: AnyPgColumn }) => [
  asc(row.createdAt),
  asc(row.id),
];

async function readAnswers(userId: string) {
  const client = everyCompanyDb(db);

  const parts = await client.query.teamsOwnParts.findMany({
    orderBy: byCreation,
    where: { userId },
    with: { answers: { orderBy: byCreation } },
  });

  const trainings = await client.query.teamsTrainings.findMany({
    columns: { id: true, title: true },
    where: { id: { in: parts.map(({ trainingId }) => trainingId) } },
  });

  const titles = new Map(trainings.map(({ id, title }) => [id, title]));

  return parts.map(({ answers, doneAt, helped, language, organizationId, place, trainingId }) => ({
    answers: answers.map(({ answer, createdAt, score, stepId, try: attempt }) => ({
      answer,
      createdAt,
      score,
      stepId,
      try: attempt,
    })),
    course: titles.get(trainingId) ?? null,
    doneAt,
    helped,
    language,
    organizationId,
    place,
  }));
}

async function readSaved(userId: string) {
  const rows = await everyCompanyDb(db).query.teamsSavedLessons.findMany({
    orderBy: byCreation,
    where: { userId },
  });

  const lessons = await db.query.lessons.findMany({
    columns: { id: true, title: true },
    where: { id: { in: rows.map(({ lessonId }) => lessonId) } },
  });

  const titles = new Map(lessons.map(({ id, title }) => [id, title]));

  return rows.map(({ createdAt, lessonId, organizationId }) => ({
    createdAt,
    lesson: titles.get(lessonId) ?? null,
    organizationId,
  }));
}

async function readPractices(userId: string) {
  const runs = await everyCompanyDb(db).query.practiceRuns.findMany({
    orderBy: byCreation,
    where: { userId },
    with: { lines: { orderBy: { position: "asc" } } },
  });

  return runs.flatMap(({ channel, createdAt, lines, organizationId, page, result }) => {
    const { data } = runPageSchema.safeParse(page);

    if (!data) {
      return [];
    }

    const { review } = runResultSchema.parse(result ?? {});

    return [
      {
        channel,
        createdAt,
        lines: lines.map(({ side, words }) => ({ side, words })),
        organizationId,
        review: review && { note: review.note, title: review.title, tryThis: review.tryThis },
        title: data.scene.title,
      },
    ];
  });
}

/** By whoever they are on each company's list, since what they sent is the company's to read too. */
async function readSent(userId: string) {
  const people = await everyCompanyDb(db).query.teamsPeople.findMany({
    columns: { lawGroups: true, organizationId: true },
    where: { userId },
    with: { notes: { orderBy: byCreation }, shows: { orderBy: byCreation } },
  });

  return people.map(({ lawGroups, notes, organizationId, shows }) => ({
    askedByLaw: nameLawGroups(lawGroups).map(({ en }) => en),
    notes: notes.map(({ createdAt, kind, photoUrl, showsName, words }) => ({
      createdAt,
      hasPhoto: photoUrl !== null,
      kind,
      showsName,
      words,
    })),
    organizationId,
    shown: shows.map(({ createdAt, until, words }) => {
      const { lines, title } = shownWordsSchema.parse(words);
      return { createdAt, lines, title, until };
    }),
  }));
}

function takeOf<Row extends { organizationId: string }>(company: string, rows: readonly Row[]) {
  return rows.flatMap(({ organizationId, ...row }) => (organizationId === company ? [row] : []));
}

/**
 * Their answers, the lessons they saved, their practices while the words are kept, what they sent, and what the
 * company said of them that a law asks, such as being under 18. Never a lesson's words, what
 * the other person in a practice hid, a colleague's name or the company's records, which are the company's to
 * hand over.
 */
export async function readCompanyCopies(userId: string) {
  const [answers, practices, saved, sent] = await Promise.all([
    readAnswers(userId),
    readPractices(userId),
    readSaved(userId),
    readSent(userId),
  ]);

  const ids = new Set(
    [...answers, ...practices, ...saved, ...sent].map((row) => row.organizationId),
  );

  const companies = await db.query.organizations.findMany({
    columns: { id: true, name: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { id: { in: [...ids] } },
  });

  return companies.map(({ id, name }) => ({
    answers: takeOf(id, answers),
    company: name,
    practices: takeOf(id, practices),
    saved: takeOf(id, saved),
    sent: takeOf(id, sent),
  }));
}
