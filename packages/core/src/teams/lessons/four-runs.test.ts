import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import { deleteRetiredSteps, startLessonVersion } from "../../library/lessons/lesson-versions";
import { stepContentSchemas } from "../../library/steps/contract/step-contract";
import { get } from "../_test-utils/ask-teams";
import { courseOf } from "../_test-utils/course-of";
import { placeAt, playAs, writeCourse } from "../_test-utils/given-course";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { loadToPlay } from "./_utils/given-content";
import { seeLesson } from "./see-lesson";

const DAY_ONE = new Date("2026-04-01T15:00:00.000Z");
const DAY_EIGHT = new Date("2026-04-09T16:00:00.000Z");

/** Each of the four picks another option, so an answer that leaks shows whose it is. */
function pick(steps: { content: unknown; id: string }[], option: number): LessonStepAnswer {
  const { options } = stepContentSchemas.check.parse(steps[0]?.content);
  return { kind: "check", optionId: options[option % options.length]?.id ?? "" };
}

async function publishAnotherVersion(lessonId: string) {
  return db.transaction(async (tx) => {
    const version = await startLessonVersion(tx, lessonId);

    const data = (["check", "explanation"] as const).map((kind, position) => ({
      content: playableStepContent[kind],
      kind,
      lessonId,
      model: "test",
      position,
      promptVersion: "test",
      runId: "test",
      version,
    }));

    return tx.insert(tables.steps).values(data).returning();
  });
}

async function giveNextRound({ db: client, people, refunds }: TeamsWorld) {
  await client
    .update(tables.teamsWorks)
    .set({ doneOn: DAY_ONE })
    .where(eq(tables.teamsWorks.id, refunds.workOf("nina")));

  const work = foundRow(
    await client
      .insert(tables.teamsWorks)
      .values({
        assignmentId: refunds.assignmentId,
        kind: "training",
        personId: people.nina.id,
        round: 2,
        trainingId: refunds.trainingId,
      })
      .returning(),
  );

  return work.id;
}

describe("one lesson open four times at once", () => {
  afterEach(() => vi.useRealTimers());

  it("shows each only its own answer, place and version on day eight", async () => {
    vi.useFakeTimers({ now: DAY_ONE, toFake: ["Date"] });

    const [world, { lesson, steps }] = await Promise.all([
      makeTeamsWorld(),
      playableLessonFixture({ steps: ["check", "explanation"] }),
    ]);

    const { db: client, refunds } = world;
    const lessonId = lesson.id;
    const course = await writeCourse(world, { lessons: [lesson], trainingId: refunds.trainingId });

    const alone = foundRow(
      await client
        .insert(tables.teamsTrainings)
        .values({ isOpen: true, state: "ready", title: "Refunds, for anybody" })
        .returning(),
    );

    await client
      .insert(tables.teamsEditions)
      .values({ courseId: course.id, language: "en", readyAt: DAY_ONE, trainingId: alone.id });

    const answer = (givenId: string, option: number, version = 1, screens = steps) =>
      playAs(world, "nina", { givenId, lessonId, version }).answer({
        answer: pick(screens, option),
        attemptId: randomUUID(),
        stepId: screens[0]?.id ?? "",
      });

    const own = await world.as("nina", async () => {
      const started = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId });
      const runId = started.status === "started" ? started.run.runId : "";

      return checkLessonStep({
        input: {
          answer: pick(steps, 0),
          attemptId: randomUUID(),
          durationMs: 1000,
          runId,
          timeZone: "UTC",
        },
        stepId: steps[0]?.id ?? "",
      });
    });

    const first = refunds.workOf("nina");
    await answer(first, 1);
    await answer(alone.id, 0);
    await playAs(world, "nina", { givenId: alone.id, lessonId }).move(placeAt(steps[1]?.id ?? ""));

    const next = await publishAnotherVersion(lessonId);
    const second = await giveNextRound(world);
    await answer(second, 1, 2, next);

    vi.setSystemTime(DAY_EIGHT);
    await deleteRetiredSteps();

    const open = (givenId: string, version = 1) =>
      playAs(world, "nina", { givenId, lessonId, version }).open();

    const [firstRun, secondRun, aloneRun] = await Promise.all([
      open(first),
      open(second, 2),
      open(alone.id),
    ]);

    const ownAgain = await world.as("nina", () =>
      startLibraryLesson({ input: { timeZone: "UTC" }, lessonId }),
    );

    const say = (run: typeof firstRun) => ({
      answers: run?.answers.map((item) => ({ answer: item.answer, stepId: item.stepId })),
      place: run?.place?.stepId,
    });

    expect(own.status).toBe("checked");

    expect([firstRun, secondRun, aloneRun].map((run) => say(run))).toStrictEqual([
      { answers: [{ answer: pick(steps, 1), stepId: steps[0]?.id }], place: undefined },
      { answers: [{ answer: pick(next, 1), stepId: next[0]?.id }], place: undefined },
      { answers: [{ answer: pick(steps, 0), stepId: steps[0]?.id }], place: steps[1]?.id },
    ]);

    // Their own week has passed, and what they do at work never brings it back.
    expect(ownAgain).toMatchObject({ run: { answers: [] }, status: "started" });

    // The version they started still plays, and its screens outlive the nightly sweep.
    await expect(loadToPlay({ lessonId, version: 1 })).resolves.not.toBeNull();
  });
});

