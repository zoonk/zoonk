import { randomUUID } from "node:crypto";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import {
  languageLessonFixture,
  playableLessonFixture,
} from "@zoonk/testing/fixtures/playable-lessons";
import { type PlayableStepKind } from "@zoonk/testing/fixtures/playable-step-contents";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { schoolClassFixture } from "../../_test-utils/school-class";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { type LibraryLessonRun } from "../../lesson-player/contract";
import { isAnswerableStep } from "../../lesson-player/lesson-run";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import { type AnswerPair, answerScreen } from "./_test-utils/answer-screen";
import {
  answerAs,
  finishAs,
  giveLesson,
  loadGiven,
  startAs,
} from "./_test-utils/play-given-lesson";

/** Whoever keeps it, a resumed lesson shows the same answers with the same results, in the same place. */
function toNextScreen(run: Pick<LibraryLessonRun, "answers" | "optionalStepIds" | "place">) {
  return {
    answers: run.answers.map(({ answeredAt: _at, result, ...answer }) => ({
      ...answer,
      result: { ...result, savedMistake: false },
    })),
    optionalStepIds: run.optionalStepIds ?? [],
    place: run.place,
  };
}

async function setUp(create: () => Promise<{ lesson: { id: string } }>) {
  const [user, schoolClass, { lesson }] = await Promise.all([
    userFixture(),
    schoolClassFixture(),
    create(),
  ]);

  mockSession(user.id);
  const given = await giveLesson(schoolClass, { lessonId: lesson.id });

  const readZoonk = async (runId?: string) => {
    const started = await startLibraryLesson({
      input: { runId, timeZone: "UTC" },
      lessonId: lesson.id,
    });

    if (started.status !== "started") {
      throw new Error(`Expected the lesson to start, not ${started.status}`);
    }

    return started.run;
  };

  const zoonk = await readZoonk();
  const school = await startAs(schoolClass, given);
  const { lesson: loaded } = await loadGiven(given);

  /** The same press on the same screen, in both. */
  const answerBoth = async (step: PlayableLibraryStep, side: keyof AnswerPair) => {
    const press = answerScreen(step)[side];

    if (!press) {
      return null;
    }

    const attemptId = randomUUID();
    const stepId = step.id;

    const fromZoonk = await checkLessonStep({
      input: { answer: press, attemptId, durationMs: 8000, runId: zoonk.runId, timeZone: "UTC" },
      stepId,
    });

    const fromSchool = await answerAs(schoolClass, {
      answer: press,
      attemptId,
      stepId,
      workId: school.work.id,
    });

    return { school: withoutNotebook(fromSchool), zoonk: withoutNotebook(fromZoonk) };
  };

  return {
    answerBoth,
    finishBoth: async () => ({
      school: await finishAs(schoolClass, given, { workId: school.work.id }),
      zoonk: await completeLibraryLesson({
        input: { runId: zoonk.runId, timeZone: "UTC" },
        lessonId: lesson.id,
      }),
    }),
    loaded,
    resumeBoth: async () => {
      const { run } = await startAs(schoolClass, given);
      return { school: toNextScreen(run), zoonk: toNextScreen(await readZoonk(zoonk.runId)) };
    },
  };
}

