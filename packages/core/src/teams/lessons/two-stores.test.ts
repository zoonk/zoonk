import { randomUUID } from "node:crypto";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import {
  languageLessonFixture,
  playableLessonFixture,
} from "@zoonk/testing/fixtures/playable-lessons";
import { type PlayableStepKind } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it } from "vitest";
import { assignScene, lessonSeed } from "../../lesson-player/_utils/shown-step-options";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { type LibraryLessonRun } from "../../lesson-player/contract";
import { type LessonPlace } from "../../lesson-player/lesson-place-contract";
import { isAnswerableStep } from "../../lesson-player/lesson-run";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import { updateLessonPlace } from "../../lesson-player/update-lesson-place";
import { type AnswerPair, answerScreen } from "../_test-utils/answer-screen";
import { placeAt, playAs, writeCourse } from "../_test-utils/given-course";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { getGivenSeed, loadToPlay } from "./_utils/given-content";

const LAST = { atMap: true };

/** Whoever keeps it, a lesson opened again shows the same answers, with the same results, in the same place. */
function toNextScreen(run: Pick<LibraryLessonRun, "answers" | "optionalStepIds" | "place"> | null) {
  return {
    answers: (run?.answers ?? []).map(({ answeredAt: _at, result, ...answer }) => ({
      ...answer,
      result: { ...result, savedMistake: false },
    })),
    optionalStepIds: run?.optionalStepIds ?? [],
    place: run?.place,
  };
}

/** Nothing here fills somebody's own notebook. */
function withoutNotebook(outcome: { result?: object; status: string }) {
  return outcome.result
    ? { ...outcome, result: { ...outcome.result, savedMistake: false } }
    : outcome;
}

async function setUp(create: () => Promise<{ lesson: { id: string } }>) {
  const [world, { lesson }] = await Promise.all([makeTeamsWorld(), create()]);
  const { userId } = world.people.nina;
  const givenId = world.refunds.workOf("nina");
  const lessonId = lesson.id;
  await writeCourse(world, { lessons: [lesson], trainingId: world.refunds.trainingId });

  const loaded = await loadToPlay({ lessonId, version: 1 });

  if (!loaded) {
    throw new Error("Expected the lesson to play.");
  }

  const readOwn = (runId?: string) =>
    world.as("nina", async () => {
      const started = await startLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId });

      if (started.status !== "started") {
        throw new Error(`Expected the lesson to start, not ${started.status}`);
      }

      return started.run;
    });

  const { runId } = await readOwn();
  const given = playAs(world, "nina", { givenId, lessonId });

  return {
    /** The same press on the same screen, in both. Each lays out its own scene, so each gets its answer. */
    answerBoth: async (step: PlayableLibraryStep, side: keyof AnswerPair) => {
      const [ofOwn, ofGiven] = [
        lessonSeed(userId, lessonId, null),
        getGivenSeed({ givenId, lessonId, round: 1, userId }),
      ].map(
        (seed) =>
          answerScreen(
            assignScene({ language: loaded.lesson.language, seed: `${seed}:${step.id}`, step }),
          )[side],
      );

      if (!ofOwn || !ofGiven) {
        return null;
      }

      const attemptId = randomUUID();
      const input = { answer: ofOwn, attemptId, durationMs: 8000, runId, timeZone: "UTC" };

      const [own, atWork] = await Promise.all([
        world.as("nina", () => checkLessonStep({ input, stepId: step.id })),
        given.answer({ answer: ofGiven, attemptId, stepId: step.id }),
      ]);

      return { atWork: withoutNotebook(atWork), own: withoutNotebook(own) };
    },
    finishBoth: async () => {
      const place = placeAt(loaded.lesson.steps.at(-1)?.id ?? "", LAST);

      return {
        atWork: await given.finish(place),
        own: await world.as("nina", () =>
          completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId }),
        ),
      };
    },
    moveBoth: (place: LessonPlace) =>
      Promise.all([
        world.as("nina", () => updateLessonPlace({ input: { place, runId }, lessonId })),
        given.move(place),
      ]),
    openBoth: async () => ({
      atWork: toNextScreen(await given.open()),
      own: toNextScreen(await readOwn(runId)),
    }),
    steps: loaded.lesson.steps,
  };
}

