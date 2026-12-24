import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { findPayer, requestWriting } from "../writing/request-writing";
import { dropCourseTest, findCourseTest, makeCourseTest, placeCourseTest } from "./course-test";
import { findTeachableCourse } from "./find-teachable-course";
import { finishWhoWaited } from "./finish-who-waited";
import { isGiven, lockTraining } from "./lock-training";

/** Eight right answers in ten, until somebody sets another mark. */
const USUAL_MARK = 80;
const LOWEST_MARK = 50;
const HIGHEST_MARK = 100;

type Named = { organizationId: string; trainingId: string };
type Training = NonNullable<Awaited<ReturnType<typeof lockTraining>>>;

/** Only a company's own course can end with a test: a law's has its own, and one of Zoonk's isn't theirs to change. */
async function holdOwnCourse(tx: TransactionClient, named: Named) {
  const training = await lockTraining(tx, named);
  const [first] = training?.editions ?? [];

  if (!training || !first || training.state === "retired") {
    return notThere();
  }

  const course = await findTeachableCourse(tx, first);

  if (training.cardId || !course?.isOwn) {
    return refuse("notOwn");
  }

  return { course, first, training };
}

async function setMark(db: CompanyDb, { mark, id }: { id: string; mark: number | null }) {
  await db.teamsTraining.updateMany({ data: { mark }, where: { id } });
}

/** One statement after another: an interactive transaction runs one at a time. */
async function forEachEdition<Answer>(
  editions: Training["editions"],
  act: (edition: Training["editions"][number]) => Promise<Answer>,
): Promise<Answer[]> {
  return editions.reduce<Promise<Answer[]>>(async (earlier, edition) => {
    const answers = await earlier;
    return [...answers, await act(edition)];
  }, Promise.resolve([]));
}

/**
 * Has the questions at the end of a course written from its lessons, in each of its languages, or again after its
 * lessons changed. The press showed about what it costs. A draft gets them at once. A course people take keeps what
 * it has until somebody reads them and says yes.
 */
export const writeCourseTest = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "writeCourseTest",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, db, now, tx }, { trainingId }) => {
    const named = { organizationId, trainingId };
    const { course, first, training } = await holdOwnCourse(tx, named);

    if (course.lessons.length === 0 || course.lessons.some(({ isWritten }) => !isWritten)) {
      return refuse("unwritten");
    }

    const made = await forEachEdition(training.editions, (edition) => makeCourseTest(tx, edition));
    const isTaken = training.state !== "draft" || (await isGiven(tx, named));

    if (!isTaken) {
      await forEachEdition(training.editions, (edition) => placeCourseTest(tx, edition));
      await setMark(db, { id: trainingId, mark: training.mark ?? USUAL_MARK });
    }

    const asked = await requestWriting(tx, {
      courseId: first.courseId,
      lessons: made.flatMap((id) => id ?? []),
      now,
      payer: await findPayer(tx, { ...named, now }),
      userId,
    });

    return asked.status === "owed"
      ? {
          aboutId: trainingId,
          after: { again: training.mark !== null },
          before: null,
          output: { lessons: asked.lessonIds.length },
        }
      : refuse(asked.status);
  },
  tool: false,
});

/** Puts what waits at the end of the course. A language with no test yet waits until it's brought up to date. */
async function placeTests(
  tx: TransactionClient,
  { db, now, training }: { db: CompanyDb; now: Date; training: Training },
): Promise<void> {
  const [first] = training.editions;

  const tests = await forEachEdition(training.editions, async (edition) => ({
    edition,
    test: await findCourseTest(tx, edition),
  }));

  const waiting = tests.filter(({ test }) => test && !test.isPlaced);
  const ofFirst = tests.find(({ edition }) => edition.id === first?.id)?.test;

  if (!ofFirst) {
    return refuse("noTest");
  }

  if (waiting.some(({ test }) => !test?.isWritten)) {
    return refuse("unwritten");
  }

  if (!ofFirst.isPlaced && !first?.readLessonIds.includes(ofFirst.id)) {
    return refuse("unread");
  }

  await forEachEdition(
    waiting.map(({ edition }) => edition),
    (edition) => placeCourseTest(tx, edition),
  );

  const without = tests.filter(({ test }) => !test).map(({ edition }) => edition.id);

  await db.teamsEdition.updateMany({
    data: { behindSince: now, readyAt: null },
    where: { id: { in: without } },
  });
}

/**
 * How many of ten somebody needs to pass, which also says yes to a test that waits. Null takes the test out. Whoever
 * began the course without a test finishes it without one, and nobody waits for one that's gone.
 */
export const setCourseMark = defineTeamsChange({
  input: z.strictObject({
    /** In percent. */
    mark: z.int().min(LOWEST_MARK).max(HIGHEST_MARK).nullable(),
    trainingId: uuidSchema(),
  }),
  name: "setCourseMark",
  needs: "writes",
  output: z.object({ mark: z.int().nullable() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, db, now, tx }, { mark, trainingId }) => {
    const { training } = await holdOwnCourse(tx, { organizationId, trainingId });

    if (mark === null) {
      await forEachEdition(training.editions, (edition) => dropCourseTest(tx, edition));
      await setMark(db, { id: trainingId, mark });
      await finishWhoWaited(tx, { organizationId, userId });
    } else {
      await placeTests(tx, { db, now, training });
      await setMark(db, { id: trainingId, mark });
    }

    return {
      aboutId: trainingId,
      after: { mark },
      before: { mark: training.mark },
      output: { mark },
    };
  },
  tool: false,
});
