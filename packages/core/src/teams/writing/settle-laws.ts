import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, db, tables } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { startFollowUps } from "../../follow-ups/follow-up-starter";
import { recordFollowUps } from "../../follow-ups/owe-follow-ups";
import { matching } from "../access/matching";
import { getTeamsTag } from "../access/run-teams-capability";
import { type SystemDb, everyCompanyDb, systemDb } from "../access/system-db";
import { findOurCompany } from "../our-company";
import { GIVE_WORK, changeBrief, isAlive, readBrief } from "../trainings/brief";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";
import { TAKEN_AS_IT_IS, lockLawCourses } from "./law-courses";

async function findWritten(tx: TransactionClient, client: SystemDb) {
  const waiting = await client.query.teamsEditions.findMany({
    where: { readyAt: { isNull: true } },
  });

  const courses = await tx.query.courses.findMany({
    where: { id: { in: waiting.map(({ courseId }) => courseId) } },
    with: {
      courseChapters: {
        with: {
          chapter: {
            columns: {},
            with: {
              lessons: { columns: {}, with: { lesson: { columns: { contentStatus: true } } } },
            },
          },
        },
      },
    },
  });

  const written = new Set(
    courses.flatMap(({ courseChapters, id }) => {
      const lessons = courseChapters.flatMap(({ chapter }) => chapter.lessons);

      return lessons.length > 0 &&
        lessons.every(({ lesson }) => lesson.contentStatus === "completed")
        ? [id]
        : [];
    }),
  );

  return waiting.filter(({ courseId }) => written.has(courseId));
}

/** Nobody opens a law's course before every lesson of one of its languages is written. */
async function openWritten(tx: TransactionClient, client: SystemDb): Promise<string[]> {
  const written = await findWritten(tx, client);

  await client
    .update(tables.teamsEditions)
    .set({ readyAt: new Date() })
    .where(
      matching.teamsEditions({
        id: { in: written.map(({ id }) => id) },
        readyAt: { isNull: true },
      }),
    );

  await client
    .update(tables.teamsTrainings)
    .set({ state: "ready" })
    .where(
      matching.teamsTrainings({
        id: { in: written.map(({ trainingId }) => trainingId) },
        state: "draft",
      }),
    );

  return [...new Set(written.map(({ trainingId }) => trainingId))];
}

function listOurs(client: SystemDb) {
  return client.query.teamsTrainings.findMany({
    orderBy: { id: "asc" },
    where: { cardId: { isNotNull: true } },
    with: { editions: EDITIONS_IN_ORDER },
  });
}

type Ours = Awaited<ReturnType<typeof listOurs>>[number];

/** The languages that came, the one whose ask just ended, and those whose run died. Without the first one, none can be said. */
function listOver({ brief, editions }: Ours, ended: string | null): Set<string> {
  const { going } = readBrief(brief);
  const [first] = editions;

  const isStuck =
    first?.readyAt === null &&
    going.some(({ by, work }) => by === ended && work === first.courseId);

  const ready = new Set(editions.flatMap(({ courseId, readyAt }) => (readyAt ? [courseId] : [])));

  const over = going.filter(
    (ask) =>
      ask.work !== GIVE_WORK &&
      (isStuck || ask.by === ended || ready.has(ask.work) || !isAlive(ask)),
  );

  return new Set(over.map(({ work }) => work));
}

export type GivesLaw = { organizationId: string; trainingId: string };

/** Every company that gives this law with our course. */
export async function listWhoGivesLaw(
  tx: TransactionClient,
  cardId: string | null,
): Promise<GivesLaw[]> {
  const given = cardId
    ? await everyCompanyDb(tx).query.teamsTrainings.findMany({
        columns: { id: true, organizationId: true },
        orderBy: { id: "asc" },
        where: {
          ...TAKEN_AS_IT_IS,
          assignments: { kind: "training", stoppedAt: { isNull: true } },
          cardId,
          state: "ready",
        },
      })
    : [];

  return given.map(({ id: trainingId, organizationId }) => ({ organizationId, trainingId }));
}

/** Work is owed by somebody with an account. Any of theirs does, since it's for all of them. */
async function findWhoOwes(tx: TransactionClient, { cardId, editions }: Ours) {
  const gives = editions.some(({ readyAt }) => readyAt) ? await listWhoGivesLaw(tx, cardId) : [];

  const person = await everyCompanyDb(tx).query.teamsPeople.findFirst({
    columns: { userId: true },
    orderBy: { id: "asc" },
    where: {
      leftOn: { isNull: true },
      organizationId: { in: gives.map(({ organizationId }) => organizationId) },
      userId: { isNotNull: true },
    },
  });

  return person?.userId ?? null;
}

/** Whoever waited gets it from a run of its own, owed here, so nothing that stops in between leaves them without it. */
async function settle(
  tx: TransactionClient,
  { over, training }: { over: ReadonlySet<string>; training: Ours },
): Promise<string | null> {
  const { id: trainingId, organizationId } = training;
  const userId = await findWhoOwes(tx, training);
  const requestId = randomUUID();
  const at = new Date().toISOString();

  await changeBrief(tx, {
    change: ({ going }) => ({
      going: [
        ...going.filter((ask) => !over.has(ask.work) && (ask.work !== GIVE_WORK || isAlive(ask))),
        ...(userId ? [{ by: requestId, pointIds: [], since: at, work: GIVE_WORK }] : []),
      ],
      settledAt: at,
    }),
    organizationId,
    trainingId,
  });

  if (userId) {
    await recordFollowUps({
      db: tx,
      followUps: [
        { input: { job: "giveLaw", organizationId, requestId, trainingId }, kind: "teams" },
      ],
      userId,
    });
  }

  return userId;
}

/** What `settleLaws` writes and starts, without the pages that kept what was there. For a script outside of Next. @internal */
export async function settleWritten(
  ended: string | null,
): Promise<{ opened: number; organizationId: string } | null> {
  const organizationId = await findOurCompany();

  if (!organizationId) {
    return null;
  }

  const { opened, userIds } = await db.transaction(async (tx) => {
    await lockLawCourses(tx, organizationId);
    const client = systemDb(tx, organizationId);
    const openedIds = new Set(await openWritten(tx, client));
    const owing = new Set<string | null>();

    await inTurn(await listOurs(client), async (training) => {
      const over = listOver(training, ended);

      if (over.size > 0 || openedIds.has(training.id)) {
        owing.add(await settle(tx, { over, training }));
      }
    });

    return { opened: openedIds.size, userIds: [...owing].filter((id) => id !== null) };
  });

  await Promise.all(userIds.map((userId) => startFollowUps(userId)));
  return { opened, organizationId };
}

/**
 * Once a run is through with an ask (`ended`, its `by`: the same step can run again after somebody asked anew), our
 * staff sent lessons, or a day passed: opens each language that's whole, and ends the asks that are over. Either way
 * whoever waited for one gets the course now. It answers how many courses opened.
 */
export async function settleLaws(ended: string | null = null): Promise<number> {
  const settled = await settleWritten(ended);

  if (settled && settled.opened > 0) {
    revalidateCourseContent([getTeamsTag(settled.organizationId)]);
  }

  return settled?.opened ?? 0;
}
