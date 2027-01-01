import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, eq, matching as everywhere, foundRow, tables } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { MAX_LESSON_DRAFTS } from "../../library/generation/held-back-drafts";
import { systemDb } from "../access/system-db";
import { readDayStart } from "../money/_utils/read-day-start";
import { nameLawCourses } from "../required/keep-our-trainings";
import { type Brief, changeBrief, isGoing, readBrief } from "../trainings/brief";
import { mayGive } from "../work/_utils/may-give";
import { type LawCourse, holdLawCourses, pickEditions } from "./law-courses";

/** What fails is ours to pay, so a course that keeps failing waits for tomorrow. */
const TRIES_A_DAY = MAX_LESSON_DRAFTS;

type Edition = LawCourse["editions"][number];

type Asking = { now: Date; organizationId: string; userId: string };

/** `owed`: it's written, being written, or about to be. */
export type LawAsk = "owed" | "tooMany";

async function isBegun(
  tx: TransactionClient,
  { brief, editions }: { brief: Brief; editions: readonly Edition[] },
): Promise<boolean> {
  if (editions.some(({ courseId, readyAt }) => readyAt !== null || isGoing(brief, courseId))) {
    return true;
  }

  const touched = await tx.$count(
    tables.lessons,
    everywhere.lessons({
      contentStatus: { ne: "pending" },
      homeChapter: { homeCourseId: { in: editions.map(({ courseId }) => courseId) } },
    }),
  );

  return touched > 0;
}

/** A course is made in its first edition and the others say it again (`EDITIONS_IN_ORDER`), so the first one asked for goes first. */
async function makeFirst(
  tx: TransactionClient,
  { edition, first }: { edition: Edition; first: Edition },
): Promise<void> {
  await systemDb(tx, edition.organizationId)
    .update(tables.teamsEditions)
    .set({ createdAt: new Date(first.createdAt.getTime() - 1) })
    .where(eq(tables.teamsEditions.id, edition.id));
}

async function askForCourse(
  tx: TransactionClient,
  {
    course: { editions, id: trainingId, organizationId, ...course },
    languages,
    now,
    userId,
  }: { course: LawCourse; languages: readonly string[]; now: Date; userId: string },
): Promise<LawAsk> {
  const brief = readBrief(course.brief);
  const theirs = pickEditions(editions, languages);
  const [oldest] = editions;
  const first = (await isBegun(tx, { brief, editions })) ? oldest : theirs[0];

  if (!first || !oldest) {
    return "owed";
  }

  const toWrite = [...new Set([first, ...theirs])].filter(
    ({ courseId, readyAt }) => readyAt === null && !isGoing(brief, courseId),
  );

  if (toWrite.length === 0) {
    return "owed";
  }

  const since = (await readDayStart(tx, { now, organizationId })).toISOString();
  const today = brief.asked.filter(({ at }) => at >= since);

  const rested = toWrite.filter(
    (edition) => today.filter(({ courseId }) => courseId === edition.courseId).length < TRIES_A_DAY,
  );

  // The others are said from the first one, so they wait with it.
  if (rested.length === 0 || (toWrite.includes(first) && !rested.includes(first))) {
    return "tooMany";
  }

  if (first !== oldest) {
    await makeFirst(tx, { edition: first, first: oldest });
  }

  const requestId = randomUUID();
  const at = now.toISOString();
  const courseIds = rested.map(({ courseId }) => courseId);

  await changeBrief(tx, {
    change: ({ going }) => ({
      asked: [...today, ...courseIds.map((courseId) => ({ at, courseId }))],
      going: [
        ...going,
        ...courseIds.map((work) => ({
          by: requestId,
          pointIds: [],
          since: new Date().toISOString(),
          work,
        })),
      ],
    }),
    organizationId,
    trainingId,
  });

  await oweFollowUps({
    db: tx,
    followUps: [
      {
        input: { courseIds, job: "writeLaw", organizationId, requestId, trainingId },
        kind: "teams",
      },
    ],
    userId,
  });

  return rested.length === toWrite.length ? "owed" : "tooMany";
}

/** One whose law is newer than our last daily round gets its lessons' names here, which no model writes. */
async function holdNamedCourses(
  tx: TransactionClient,
  asked: { organizationId: string; trainingIds: readonly string[] },
): ReturnType<typeof holdLawCourses> {
  const held = await holdLawCourses(tx, asked);
  const unnamed = [...(held?.courseOf ?? [])].flatMap(([id, course]) => (course ? [] : [id]));

  if (!held || unnamed.length === 0) {
    return held;
  }

  const trainings = await systemDb(tx, asked.organizationId).query.teamsTrainings.findMany({
    columns: { cardId: true },
    where: { id: { in: unnamed } },
  });

  await nameLawCourses(tx, {
    cardIds: trainings.flatMap(({ cardId }) => cardId ?? []),
    organizationId: held.ourId,
  });

  return holdLawCourses(tx, asked);
}

/**
 * In the write that gives them: the courses on a law among these that aren't
 * written in the company's languages are written now, once for everybody and on us. Whoever asks for one that's on its
 * way waits with the others. Any other course is left alone. It never says no to the giving: whoever was given one
 * gets it once it's whole.
 */
export async function askForLaws(
  tx: TransactionClient,
  { now, organizationId, trainingIds, userId }: Asking & { trainingIds: readonly string[] },
): Promise<LawAsk> {
  const held = await holdNamedCourses(tx, { organizationId, trainingIds });
  const asks: LawAsk[] = [];

  await inTurn(new Set(held?.courseOf.values()), async (course) => {
    if (held && course) {
      asks.push(await askForCourse(tx, { course, languages: held.languages, now, userId }));
    }
  });

  return asks.includes("tooMany") ? "tooMany" : "owed";
}

/** By whoever runs training once it failed, or by whoever has it and opens it. It needs what giving it does. */
export async function askForLawAgain(
  tx: TransactionClient,
  { trainingId, ...asking }: Asking & { trainingId: string },
): Promise<LawAsk | "noPlan"> {
  const { now, organizationId } = asking;

  const { closedAt } = foundRow(
    await systemDb(tx, organizationId).query.teamsCompanies.findFirst({
      columns: { closedAt: true },
    }),
  );

  return (await mayGive(tx, { closedAt, now, organizationId }))
    ? askForLaws(tx, { ...asking, trainingIds: [trainingId] })
    : "noPlan";
}