const KINDS: PlayableStepKind[] = [
  "explanation",
  "check",
  "typedAnswer",
  "multipleChoice",
  "fillBlank",
  "activity",
];

type Template = keyof typeof activityContentFixtures;

const GROUP = 6;

/** Said out loud, so it's graded from a recording kept on somebody's own Zoonk. */
const LEFT_OUT = new Set<string>(["speak"]);

const TEMPLATES = (Object.keys(activityContentFixtures) as Template[]).filter(
  (template) => !LEFT_OUT.has(template),
);

const GROUPS = Array.from({ length: Math.ceil(TEMPLATES.length / GROUP) }, (_, index) =>
  TEMPLATES.slice(index * GROUP, (index + 1) * GROUP),
);

describe("a lesson somebody takes alone and one their company gave", () => {
  it("says the same of each answer, opens again on the same screen and ends together", async () => {
    const both = await setUp(() => playableLessonFixture({ steps: KINDS }));

    for (const step of both.steps) {
      // oxlint-disable-next-line no-await-in-loop -- One screen comes after the other.
      await both.moveBoth(placeAt(step.id));

      for (const side of isAnswerableStep(step) ? (["wrong", "right"] as const) : []) {
        // oxlint-disable-next-line no-await-in-loop -- One answer comes after the other.
        const said = await both.answerBoth(step, side);

        expect(said?.atWork).toStrictEqual(said?.own);
      }

      // oxlint-disable-next-line no-await-in-loop -- It's left and opened again after each screen.
      const next = await both.openBoth();

      // The first screen is only a look, so nothing of it is kept at work.
      const isLook = step.id === both.steps[0]?.id;

      expect(next.atWork).toStrictEqual(isLook ? { ...next.own, place: undefined } : next.own);
    }

    const { atWork, own } = await both.finishBoth();

    expect(own).toMatchObject({
      completion: { correctCount: atWork?.right, incorrectCount: atWork?.wrong },
      status: "completed",
    });
  });

  it("doesn't end while an answer is owed", async () => {
    const both = await setUp(() => playableLessonFixture({ steps: ["check", "multipleChoice"] }));
    const [first] = both.steps;

    if (first) {
      await both.answerBoth(first, "wrong");
    }

    const { atWork, own } = await both.finishBoth();

    expect([atWork, own.status]).toStrictEqual([null, "invalid"]);
  });

  it("agrees on every screen of a language lesson", async () => {
    const both = await setUp(() => languageLessonFixture());

    for (const step of both.steps.filter((item) => isAnswerableStep(item))) {
      for (const side of ["wrong", "right"] as const) {
        // oxlint-disable-next-line no-await-in-loop -- One screen comes after the other.
        const said = await both.answerBoth(step, side);

        expect(said?.atWork).toStrictEqual(said?.own);
      }
    }

    const { atWork, own } = await both.openBoth();

    expect(atWork.answers).toStrictEqual(own.answers);
  });

  it.each(GROUPS)("agrees on activities: %s", async (...templates) => {
    const both = await setUp(() =>
      playableLessonFixture({
        steps: templates.map((template) => ({
          content: activityContentFixtures[template],
          kind: "activity" as const,
        })),
      }),
    );

    const answered: { atWork: object; own: object; template: string }[] = [];

    for (const step of both.steps) {
      for (const side of ["wrong", "right"] as const) {
        // oxlint-disable-next-line no-await-in-loop -- One screen comes after the other.
        const said = await both.answerBoth(step, side);

        if (said && step.kind === "activity") {
          answered.push({ ...said, template: step.content.template });
        }
      }
    }

    expect(answered.length).toBeGreaterThan(0);

    expect(answered.map(({ atWork, template }) => ({ said: atWork, template }))).toStrictEqual(
      answered.map(({ own, template }) => ({ said: own, template })),
    );

    const next = await both.openBoth();

    expect(next.atWork.answers).toStrictEqual(next.own.answers);
  });
});
