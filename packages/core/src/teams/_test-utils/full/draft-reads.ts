import { randomUUID } from "node:crypto";
import { drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { mapJsonStrings } from "@zoonk/utils/json";
import { proposeBrandChanges } from "../../../brands/changes/propose-brand-changes";
import { contentFixChangesSchema } from "../../../content-fixes/contract";
import { readLessonScreens } from "../../../content-fixes/handlers/lesson-screens/snapshot";
import { writeDrawnLesson } from "../../seed/write-drawn-lesson";
import { type Brief, readBrief, toBrief } from "../../trainings/brief";
import { findTeachableCourse } from "../../trainings/find-teachable-course";
import { startPaying } from "../paying-team";
import { type TeamsWorld } from "../teams-world";
import { type FullRead } from "./full-read";

async function changeBrief(
  { db: client, draft: { trainingId } }: TeamsWorld,
  change: (brief: Brief) => Partial<Brief>,
): Promise<{ trainingId: string }> {
  const { brief: saved } = foundRow(
    await client.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
  );

  const brief = readBrief(saved);

  await client
    .update(tables.teamsTrainings)
    .set({ brief: toBrief({ ...brief, ...change(brief) }) })
    .where(eq(tables.teamsTrainings.id, trainingId));

  return { trainingId };
}

/** Its Spanish lost a rule on the way. */
async function loseRule(world: TeamsWorld): Promise<{ trainingId: string }> {
  const { db: client, draft, organizationId } = world;

  const { courseId } = foundRow(
    await client
      .update(tables.teamsEditions)
      .set({ behindSince: new Date("2026-05-04") })
      .where(eq(tables.teamsEditions.id, draft.spanishId))
      .returning(),
  );

  const point = foundRow(
    await client.query.teamsPoints.findFirst({ where: { id: draft.pointId } }),
  );

  const course = await findTeachableCourse(db, { courseId, organizationId });
  const lesson = foundRow(course?.lessons[0]);

  return changeBrief(world, () => ({ untold: { [lesson.id]: [point.key] } }));
}

/** Nobody picked a document for it, so its lessons were written from official texts. */
async function useOfficialText(world: TeamsWorld): Promise<{ trainingId: string }> {
  const source = await sourceFixture({
    title: "Returns by law",
    url: "https://law.example/returns",
  });

  await db
    .insert(tables.lessonSources)
    .values({ lessonId: world.draft.lessonId, sourceId: source.id });

  return changeBrief(world, () => ({ documentIds: [], words: "how we take things back" }));
}

/** Its lessons have names, and nobody said to write them yet. */
async function onlyName(world: TeamsWorld): Promise<{ trainingId: string }> {
  await db
    .update(tables.lessons)
    .set({ contentStatus: "pending" })
    .where(eq(tables.lessons.id, world.draft.lessonId));

  return changeBrief(world, () => ({ askedToWrite: null, namings: [new Date().toISOString()] }));
}

async function askColleague(world: TeamsWorld): Promise<{ trainingId: string }> {
  const { db: client, draft, people } = world;

  const note = foundRow(
    await client
      .insert(tables.teamsNotes)
      .values({
        fromId: people.writer.id,
        kind: "question",
        toId: people.leo.id,
        trainingId: draft.trainingId,
        words: "Who pays?",
      })
      .returning(),
  );

  return changeBrief(world, ({ questions }) => ({
    questions: questions.map((question) => ({ ...question, noteId: note.id })),
  }));
}

const NEW_COURSE = {
  create: {
    chapters: [
      {
        description: "What to offer, by day.",
        lessons: [{ description: "Which day counts.", title: "The day decides" }],
        title: "Refunds",
      },
    ],
    description: "Give a refund the way we do.",
    language: "en",
    title: "Refund a late order",
  },
  model: "Course",
};

/** Lessons their AI wrote, waiting for a yes. */
async function sendCourse(world: TeamsWorld): Promise<{ proposalId: string }> {
  const { db: client, draft, organizationId } = world;
  await startPaying(world);

  const sent = await world.as("victor", () =>
    proposeBrandChanges({
      input: { fixes: [{ changes: [NEW_COURSE] }], reason: "They asked for it" },
      organizationId,
    }),
  );

  if (sent.status !== "proposed") {
    throw new Error(`Nothing was sent: ${JSON.stringify(sent)}`);
  }

  await client
    .update(tables.teamsProposals)
    .set({ batchId: sent.batchId })
    .where(eq(tables.teamsProposals.id, draft.proposalId));

  return { proposalId: draft.proposalId };
}

/** Other words on a lesson's picture, which their AI suggested. */
async function sayOnPicture(world: TeamsWorld): Promise<{ proposalId: string }> {
  const { draft, organizationId } = world;
  const { lessonId } = draft;
  const sent = await sendCourse(world);
  await db.delete(tables.steps).where(eq(tables.steps.lessonId, lessonId));
  await writeDrawnLesson({ key: "say-what-you-can", lessonId });

  const { id, words, ...drawing } = foundRow(
    await db.query.lessonDrawings.findFirst({ where: { lessonId } }),
  );

  const said = drawnLessonSchema.parse(words);
  const redrawn = randomUUID();

  await db
    .insert(tables.lessonDrawings)
    .values({ ...drawing, id: redrawn, words: { ...said, drawn: { "offer heard": "heard" } } });

  const { before } = foundRow(await readLessonScreens(db, lessonId));

  const changes = contentFixChangesSchema.parse([
    {
      after: mapJsonStrings({ ...before, version: 2 }, (text) => (text === id ? redrawn : text)),
      before,
      changedSentenceIds: [],
      changedWordIds: [],
      from: before.screens.map((screen) => screen.id),
      id: lessonId,
      model: "Lesson",
      newItems: [],
      op: "setScreens",
      proposal: null,
    },
  ]);

  await db
    .update(tables.contentFixes)
    .set({ changes })
    .where(eq(tables.contentFixes.organizationId, organizationId));

  return sent;
}

const inOwnWorld = (input: FullRead["input"]): FullRead => ({ input, isOwnWorld: true });

export const DRAFT_READS: Partial<Record<string, readonly FullRead[]>> = {
  seeProposal: [inOwnWorld(sendCourse), inOwnWorld(sayOnPicture)],
  seeTraining: [
    inOwnWorld(askColleague),
    inOwnWorld(loseRule),
    inOwnWorld(onlyName),
    inOwnWorld(useOfficialText),
  ],
  seeWritingCost: [inOwnWorld(({ draft: { trainingId } }) => ({ trainingId }))],
};
