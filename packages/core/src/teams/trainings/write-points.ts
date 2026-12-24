import { randomUUID } from "node:crypto";
import { type TeamsPoint, type TransactionClient, prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { type TeamsActor } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { findPayer, requestWriting } from "../writing/request-writing";
import { openWaitingLessons } from "../writing/waiting-lessons";
import { findTeachableCourse } from "./find-teachable-course";
import { isGiven, lockTraining } from "./lock-training";
import { findClosestLesson } from "./points/closest-lesson";
import { hashText } from "./points/point-pages";
import { SHOWN, findPoints, pointIdsSchema } from "./settle-points";

const MAX_WORDS = 400;

/** One a lesson teaches already isn't added again. */
const MISSING = new Set<TeamsPoint["state"]>(["companyPart", "leftOut", "open"]);

type LessonForPoint = { lessonId: string; pointIds: string[] };

/** Each rule goes to the lesson closest to it, so no two lessons are written again for one rule. */
async function placeInLessons(
  tx: TransactionClient,
  {
    courseId,
    organizationId,
    points,
  }: { courseId: string; organizationId: string; points: readonly TeamsPoint[] },
): Promise<LessonForPoint[]> {
  const course = await findTeachableCourse(tx, { courseId, organizationId });
  const written = course?.lessons.filter(({ isTest, isWritten }) => isWritten && !isTest) ?? [];

  if (written.length === 0) {
    return refuse("unwritten");
  }

  const placed = await Promise.all(
    points.map(async ({ earlierWords, id, lessonId, words }) => ({
      id,
      lessonId:
        written.find((lesson) => lesson.id === lessonId)?.id ??
        (await findClosestLesson(tx, { lessons: written, words: words || (earlierWords ?? "") })),
    })),
  );

  return [...Map.groupBy(placed, ({ lessonId }) => lessonId)].map(([lessonId, group]) => ({
    lessonId,
    pointIds: group.map(({ id }) => id),
  }));
}

/**
 * What a page stopped saying is out of the course once its lesson is written without it. It's kept until somebody
 * says yes to that lesson, or drops it.
 */
function toWritten(point: TeamsPoint, personId: string) {
  return point.words === ""
    ? { settledById: personId, state: "leftOut" as const }
    : { settledById: null, state: "open" as const, why: null };
}

type Writing = { actor: TeamsActor; db: CompanyDb; now: Date; tx: TransactionClient };

/**
 * Has the lessons closest to some rules written again with them in, or without what a page dropped. What comes back
 * is read again before anybody's yes, and people who take the course keep what they have until then.
 */
async function writeWithPoints(
  { actor, db, now, tx }: Writing,
  { points, trainingId }: { points: readonly TeamsPoint[]; trainingId: string },
): Promise<number> {
  const { organizationId, personId, userId } = actor;
  const training = await lockTraining(tx, { organizationId, trainingId });
  const [edition] = training?.editions ?? [];

  if (!training || training.state === "retired" || !edition) {
    return notThere();
  }

  const { courseId } = edition;
  const lessons = await placeInLessons(tx, { courseId, organizationId, points });
  const byId = new Map(points.map((point) => [point.id, point]));

  await Promise.all(
    lessons.flatMap(({ lessonId, pointIds }) =>
      pointIds.flatMap((id) => {
        const point = byId.get(id);

        return point
          ? [
              db.teamsPoint.updateMany({
                data: { ...toWritten(point, personId), lessonId },
                where: { id },
              }),
            ]
          : [];
      }),
    ),
  );

  const lessonIds = lessons.map(({ lessonId }) => lessonId);
  // Nobody takes a draft, so it's written over. What somebody has waits for a yes.
  const isTaken = training.state !== "draft" || (await isGiven(tx, { organizationId, trainingId }));

  const asked = await requestWriting(tx, {
    again: !isTaken,
    courseId,
    lessons: isTaken ? await openWaitingLessons(tx, { lessonIds, organizationId }) : lessonIds,
    now,
    payer: await findPayer(tx, { now, organizationId, trainingId }),
    userId,
  });

  return asked.status === "owed" ? asked.lessonIds.length : refuse(asked.status);
}

/** How many lessons `addPoints` writes again for these, so the press says what they cost in all. */
export const countLessonsToAdd = defineTeamsRead({
  input: z.strictObject({ pointIds: pointIdsSchema, trainingId: uuidSchema() }),
  name: "countLessonsToAdd",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId }, db }, { pointIds, trainingId }) => {
    const [points, edition] = await Promise.all([
      findPoints(db, { pointIds, trainingId }),
      db.teamsEdition.findFirst({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        where: { trainingId },
      }),
    ]);

    if (!edition) {
      return notThere();
    }

    const { courseId } = edition;
    const lessons = await placeInLessons(prisma, { courseId, organizationId, points });
    return { lessons: lessons.length };
  },
  tool: false,
});

/** Puts what the documents say and the course doesn't into it. The press showed about what it costs. */
export const addPoints = defineTeamsChange({
  input: z.strictObject({ pointIds: pointIdsSchema, trainingId: uuidSchema() }),
  name: "addPoints",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { pointIds, trainingId }) => {
    const points = await findPoints(db, { pointIds, trainingId });

    if (
      points.some(
        ({ lessonId, state, words }) => !MISSING.has(state) || (words === "" && !lessonId),
      )
    ) {
      return notThere();
    }

    const lessons = await writeWithPoints({ actor, db, now, tx }, { points, trainingId });

    return {
      aboutId: trainingId,
      after: {
        added: points
          .map(({ earlierWords, words }) => words || (earlierWords ?? ""))
          .slice(0, SHOWN),
      },
      before: null,
      output: { lessons },
    };
  },
  tool: false,
});

/**
 * Changes a course in somebody's own words. What they typed is one more thing it has to say, kept like the ones its
 * documents hold, so nobody loses it when the lesson is written again. Without a lesson it goes to the closest one.
 */
export const changeInWords = defineTeamsChange({
  input: z.strictObject({
    lessonId: uuidSchema().optional(),
    trainingId: uuidSchema(),
    words: z.string().trim().min(1).max(MAX_WORDS),
  }),
  name: "changeInWords",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { lessonId = null, trainingId, words }) => {
    if ((await db.teamsTraining.count({ where: { id: trainingId } })) === 0) {
      return notThere();
    }

    const point = await db.teamsPoint.create({
      data: { key: `said:${randomUUID()}`, lessonId, textHash: hashText(words), trainingId, words },
    });

    const lessons = await writeWithPoints({ actor, db, now, tx }, { points: [point], trainingId });
    return { aboutId: trainingId, after: { words }, before: null, output: { lessons } };
  },
  tool: false,
});