/** A school keeps no notebook of mistakes. */
function withoutNotebook(outcome: { status: string; result?: object }) {
  return outcome.result
    ? { ...outcome, result: { ...outcome.result, savedMistake: false } }
    : outcome;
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

const GROUP = 7;

const TEMPLATES = Object.keys(activityContentFixtures) as Template[];

const ACTIVITY_GROUPS = Array.from({ length: Math.ceil(TEMPLATES.length / GROUP) }, (_, index) =>
  TEMPLATES.slice(index * GROUP, (index + 1) * GROUP),
);

/** A miss and then the right answer, as each store takes them. */
async function answerEachWay(
  { answerBoth }: Awaited<ReturnType<typeof setUp>>,
  step: PlayableLibraryStep,
) {
  const answered: NonNullable<Awaited<ReturnType<typeof answerBoth>>>[] = [];

  const sides: (keyof AnswerPair)[] =
    step.kind === "reading" || step.kind === "listening" ? ["right"] : ["wrong", "right"];

  for (const side of sides) {
    // oxlint-disable-next-line no-await-in-loop -- One answer comes after the other.
    const said = await answerBoth(step, side);

    if (said) {
      answered.push(said);
    }
  }

  return answered;
}

async function expectSameVerdicts(...asked: Parameters<typeof answerEachWay>) {
  const answered = await answerEachWay(...asked);

  expect(answered.map(({ school }) => school)).toStrictEqual(answered.map(({ zoonk }) => zoonk));
}

describe("a lesson kept by Zoonk and by a school", () => {
  beforeEach(forbidAi);

  it("says the same about each answer, resumes on the same screen and finishes at the same time", async () => {
    const both = await setUp(() => playableLessonFixture({ steps: KINDS }));

    for (const step of both.loaded.steps.filter((item) => isAnswerableStep(item))) {
      // oxlint-disable-next-line no-await-in-loop -- One screen comes after the other.
      await expectSameVerdicts(both, step);

      // oxlint-disable-next-line no-await-in-loop -- The lesson is left and opened again after each screen.
      const next = await both.resumeBoth();

      expect(next.school).toStrictEqual(next.zoonk);
    }

    const { school, zoonk } = await both.finishBoth();

    if (school.status !== "finished" || zoonk.status !== "completed") {
      throw new Error(`Expected both to finish, not ${school.status} and ${zoonk.status}`);
    }

    expect(school.finished).toStrictEqual({
      right: zoonk.completion.correctCount,
      waiting: 0,
      wrong: zoonk.completion.incorrectCount,
    });
  });

  it("refuses to finish while either still owes an answer", async () => {
    const both = await setUp(() => playableLessonFixture({ steps: ["check", "multipleChoice"] }));
    const [first] = both.loaded.steps;

    if (first) {
      await both.answerBoth(first, "wrong");
    }

    const { school, zoonk } = await both.finishBoth();

    expect([school.status, zoonk.status]).toStrictEqual(["incomplete", "invalid"]);
  });

  it("finishes with speaking off without putting any line on a teacher's list", async () => {
    const both = await setUp(() => languageLessonFixture());

    for (const step of both.loaded.steps.filter(
      (item) => isAnswerableStep(item) && item.kind !== "spokenAnswer",
    )) {
      // oxlint-disable-next-line no-await-in-loop -- One screen comes after the other.
      await both.answerBoth(step, "right");
    }

    const { school } = await both.finishBoth();

    expect(school).toMatchObject({ finished: { waiting: 0 }, status: "finished" });
  });

  it("leaves an unlisted line unscored in school when only the app has a judge", async () => {
    const both = await setUp(() => languageLessonFixture());
    const reading = both.loaded.steps.find((step) => step.kind === "reading");

    if (!reading) {
      throw new Error("Expected a line to put together.");
    }

    const said = await both.answerBoth(reading, "wrong");

    expect(said?.school).toMatchObject({
      result: { checked: false, feedback: null },
      status: "checked",
    });

    expect(said?.zoonk).toMatchObject({
      result: { checked: true, isCorrect: false },
      status: "checked",
    });
  });

  it("agrees on language answers decided by the screen and restores them in order", async () => {
    const both = await setUp(() => languageLessonFixture());

    for (const step of both.loaded.steps.filter((item) => isAnswerableStep(item))) {
      // oxlint-disable-next-line no-await-in-loop -- One screen comes after the other.
      await expectSameVerdicts(both, step);
    }

    const next = await both.resumeBoth();

    expect(next.school).toStrictEqual(next.zoonk);
  });

  it.each(ACTIVITY_GROUPS)("agrees on activities, and calls no model: %s", async (...templates) => {
    const both = await setUp(() =>
      playableLessonFixture({
        steps: templates.map((template) => ({
          content: activityContentFixtures[template],
          kind: "activity" as const,
        })),
      }),
    );

    const answered: { school: object; template: string; zoonk: object }[] = [];

    for (const step of both.loaded.steps) {
      // oxlint-disable-next-line no-await-in-loop -- One screen comes after the other.
      const said = await answerEachWay(both, step);

      if (step.kind === "activity") {
        const { template } = step.content;
        answered.push(...said.map((one) => ({ ...one, template })));
      }
    }

    expect(answered.map(({ school, template }) => ({ said: school, template }))).toStrictEqual(
      answered.map(({ template, zoonk }) => ({ said: zoonk, template })),
    );

    expect(answered.length).toBeGreaterThan(0);

    const next = await both.resumeBoth();

    expect(next.school.answers).toStrictEqual(next.zoonk.answers);
  });
});
