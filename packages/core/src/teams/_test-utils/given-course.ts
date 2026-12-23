import { type Lesson } from "@zoonk/db";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { type LessonPlace } from "../../lesson-player/lesson-place-contract";
import { runOwnCapability } from "../access/run-own-capability";
import { type AnswerOutcome } from "../lessons/_utils/answer-screen";
import { type OwnRun } from "../lessons/_utils/own-run";
import { type FinishedLesson, finishLesson } from "../lessons/finish-lesson";
import { answerLesson, keepPlace, openLesson } from "../lessons/play-lesson";
import { courseOf } from "./course-of";
import { type Persona, type TeamsWorld } from "./teams-world";

/** Puts these lessons behind a training of the world's, which its people were given. */
export async function writeCourse(
  { db, organizationId }: TeamsWorld,
  {
    language = "en",
    lessons,
    trainingId,
  }: { language?: string; lessons: readonly Pick<Lesson, "id">[]; trainingId: string },
) {
  const course = await courseOf(lessons, { organizationId });
  await db.teamsEdition.deleteMany({ where: { language, trainingId } });

  await db.teamsEdition.create({
    data: { courseId: course.id, language, readyAt: new Date(), trainingId },
  });

  return course;
}

type At = { givenId: string; lessonId: string; round?: number; version?: number };

function toData<Data>(answer: Awaited<ReturnType<typeof runOwnCapability>>): Data {
  if (answer.status !== "ready") {
    throw new Error(`Expected an answer, not ${JSON.stringify(answer)}`);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability's own output parsed it.
  return answer.data as Data;
}

/** Plays a lesson as one of the world's people, through what its page calls. */
export function playAs(world: TeamsWorld, persona: Persona, { round = 1, version = 1, ...at }: At) {
  const company = world.organizationId;
  const sent = { ...at, round, version };

  const run = (capability: Parameters<typeof runOwnCapability>[0]["capability"], more: object) =>
    world.as(persona, () => runOwnCapability({ capability, company, sent: more }));

  return {
    answer: async ({
      answer,
      attemptId,
      stepId,
    }: {
      answer: LessonStepAnswer;
      attemptId: string;
      stepId: string;
    }) =>
      toData<{ outcome: AnswerOutcome }>(
        await run(answerLesson, { ...sent, answer, attemptId, stepId }),
      ).outcome,
    finish: async (place?: LessonPlace) =>
      toData<{ finished: FinishedLesson | null }>(await run(finishLesson, { ...sent, place }))
        .finished,
    move: async (place: LessonPlace) =>
      toData<{ status: string }>(await run(keepPlace, { ...sent, place })).status,
    open: async () => toData<{ run: OwnRun | null }>(await run(openLesson, { ...at, version })).run,
  };
}

export function placeAt(stepId: string, more: Partial<LessonPlace> = {}): LessonPlace {
  return { atMap: false, examples: [], guesses: [], missing: [], samples: [], stepId, ...more };
}
