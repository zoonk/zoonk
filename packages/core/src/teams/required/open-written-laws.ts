import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, db, tables } from "@zoonk/db";
import { startFollowUps } from "../../follow-ups/follow-up-starter";
import { recordFollowUps } from "../../follow-ups/owe-follow-ups";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { findOurCompany } from "../our-company";
import { lockLawCourses } from "../writing/law-courses";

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

/**
 * Nobody opens a law's course before every lesson of one of its languages is written. It answers the ones it opened,
 * for whoever gives them to the people who wait (`listWhoGivesLaw`).
 */
export async function openWritten(
  tx: TransactionClient,
  organizationId: string,
): Promise<string[]> {
  await lockLawCourses(tx, organizationId);
  const client = systemDb(tx, organizationId);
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

/** Internal workflow bridge. */
export async function openWrittenLaws(organizationId: string): Promise<void> {
  await db.transaction((tx) => openWritten(tx, organizationId));
}

/**
 * Once our staff sent lessons. Two batches at once each look after both are saved, so the last one sees all. With
 * nothing left to write, the job only gives it to whoever waited.
 */
export async function openSentTrainings(userId: string): Promise<void> {
  const organizationId = await findOurCompany();

  if (!organizationId) {
    return;
  }

  const opened = await db.transaction(async (tx) => {
    const trainingIds = await openWritten(tx, organizationId);

    await recordFollowUps({
      db: tx,
      followUps: trainingIds.map((trainingId) => ({
        input: {
          courseIds: [],
          job: "writeLaw",
          organizationId,
          requestId: randomUUID(),
          trainingId,
        },
        kind: "teams",
      })),
      userId,
    });

    return trainingIds;
  });

  if (opened.length > 0) {
    await startFollowUps(userId);
  }
}
