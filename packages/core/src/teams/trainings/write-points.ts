import { randomUUID } from "node:crypto";
import {
  type TeamsPoint,
  type TransactionClient,
  asc,
  db,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { type TeamsActor } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { findFirstLessonId } from "../languages/language-pair";
import { findPayer, requestWriting } from "../writing/request-writing";
import { openWaitingLessons } from "../writing/waiting-lessons";
import { listGoing, readBrief } from "./brief";
import { findTeachableCourse } from "./find-teachable-course";
import { isGiven, lockKeptCourse, lockTraining } from "./lock-training";
import { findClosestLesson } from "./points/closest-lesson";
import { SHOWN, findPoints, pointIdsSchema } from "./settle-points";

const MAX_WORDS = 400;

/** What somebody typed for a course to say, beside what its documents do. */
const SAID = "said:";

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

type Written = { isRepeat: boolean; lessons: number };

/**
 * What comes back is read again before anybody's yes, and people who take the course keep what they have
 * until then. A rule that's being written in isn't asked for again, by the same press or by somebody else's: the
 * lesson would be paid for twice.
 */
async function writeWithPoints(
  { actor, db: client, now, tx }: Writing,
  { points: asked, trainingId }: { points: readonly TeamsPoint[]; trainingId: string },
): Promise<Written> {
  const { organizationId, personId, userId } = actor;
  const { edition, training } = await lockKeptCourse(tx, { organizationId, trainingId });

  const { courseId } = edition;
  const going = listGoing(readBrief(training.brief), courseId);
  const coming = new Set(going.flatMap(({ pointIds }) => pointIds));
  const points = asked.filter(({ id }) => !coming.has(id));

  if (points.length === 0) {
    const same = await placeInLessons(tx, { courseId, organizationId, points: asked });
    return { isRepeat: true, lessons: same.length };
  }

  const lessons = await placeInLessons(tx, { courseId, organizationId, points });
  const byId = new Map(points.map((point) => [point.id, point]));

  await Promise.all(
    lessons.flatMap(({ lessonId, pointIds }) =>
      pointIds.flatMap((id) => {
        const point = byId.get(id);

        return point
          ? [
              client
                .update(tables.teamsPoints)
                .set({ ...toWritten(point, personId), lessonId })
                .where(eq(tables.teamsPoints.id, id)),
            ]
          : [];
      }),
    ),
  );

  const lessonIds = lessons.map(({ lessonId }) => lessonId);
  // Nobody takes a draft, so it's written over. What somebody has waits for a yes.
  const isTaken = training.state !== "draft" || (await isGiven(tx, { organizationId, trainingId }));

  const written = await requestWriting(tx, {
    again: !isTaken,
    courseId,
    lessons: isTaken ? await openWaitingLessons(tx, { lessonIds, organizationId }) : lessonIds,
    now,
    payer: await findPayer(tx, { now, organizationId, trainingId }),
    pointIds: points.map(({ id }) => id),
    userId,
  });

  return written.status === "owed"
    ? { isRepeat: false, lessons: written.lessonIds.length }
    : refuse(written.status);
}

export const countLessonsToAdd = defineTeamsRead({
  input: z.strictObject({ pointIds: pointIdsSchema, trainingId: uuidSchema() }),
  name: "countLessonsToAdd",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client }, { pointIds, trainingId }) => {
    const [points, edition] = await Promise.all([
      findPoints(client, { pointIds, trainingId }),
      client.query.teamsEditions.findFirst({
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: { trainingId },
      }),
    ]);

    if (!edition) {
      return notThere();
    }

    const { courseId } = edition;
    const lessons = await placeInLessons(db, { courseId, organizationId, points });
    return { lessons: lessons.length };
  },
  tool: false,
});

export const addPoints = defineTeamsChange({
  input: z.strictObject({ pointIds: pointIdsSchema, trainingId: uuidSchema() }),
  name: "addPoints",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor, db: client, now, tx }, { pointIds, trainingId }) => {
    const points = await findPoints(client, { pointIds, trainingId });

    if (
      points.some(
        ({ lessonId, state, words }) => !MISSING.has(state) || (words === "" && !lessonId),
      )
    ) {
      return notThere();
    }

    const written = await writeWithPoints({ actor, db: client, now, tx }, { points, trainingId });
    const { isRepeat, lessons } = written;

    return {
      aboutId: trainingId,
      after: {
        added: points
          .map(({ earlierWords, words }) => words || (earlierWords ?? ""))
          .slice(0, SHOWN),
      },
      before: null,
      isRepeat,
      output: { lessons },
    };
  },
  tool: false,
});

/**
 * What they typed is one more thing the course has to say, kept like the ones its documents hold, so nobody
 * loses it when the lesson is written again. Without a lesson it goes to the closest one.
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
  run: async ({ actor, db: client, now, tx }, { lessonId: asked, trainingId, words }) => {
    const { organizationId } = actor;

    if (!(await lockTraining(tx, { organizationId, trainingId }))) {
      return notThere();
    }

    const lessonId = asked
      ? await findFirstLessonId(tx, { lessonId: asked, organizationId, trainingId })
      : null;

    // Asked of one that isn't there, it would go to another lesson, which nobody asked to change.
    if (
      lessonId &&
      (await tx.$count(
        tables.lessons,
        matching.lessons({ contentStatus: { ne: "completed" }, id: lessonId }),
      )) > 0
    ) {
      return refuse("unwritten");
    }

    // Words the course doesn't say yet are one thing to say, however often they're sent.
    const said = await client.query.teamsPoints.findFirst({
      where: {
        ...(lessonId && { lessonId }),
        key: { like: `${SAID}%` },
        state: "open",
        trainingId,
        words,
      },
    });

    const point =
      said ??
      foundRow(
        await client
          .insert(tables.teamsPoints)
          .values({
            key: `${SAID}${randomUUID()}`,
            lessonId,
            textHash: sha256(words),
            trainingId,
            words,
          })
          .returning(),
      );

    const written = await writeWithPoints(
      { actor, db: client, now, tx },
      { points: [point], trainingId },
    );

    const { isRepeat, lessons } = written;

    return { aboutId: trainingId, after: { words }, before: null, isRepeat, output: { lessons } };
  },
  tool: false,
});
