import "server-only";
import { prisma } from "@zoonk/db";
import { runPageSchema, runResultSchema } from "../../practice/practice-run";
import { shownWordsSchema } from "../../practice/show-practice";
import { everyCompanyDb } from "../access/system-db";

const byCreation = [{ createdAt: "asc" as const }, { id: "asc" as const }];

async function readAnswers(userId: string) {
  const db = everyCompanyDb(prisma);

  const parts = await db.teamsOwnPart.findMany({
    include: { answers: { orderBy: byCreation } },
    orderBy: byCreation,
    where: { userId },
  });

  const trainings = await db.teamsTraining.findMany({
    select: { id: true, title: true },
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
  const rows = await everyCompanyDb(prisma).teamsSavedLesson.findMany({
    orderBy: byCreation,
    where: { userId },
  });

  const lessons = await prisma.lesson.findMany({
    select: { id: true, title: true },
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
  const runs = await everyCompanyDb(prisma).practiceRun.findMany({
    include: { lines: { orderBy: { position: "asc" } } },
    orderBy: byCreation,
    where: { userId },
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
  const people = await everyCompanyDb(prisma).teamsPerson.findMany({
    select: {
      notes: { orderBy: byCreation },
      organizationId: true,
      shows: { orderBy: byCreation },
    },
    where: { userId },
  });

  return people.map(({ notes, organizationId, shows }) => ({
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
 * Their answers, the lessons they saved, their practices while the words are kept, and what they sent. Never a lesson's words, what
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

  const companies = await prisma.organization.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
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
