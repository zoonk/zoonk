import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { readLessonPictures } from "../pictures/lesson-pictures";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { isGoing, isUnchecked, readBrief } from "./brief";
import { findTeachableCourse } from "./find-teachable-course";
import { EDITIONS_IN_ORDER, POINTS_IN_ORDER } from "./in-order";
import { countWhoTookIt } from "./lock-training";
import { toWriting, writingSchema } from "./training-parts";

const changeSchema = z.object({
  document: z.string().nullable(),
  earlier: z.string().nullable(),
  id: uuidSchema(),
  lessonId: uuidSchema().nullable(),
  now: z.string(),
  page: z.int().nullable(),
  situationId: uuidSchema().nullable(),
  state: z.enum(["companyPart", "leftOut", "open", "practiced", "taught"]),
});

const waitingSchema = z.object({
  id: uuidSchema(),
  isRead: z.boolean(),
  lessonId: uuidSchema(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
  writing: writingSchema,
});

export const seeCourseChanges = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeCourseChanges",
  needs: "writes",
  output: z.object({
    changes: z.array(changeSchema),
    isGoing: z.boolean(),
    isUnchecked: z.boolean(),
    lessons: z.array(
      z.object({ id: uuidSchema(), picture: lessonIconSchema.nullable(), title: z.string() }),
    ),
    title: z.string(),
    took: z.int().nullable(),
    waiting: z.array(waitingSchema),
  }),
  reach: "company",
  run: async ({ actor, db: client }, { trainingId }) => {
    const { organizationId } = actor;

    const [training, points] = await Promise.all([
      client.query.teamsTrainings.findFirst({
        where: { id: trainingId },
        with: { editions: { ...EDITIONS_IN_ORDER, limit: 1 } },
      }),
      client.query.teamsPoints.findMany({
        orderBy: POINTS_IN_ORDER,
        where: { OR: [{ earlierWords: { isNotNull: true } }, { state: "open" }], trainingId },
      }),
    ]);

    const [edition] = training?.editions ?? [];

    if (!training || !edition) {
      return notThere();
    }

    const [course, sources] = await Promise.all([
      findTeachableCourse(db, { ...edition, organizationId }),
      db.query.sources.findMany({
        columns: { id: true, title: true },
        where: { id: { in: points.flatMap(({ sourceId }) => sourceId ?? []) } },
      }),
    ]);

    const lessons = course?.lessons ?? [];

    const waiting = await listWaitingLessons(db, {
      lessonIds: lessons.map(({ id }) => id),
      organizationId,
    });

    const states = await getLessonGenerationStates(
      waiting.map(({ id }) => id),
      db,
    );

    const pictureOf = await readLessonPictures([...lessons, ...waiting].map(({ id }) => id));

    const brief = readBrief(training.brief);
    const titles = new Map(sources.map(({ id, title }) => [id, title]));
    const read = new Set(edition.readLessonIds);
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
      isGoing: isGoing(brief, edition.courseId),
      isUnchecked: isUnchecked(brief, edition.courseId),
      lessons: lessons.map(({ id, title }) => ({ id, picture: pictureOf(id), title })),
      title: training.title,
      took: mayTell ? await countWhoTookIt(db, { organizationId, trainingId }) : null,
      waiting: waiting.map(({ id, isWritten, lessonId, title }) => ({
        id,
        isRead: read.has(id),
        lessonId,
        picture: pictureOf(id, lessonId),
        title,
        writing: toWriting({
          isGoing: isGoing(brief, edition.courseId),
          isWritten,
          state: states.get(id)?.status,
        }),
      })),
    };
  },
  tool: false,
});
