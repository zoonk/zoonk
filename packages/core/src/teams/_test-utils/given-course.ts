import { type Lesson, matching, tables } from "@zoonk/db";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { type LessonPlace } from "../../lesson-player/lesson-place-contract";
import { runOwnCapability } from "../access/run-own-capability";
import { type AnsweredScreen } from "../lessons/_utils/answer-screen";
import { type FinishedLesson, finishLesson } from "../lessons/finish-lesson";
import { type OwnRun } from "../lessons/own-run";
import { answerLesson, keepPlace, openLesson } from "../lessons/play-lesson";
import { courseOf } from "./course-of";
import { type Persona, type TeamsWorld } from "./teams-world";

export async function writeCourse(
  { db, organizationId }: TeamsWorld,
  {
    language = "en",
    lessons,
    trainingId,
  }: { language?: string; lessons: readonly Pick<Lesson, "id">[]; trainingId: string },
) {
  const course = await courseOf(lessons, { organizationId });
  await db.delete(tables.teamsEditions).where(matching.teamsEditions({ language, trainingId }));

  await db
    .insert(tables.teamsEditions)
    .values({ courseId: course.id, language, readyAt: new Date(), trainingId });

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
      toData<Pick<AnsweredScreen, "outcome">>(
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
