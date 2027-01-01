import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { changeBrief } from "../../trainings/brief";
import { markLessonRead } from "../../trainings/change-training";
import { findTeachableCourse } from "../../trainings/find-teachable-course";
import { addPoints } from "../../trainings/write-points";
import { keepText } from "../../work/texts";
import { listWaitingLessons } from "../../writing/waiting-lessons";
import { get } from "../ask-teams";
import { finishWriting } from "../finish-writing";
import { startPaying } from "../paying-team";
import { type TeamsWorld } from "../teams-world";
import { type Try } from "./try";

const SAID = "Above $2,000, a lead agrees.";

const say = (lessonId: string, text: string) =>
  libraryStepFixture({ content: { text, title: "Say" }, kind: "explanation", lessonId });

/** The draft with every rule taught, every question answered and every lesson read. */
async function settleDraft(world: TeamsWorld, state: "draft" | "ready"): Promise<void> {
  const { db: client, draft, organizationId } = world;
  const { trainingId } = draft;
  await startPaying(world);

  const editions = await client.query.teamsEditions.findMany({ where: { trainingId } });

  const read = await Promise.all(
    editions.map(async ({ courseId, id }) => {
      const course = await findTeachableCourse(db, { courseId, organizationId });
      const lessonIds = course?.lessons.map((lesson) => lesson.id) ?? [];
      await Promise.all(lessonIds.map((lessonId) => say(lessonId, SAID)));
      return { id, lessonIds };
    }),
  );

  await Promise.all([
    client
      .update(tables.teamsTrainings)
      .set({ brief: {}, state })
      .where(eq(tables.teamsTrainings.id, trainingId)),
    client
      .update(tables.teamsPoints)
      .set({ lessonId: draft.lessonId, state: "taught", why: SAID })
      .where(eq(tables.teamsPoints.trainingId, trainingId)),
    ...read.map(({ id, lessonIds }) =>
      client
        .update(tables.teamsEditions)
        .set({ readLessonIds: lessonIds, readyAt: state === "ready" ? new Date() : null })
        .where(eq(tables.teamsEditions.id, id)),
    ),
  ]);
}

/** A course people take, with a new version of one lesson written and read. */
async function writeNewVersion(world: TeamsWorld): Promise<{ trainingId: string }> {
  const { draft, organizationId } = world;
  const { courseId, lessonId, pointId, trainingId } = draft;
  await settleDraft(world, "ready");

  await world.db
    .update(tables.teamsPoints)
    .set({ lessonId: null, state: "open" })
    .where(eq(tables.teamsPoints.id, pointId));

  await get(world, { capability: addPoints, sent: { pointIds: [pointId], trainingId } });

  const { id } = foundRow(
    (await listWaitingLessons(db, { lessonIds: [lessonId], organizationId }))[0],
  );

  await say(id, "Above $500, a lead agrees.");

  await finishWriting(world.db, { courseId, lessonId: id, organizationId, trainingId });
  await get(world, { capability: markLessonRead, sent: { lessonId: id, trainingId } });

  await world.db
    .update(tables.teamsPoints)
    .set({ lessonId, state: "taught", why: "Above $500, a lead agrees." })
    .where(eq(tables.teamsPoints.id, pointId));

  return { trainingId };
}

async function addDocument({ organizationId }: TeamsWorld): Promise<{ documentId: string }> {
  const source = await sourceFixture({
    extractedText: "Badges stay on inside.",
    kind: "upload",
    organizationId,
    title: "Code of conduct",
    visibility: "private",
  });

  const documentId = randomUUID();

  await db
    .insert(tables.brandDocuments)
    .values({
      audience: "team",
      id: documentId,
      organizationId,
      origin: "upload",
      readAt: new Date(),
      state: "ready",
      title: "Code of conduct",
      url: `sources/${source.id}.pdf`,
    });

  await db.insert(tables.brandDocumentSources).values({ documentId, sourceId: source.id });
  return { documentId };
}

export const COURSE_TRIES: Partial<Record<string, Try>> = {
  addLanguage: {
    input: async (world) => {
      await settleDraft(world, "ready");
      return { language: "pt", requestId: randomUUID(), trainingId: world.draft.trainingId };
    },
  },
  addPoints: {
    input: async (world) => {
      await startPaying(world);
      return { pointIds: [world.draft.pointId], trainingId: world.draft.trainingId };
    },
  },
  addWordsLanguage: {
    input: async (world) => {
      await settleDraft(world, "ready");
      const { trainingId } = world.draft;

      const policyHash = await keepText(world.db, {
        kind: "policy",
        language: "en",
        title: "Refunds",
        words: SAID,
      });

      await world.db
        .update(tables.teamsTrainings)
        .set({ policyHash })
        .where(eq(tables.teamsTrainings.id, trainingId));

      return { language: "pt", trainingId };
    },
  },
  approveEdition: {
    input: async (world) => {
      await settleDraft(world, "ready");
      return { editionId: world.draft.spanishId, trainingId: world.draft.trainingId };
    },
  },
  approveTraining: {
    input: async (world) => {
      await settleDraft(world, "draft");
      return { trainingId: world.draft.trainingId };
    },
  },
  askToSign: { input: addDocument },
  changeInWords: {
    input: async (world) => {
      await startPaying(world);
      const { lessonId, trainingId } = world.draft;
      return { lessonId, trainingId, words: "Say what to do on a Sunday." };
    },
  },
  dropCourseChanges: { input: writeNewVersion },
  publishCourseChanges: {
    input: async (world) => ({ news: "A lead agrees now.", ...(await writeNewVersion(world)) }),
  },
  skipUnreadPages: {
    input: async (world) => {
      const { documentId } = await addDocument(world);

      await db
        .update(tables.brandDocuments)
        .set({ state: "failed", unreadPages: [2] })
        .where(eq(tables.brandDocuments.id, documentId));

      return { documentId };
    },
  },
  startCourse: {
    input: async (world) => {
      await startPaying(world);
      return { requestId: randomUUID(), title: "Refunds", words: "give refunds" };
    },
  },
  updateLanguage: {
    input: async (world) => {
      await settleDraft(world, "ready");
      return { editionId: world.draft.spanishId, trainingId: world.draft.trainingId };
    },
  },
  writeCourse: {
    input: async (world) => {
      await startPaying(world);
      const { lessonId, trainingId } = world.draft;

      await db
        .update(tables.lessons)
        .set({ contentStatus: "pending" })
        .where(eq(tables.lessons.id, lessonId));

      await db.transaction((tx) =>
        changeBrief(tx, {
          change: () => ({ askedToWrite: null, namings: [new Date().toISOString()] }),
          organizationId: world.organizationId,
          trainingId,
        }),
      );

      return { lessonIds: [lessonId], trainingId };
    },
  },
  writeCourseTest: {
    input: async (world) => {
      await startPaying(world);
      return { trainingId: world.draft.trainingId };
    },
  },
  writeWhatFailed: {
    input: async (world) => {
      await startPaying(world);
      const { lessonId, trainingId } = world.draft;

      await db
        .update(tables.lessons)
        .set({ contentStatus: "failed" })
        .where(eq(tables.lessons.id, lessonId));

      return { trainingId };
    },
  },
};
