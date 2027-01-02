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
import { lockPeople } from "../work/_utils/lock-people";
import { mayGive } from "../work/_utils/may-give";
import { type LawCourse, hasFailed, holdLawCourses, isWholeIn, pickEditions } from "./law-courses";

/** What fails is ours to pay, so a course that keeps failing waits for tomorrow. */
const TRIES_A_DAY = MAX_LESSON_DRAFTS;

type Edition = LawCourse["editions"][number];

type Asking = {
  /** Only the languages asked for before that failed, or died with their run, and the one they're said from. */
  isAgain?: boolean;
  now: Date;
  organizationId: string;
  userId: string;
};

/** `owed`: it's being written, or about to be. `nothing`: it's all there, or none of it failed. */
type LawAsk = "noPlan" | "nothing" | "owed" | "tooMany";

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

/** The brief says which languages are wanted, so whichever run comes next writes them all. */
async function askForCourse(
  tx: TransactionClient,
  {
    course: { editions, id: trainingId, organizationId, ...course },
    isAgain = false,
    languages,
    now,
    userId,
  }: Omit<Asking, "organizationId"> & { course: LawCourse; languages: readonly string[] },
): Promise<LawAsk> {
  const brief = readBrief(course.brief);
  const all = pickEditions(editions, languages);
  const theirs = isAgain ? all.filter((edition) => hasFailed(brief, edition)) : all;
  const [oldest] = editions;

  if (isAgain && theirs.length === 0) {
    return "nothing";
  }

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

  const at = now.toISOString();
  const courseIds = rested.map(({ courseId }) => courseId);

  await changeBrief(tx, {
    change: ({ asked, going }) => ({
      asked: [
        ...asked.filter((ask) => ask.at >= since || !courseIds.includes(ask.courseId)),
        ...courseIds.map((courseId) => ({ at, courseId })),
      ],
      going: [
        ...going,
        ...courseIds.map((work) => ({
          by: randomUUID(),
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
    followUps: [{ input: { job: "writeLaw", organizationId, trainingId }, kind: "teams" }],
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
 * The only way a law's course of ours is asked for, whoever asks: the ones among these that aren't written in the
 * company's languages are written now, once for everybody and on us. Whoever asks for one that's on its way waits with
 * the others, and any other course is left alone. It needs what giving it does.
 *
 * Call it before giving it in the same write, with the people who get it there: whoever reads a language that's wanted
 * waits for that one. They're held first, as whatever gives to somebody does.
 */
export async function askForLaws(
  tx: TransactionClient,
  {
    personIds = [],
    trainingIds,
    ...asking
  }: Asking & { personIds?: readonly string[]; trainingIds: readonly string[] },
): Promise<LawAsk> {
  const { now, organizationId } = asking;
  await lockPeople(tx, { organizationId, personIds });
  const held = await holdNamedCourses(tx, { organizationId, trainingIds });

  const unwritten = new Set(
    [...(held?.courseOf.values() ?? [])].filter(
      (course) => course !== null && held && !isWholeIn(course, held.languages),
    ),
  );

  if (!held || unwritten.size === 0) {
    return "nothing";
  }

  const { closedAt } = foundRow(
    await systemDb(tx, organizationId).query.teamsCompanies.findFirst({
      columns: { closedAt: true },
    }),
  );

  if (!(await mayGive(tx, { closedAt, now, organizationId }))) {
    return "noPlan";
  }

  const asks = new Set<LawAsk>();

  await inTurn(unwritten, async (course) => {
    if (course) {
      asks.add(await askForCourse(tx, { ...asking, course, languages: held.languages }));
    }
  });

  return (["tooMany", "owed"] as const).find((ask) => asks.has(ask)) ?? "nothing";
}
