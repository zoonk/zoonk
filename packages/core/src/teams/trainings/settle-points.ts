import { type TeamsPoint, type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { findPayer, requestWriting } from "../writing/request-writing";
import { openWaitingLessons } from "../writing/waiting-lessons";
import { findTeachableCourse } from "./find-teachable-course";
import { isGiven, lockTraining } from "./lock-training";
import { findClosestLesson } from "./points/closest-lesson";

const MAX_POINTS = 500;
const MAX_WHY = 400;
/** What the history shows of a long list. */
const SHOWN = 5;

const pointIdsSchema = z.array(uuidSchema()).min(1).max(MAX_POINTS);

async function findPoints(
  db: CompanyDb,
  { pointIds, trainingId }: { pointIds: readonly string[]; trainingId: string },
): Promise<TeamsPoint[]> {
  const ids = [...new Set(pointIds)];
  const points = await db.teamsPoint.findMany({ where: { id: { in: ids }, trainingId } });
  return points.length === ids.length ? points : notThere();
}

/**
 * A person decides what happens to something the documents say and the course doesn't, with their name on it:
 * `leftOut` on purpose, `companyPart` when the company does that one itself, `taught` when they read the lesson
 * and it's there, and `open` to look at it again.
 */
export const settlePoints = defineTeamsChange({
  input: z.strictObject({
    as: z.enum(["companyPart", "leftOut", "open", "taught"]),
    pointIds: pointIdsSchema,
    trainingId: uuidSchema(),
    why: z.string().trim().max(MAX_WHY).optional(),
  }),
  name: "settlePoints",
  needs: "writes",
  output: z.object({ settled: z.int() }),
  reach: "company",
  run: async ({ actor, db }, { as, pointIds, trainingId, why }) => {
    const points = await findPoints(db, { pointIds, trainingId });
    const isOpen = as === "open";

    await db.teamsPoint.updateMany({
      data: {
        // Whoever settles it read the new words, so there's nothing left to compare.
        ...(!isOpen && { earlierWords: null }),
        settledById: isOpen ? null : actor.personId,
        state: as,
        why: isOpen ? null : (why ?? null),
      },
      where: { id: { in: points.map(({ id }) => id) } },
    });

    // The page stopped saying these, so once somebody looked there's nothing to keep.
    if (!isOpen) {
      await db.teamsPoint.deleteMany({
        where: { id: { in: points.map(({ id }) => id) }, words: "" },
      });
    }

    return {
      aboutId: trainingId,
      after: { as, points: points.length, ...(why && { why }) },
      before: { said: points.map(({ words }) => words).slice(0, SHOWN) },
      output: { settled: points.length },
    };
  },
  tool: false,
});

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
  const written = course?.lessons.filter(({ isWritten }) => isWritten) ?? [];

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

/**
 * Has the lessons closest to some missing rules written again with them in, or without what a page dropped. The press showed about what it costs.
 * What comes back is read again before anybody's yes, and people who take the course keep what they have until then.
 */
export const addPoints = defineTeamsChange({
  input: z.strictObject({ pointIds: pointIdsSchema, trainingId: uuidSchema() }),
  name: "addPoints",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { pointIds, trainingId }) => {
    const { organizationId, userId } = actor;
    const points = await findPoints(db, { pointIds, trainingId });
    const training = await lockTraining(tx, { organizationId, trainingId });
    const [edition] = training?.editions ?? [];

    if (!training || training.state === "retired" || !edition) {
      return notThere();
    }

    if (
      points.some(
        ({ lessonId, state, words }) => !MISSING.has(state) || (words === "" && !lessonId),
      )
    ) {
      return notThere();
    }

    const { courseId } = edition;
    const lessons = await placeInLessons(tx, { courseId, organizationId, points });

    const byId = new Map(points.map((point) => [point.id, point]));

    await Promise.all(
      lessons.flatMap(({ lessonId, pointIds: ids }) =>
        ids.flatMap((id) => {
          const point = byId.get(id);

          return point
            ? [
                db.teamsPoint.updateMany({
                  data: { ...toWritten(point, actor.personId), lessonId },
                  where: { id },
                }),
              ]
            : [];
        }),
      ),
    );

    const lessonIds = lessons.map(({ lessonId }) => lessonId);
    // Nobody takes a draft, so it's written over. What somebody has waits for a yes.
    const isTaken =
      training.state !== "draft" || (await isGiven(tx, { organizationId, trainingId }));

    const asked = await requestWriting(tx, {
      again: !isTaken,
      courseId,
      lessons: isTaken ? await openWaitingLessons(tx, { lessonIds, organizationId }) : lessonIds,
      now,
      payer: await findPayer(tx, { now, organizationId, trainingId }),
      userId,
    });

    if (asked.status !== "owed") {
      return refuse(asked.status);
    }

    return {
      aboutId: trainingId,
      after: {
        added: points
          .map(({ earlierWords, words }) => words || (earlierWords ?? ""))
          .slice(0, SHOWN),
      },
      before: null,
      output: { lessons: asked.lessonIds.length },
    };
  },
  tool: false,
});