describe("a lesson they left for over a year", () => {
  afterEach(() => vi.useRealTimers());

  it("goes on as it is now once its old screens are gone, and one they finished still opens", async () => {
    vi.useFakeTimers({ now: DAY_ONE, toFake: ["Date"] });
    const world = await makeTeamsWorld();

    const [{ lesson: done, steps: doneSteps }, { lesson: begun, steps }] = [
      await playableLessonFixture({ steps: ["check", "explanation"] }),
      await playableLessonFixture({ steps: ["check", "explanation"] }),
    ];

    const { db: client, refunds } = world;
    const { trainingId } = refunds;
    const givenId = refunds.workOf("nina");
    await writeCourse(world, { lessons: [done, begun], trainingId });
    await client
      .update(tables.teamsTrainings)
      .set({ mark: null })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const play = (lessonId: string, version: number) =>
      playAs(world, "nina", { givenId, lessonId, version });

    const answer = (lessonId: string, screens: typeof steps, version: number) =>
      play(lessonId, version).answer({
        answer: pick(screens, 0),
        attemptId: randomUUID(),
        stepId: screens[0]?.id ?? "",
      });

    await answer(done.id, doneSteps, 1);
    await play(done.id, 1).finish(placeAt(doneSteps[1]?.id ?? ""));
    await answer(begun.id, steps, 1);

    await publishAnotherVersion(done.id);
    const now = await publishAnotherVersion(begun.id);

    vi.setSystemTime(new Date("2027-05-10T15:00:00.000Z"));
    await deleteRetiredSteps();

    await expect(loadToPlay({ lessonId: begun.id, version: 1 })).resolves.toBeNull();

    const see = (lessonId: string) =>
      get(world, { as: "nina", capability: seeLesson, sent: { givenId, lessonId } });

    await expect(see(begun.id)).resolves.toMatchObject({ round: 1, run: null, version: 2 });
    await expect(see(done.id)).resolves.toMatchObject({ run: { replay: true }, version: 2 });
    await expect(play(begun.id, 2).open()).resolves.toBeNull();
    await expect(play(done.id, 2).open()).resolves.toMatchObject({ replay: true });

    const outcomes = await Promise.all([
      answer(begun.id, now, 2),
      play(begun.id, 2).move(placeAt(now[1]?.id ?? "")),
    ]);

    expect(outcomes).toMatchObject([{ status: "checked" }, "updated"]);

    await expect(play(begun.id, 2).finish(placeAt(now[1]?.id ?? ""))).resolves.toMatchObject({
      next: null,
      waitsFor: [],
    });

    await expect(
      client.query.teamsWorks.findFirst({ where: { id: givenId } }),
    ).resolves.toMatchObject({ doneOn: new Date("2027-05-10") });
  });
});

describe("a lesson nobody gave them", () => {
  it("isn't there, whoever names it and however", async () => {
    const [world, stranger, { lesson }, { lesson: other }] = await Promise.all([
      makeTeamsWorld(),
      makeTeamsWorld(),
      playableLessonFixture({ steps: ["check"] }),
      playableLessonFixture({ steps: ["check"] }),
    ]);

    const { refunds } = world;
    await writeCourse(world, { lessons: [lesson], trainingId: refunds.trainingId });

    const [closed, foreign, somebodys] = await world.db.teamsTraining.createManyAndReturn({
      data: [
        { state: "ready", title: "Nobody gave it, and it isn't open" },
        { isOpen: true, state: "ready", title: "Names another company's course" },
        { isOpen: true, state: "ready", title: "Names a public one of a brand" },
      ],
    });

    const brand = await organizationFixture({ kind: "brand" });

    const [theirs, brands] = await Promise.all([
      courseOf([lesson], { organizationId: stranger.organizationId }),
      courseOf([lesson], { isOurs: true, organizationId: brand.id }),
    ]);

    await world.db.teamsEdition.createMany({
      data: [
        { courseId: theirs.id, language: "en", readyAt: new Date(), trainingId: closed?.id ?? "" },
        { courseId: theirs.id, language: "en", readyAt: new Date(), trainingId: foreign?.id ?? "" },
        {
          courseId: brands.id,
          language: "en",
          readyAt: new Date(),
          trainingId: somebodys?.id ?? "",
        },
      ],
    });

    const open = (givenId: string, lessonId = lesson.id) =>
      playAs(world, "nina", { givenId, lessonId }).open();

    const tries = await Promise.allSettled([
      open(refunds.workOf("nina"), other.id),
      open(refunds.workOf("marcus")),
      open(closed?.id ?? ""),
      open(foreign?.id ?? ""),
      open(somebodys?.id ?? ""),
      open(randomUUID()),
    ]);

    expect(
      tries.map(
        (tried) => tried.status === "rejected" && String(tried.reason).includes("notFound"),
      ),
    ).toStrictEqual([true, true, true, true, true, true]);

    await expect(open(refunds.workOf("nina"))).resolves.toBeNull();
  });
});
