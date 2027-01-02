import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { answerScreen } from "../../../lesson-player/_test-utils/answer-screen";
import { loadToPlay } from "../../lessons/_utils/given-content";
import { toSavedAnswer } from "../../lessons/_utils/own-answers";
import { makeCatalogCourse } from "../catalog-course";
import { placeAt, playAs } from "../given-course";
import { startPaying } from "../paying-team";
import { type TeamsWorld } from "../teams-world";
import { type Try } from "./try";

const VERSION = { round: 1, version: 1 };

/** Nina is on the second screen of her first lesson, so there's a part of hers to act on. */
async function begin(world: TeamsWorld) {
  const at = {
    givenId: world.refunds.workOf("nina"),
    lessonId: foundRow(world.refunds.lessons[0]).id,
  };

  const stepId = foundRow(world.refunds.lessons[0]?.steps[1]).id;
  await playAs(world, "nina", at).move(placeAt(stepId));

  const part = foundRow(
    await world.db.query.teamsOwnParts.findFirst({
      where: { lessonId: at.lessonId, userId: world.people.nina.userId, workId: at.givenId },
    }),
  );

  return { ...at, partId: part.id, stepId };
}

/** An answer only a reader can judge, waiting for one. `isAsked`: a reader has it now. */
async function answerInWords(world: TeamsWorld, { isAsked }: { isAsked: boolean }) {
  await startPaying(world);
  const { partId, ...at } = await begin(world);
  const attemptId = randomUUID();

  await world.db
    .insert(tables.teamsOwnAnswers)
    .values({
      ...toSavedAnswer({
        answer: { kind: "typedAnswer", text: "I'd ask first." },
        isAsked,
        score: null,
        verdict: "unmarked",
      }),
      id: attemptId,
      partId,
      stepId: at.stepId,
      userId: world.people.nina.userId,
    });

  return { ...at, ...VERSION, attemptId };
}

async function answerRight(world: TeamsWorld, stepId: string) {
  const lessonId = foundRow(world.refunds.lessons[0]).id;
  const loaded = foundRow((await loadToPlay({ lessonId, version: 1 })) ?? undefined);
  return answerScreen(foundRow(loaded.lesson.steps.find(({ id }) => id === stepId))).right;
}

export const LESSON_TRIES: Partial<Record<string, Try>> = {
  answerLesson: {
    as: "nina",
    input: async (world) => {
      const { givenId, lessonId, stepId } = await begin(world);

      return {
        ...VERSION,
        answer: await answerRight(world, stepId),
        attemptId: randomUUID(),
        givenId,
        lessonId,
        stepId,
      };
    },
  },
  answerReturn: {
    as: "nina",
    input: async (world) => {
      const partId = world.partOf("nina");
      const stepId = foundRow(world.refunds.lessons[0]?.steps[1]).id;

      await world.db
        .insert(tables.teamsOwnAnswers)
        .values({
          ...toSavedAnswer({
            answer: { kind: "check", optionId: "b" },
            score: 0,
            verdict: "wrong",
          }),
          createdAt: addDays(new Date(), -DAYS_PER_WEEK),
          id: randomUUID(),
          partId,
          stepId,
          userId: world.people.nina.userId,
        });

      return { answer: await answerRight(world, stepId), attemptId: randomUUID(), partId, stepId };
    },
  },
  askForLesson: {
    as: "nina",
    input: async (world) => {
      await startPaying(world);
      const { courseId, lessonIds } = await makeCatalogCourse([["Cells", "Sums"]]);
      await world.db.update(tables.teamsEditions).set({ courseId });
      return { givenId: world.refunds.workOf("nina"), lessonId: lessonIds[0] };
    },
  },
  keepClock: {
    as: "nina",
    input: async (world) => {
      const { givenId, lessonId } = await begin(world);
      return { givenId, lessonId, state: "paused" };
    },
  },
  openLesson: {
    as: "nina",
    input: async (world) => {
      const { givenId, lessonId, partId } = await begin(world);

      await world.db
        .update(tables.teamsOwnParts)
        .set({ lastSeenAt: addDays(new Date(), -1) })
        .where(eq(tables.teamsOwnParts.id, partId));

      return { givenId, lessonId, version: 1 };
    },
  },
  saveMark: {
    as: "nina",
    input: async (world) => ({
      ...(await answerInWords(world, { isAsked: true })),
      isCorrect: true,
      score: 1,
    }),
  },
  startMark: {
    as: "nina",
    input: async (world) => ({
      ...(await answerInWords(world, { isAsked: false })),
      isKnown: false,
    }),
  },
};
