import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { type TeamsActor, holdsNeed } from "../access/teams-actor";
import { refuse } from "../access/teams-answer";
import { giveOut } from "../giving/give-out";
import { markBehind } from "../languages/language-pair";
import { findPayer, requestCheck } from "../writing/request-writing";
import { dropWaitingLessons, listWaitingLessons } from "../writing/waiting-lessons";
import { changeBrief, dateLessons, isUnchecked, readBrief } from "./brief";
import { findTeachableCourse } from "./find-teachable-course";
import { lockKeptCourse } from "./lock-training";
import { publishWaitingLessons } from "./publish-waiting-lessons";

const MAX_NEWS = 400;

type Given = { organizationId: string; trainingId: string };

async function findWaiting(tx: TransactionClient, given: Given) {
  const { edition, training } = await lockKeptCourse(tx, given);

  const { organizationId } = given;
  const course = await findTeachableCourse(tx, { ...edition, organizationId });

  const waiting = await listWaitingLessons(tx, {
    lessonIds: course?.lessons.map(({ id }) => id) ?? [],
    organizationId,
  });

  return waiting.length > 0 ? { edition, training, waiting } : refuse("nothingWaits");
}

/** Only whoever took the version before hears what changed. Everybody else gets the new course. */
async function tellWhoTookIt(
  { actor, db, now, tx }: { actor: TeamsActor; db: CompanyDb; now: Date; tx: TransactionClient },
  { trainingId, version, words }: { trainingId: string; version: number; words: string },
): Promise<void> {
  const { organizationId, personId, userId } = actor;

  await db
    .update(tables.teamsTrainings)
    .set({ version })
    .where(eq(tables.teamsTrainings.id, trainingId));

  const { id: assignmentId } = foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({
        forEveryone: true,
        givenById: personId,
        kind: "news",
        newsVersion: version,
        trainingId,
        whoeverJoins: false,
        words,
      })
      .returning(),
  );

  await giveOut(tx, { assignmentId, now, organizationId, userId });
}

/**
 * Only once each was opened and nothing the course's documents say is open. `news` is what whoever took the
 * version before is told, in a line. Whoever is in the middle of it finishes the one they started.
 */
export const publishCourseChanges = defineTeamsChange({
  input: z.strictObject({
    news: z.string().trim().min(1).max(MAX_NEWS).nullable(),
    trainingId: uuidSchema(),
  }),
  name: "publishCourseChanges",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { news, trainingId }) => {
    const { organizationId } = actor;
    const { edition, training, waiting } = await findWaiting(tx, { organizationId, trainingId });
    const read = new Set(edition.readLessonIds);

    if (news !== null && !holdsNeed(actor, "runs") && training.keeperId !== actor.personId) {
      return refuse("keeperOnly");
    }

    if (waiting.some(({ isWritten }) => !isWritten)) {
      return refuse("unwritten");
    }

    if (waiting.some(({ id }) => !read.has(id))) {
      return refuse("unread");
    }

    if (isUnchecked(readBrief(training.brief), edition.courseId)) {
      return refuse("unchecked");
    }

    if (
      (await db.$count(tables.teamsPoints, matching.teamsPoints({ state: "open", trainingId }))) > 0
    ) {
      return refuse("openPoints");
    }

    await publishWaitingLessons(tx, { edition, waiting });
    const published = waiting.map(({ lessonId }) => lessonId);

    await changeBrief(tx, {
      change: (brief) => ({ asOf: dateLessons(brief, { at: now, lessonIds: published }) }),
      organizationId,
      trainingId,
    });

    await markBehind(tx, { at: now, lessonIds: published, organizationId, trainingId });

    await db
      .delete(tables.teamsPoints)
      .where(matching.teamsPoints({ lessonId: { in: [...published] }, trainingId, words: "" }));

    await db
      .update(tables.teamsPoints)
      .set({ earlierWords: null })
      .where(matching.teamsPoints({ lessonId: { in: [...published] }, trainingId }));

    if (news !== null) {
      await tellWhoTookIt(
        { actor, db, now, tx },
        { trainingId, version: training.version + 1, words: news },
      );
    }

    return {
      aboutId: trainingId,
      after: { lessons: waiting.map(({ title }) => title), news },
      before: null,
      output: { lessons: waiting.length },
    };
  },
  tool: false,
});

export const dropCourseChanges = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "dropCourseChanges",
  needs: "writes",
  output: z.object({ dropped: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, db, now, tx }, { trainingId }) => {
    const { edition, waiting } = await findWaiting(tx, { organizationId, trainingId });
    const lessonIds = waiting.map(({ lessonId }) => lessonId);
    await dropWaitingLessons(tx, { lessonIds, organizationId });

    // They were seen to be taught, or taken out, by a version that's gone.
    await db
      .update(tables.teamsPoints)
      .set({ settledById: null, state: "open", why: null })
      .where(
        matching.teamsPoints({
          OR: [{ settledById: { isNull: true }, state: "taught" }, { words: "" }],
          lessonId: { in: [...lessonIds] },
          trainingId,
        }),
      );

    await changeBrief(tx, {
      change: ({ owed }) => ({ owed: { ...owed, check: now.toISOString() } }),
      organizationId,
      trainingId,
    });

    // The lesson people have still says most of them. With no room on the bill it stays owed, and the page says so.
    await requestCheck(tx, {
      courseId: edition.courseId,
      now,
      payer: await findPayer(tx, { now, organizationId, trainingId }),
      trainingId,
      userId,
    });

    return {
      aboutId: trainingId,
      after: { dropped: waiting.map(({ title }) => title) },
      before: null,
      output: { dropped: waiting.length },
    };
  },
  tool: false,
});
