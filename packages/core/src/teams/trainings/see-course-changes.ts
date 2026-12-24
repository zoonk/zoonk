import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { readBrief } from "./brief";
import { findTeachableCourse } from "./find-teachable-course";
import { countWhoTookIt } from "./lock-training";

const changeSchema = z.object({
  document: z.string().nullable(),
  /** What the page said. Null for a rule that's new there, or that somebody wants added. */
  earlier: z.string().nullable(),
  id: uuidSchema(),
  /** The lesson that says the old thing, or is getting the new one. */
  lessonId: uuidSchema().nullable(),
  /** What it says now. Empty when it doesn't say it anymore. */
  now: z.string(),
  page: z.int().nullable(),
  /** The conversation that says the old thing. */
  situationId: uuidSchema().nullable(),
  state: z.enum(["companyPart", "leftOut", "open", "practiced", "taught"]),
});

const waitingSchema = z.object({
  /** The new version's own id, which opens it. */
  id: uuidSchema(),
  isRead: z.boolean(),
  /** The lesson people have. */
  lessonId: uuidSchema(),
  title: z.string(),
  writing: z.enum(["failed", "going", "written"]),
});

/** What changed in a course people take, in its documents and its lessons, before somebody says yes to it. */
export const seeCourseChanges = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeCourseChanges",
  needs: "writes",
  output: z.object({
    changes: z.array(changeSchema),
    /** A document changed and the course is being read against it. */
    isReading: z.boolean(),
    lessons: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    title: z.string(),
    /** How many people finished it. Null for somebody who can't tell them. */
    took: z.int().nullable(),
    waiting: z.array(waitingSchema),
  }),
  reach: "company",
  run: async ({ actor, db }, { trainingId }) => {
    const { organizationId } = actor;

    const [training, points] = await Promise.all([
      db.teamsTraining.findFirst({
        include: { editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 1 } },
        where: { id: trainingId },
      }),
      db.teamsPoint.findMany({
        orderBy: [{ sourceId: "asc" }, { page: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        where: { OR: [{ earlierWords: { not: null } }, { state: "open" }], trainingId },
      }),
    ]);

    const [edition] = training?.editions ?? [];

    if (!training || !edition) {
      return notThere();
    }

    const [course, sources] = await Promise.all([
      findTeachableCourse(prisma, { ...edition, organizationId }),
      prisma.source.findMany({
        select: { id: true, title: true },
        where: { id: { in: points.flatMap(({ sourceId }) => sourceId ?? []) } },
      }),
    ]);

    const lessons = course?.lessons ?? [];

    const waiting = await listWaitingLessons(prisma, {
      lessonIds: lessons.map(({ id }) => id),
      organizationId,
    });

    const states = await getLessonGenerationStates(
      waiting.map(({ id }) => id),
      prisma,
    );

    const titles = new Map(sources.map(({ id, title }) => [id, title]));
    const read = new Set(edition.readLessonIds);
    const { documentIds, readAt } = readBrief(training.brief);
    const mayTell = holdsNeed(actor, "runs") || training.keeperId === actor.personId;

    return {
      changes: points.map(
        ({ earlierWords, id, lessonId, page, situationId, sourceId, state, words }) => ({
          document: titles.get(sourceId ?? "") ?? null,
          earlier: earlierWords,
          id,
          lessonId,
          now: words,
          page,
          situationId,
          state,
        }),
      ),
      isReading: documentIds.length > 0 && readAt === null,
      lessons: lessons.map(({ id, title }) => ({ id, title })),
      title: training.title,
      took: mayTell ? await countWhoTookIt(prisma, { organizationId, trainingId }) : null,
      waiting: waiting.map(({ id, isWritten, lessonId, title }) => ({
        id,
        isRead: read.has(id),
        lessonId,
        title,
        writing:
          (isWritten && ("written" as const)) ||
          (states.get(id)?.status === "failed" && ("failed" as const)) ||
          ("going" as const),
      })),
    };
  },
  tool: false,
});
