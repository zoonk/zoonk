import { countRows, found, prisma } from "@zoonk/db";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { numberedCheckContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { setupPlayableLesson } from "./_test-utils/playable-lesson-setup";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";
import { startLibraryLesson } from "./start-library-lesson";

const NOW = new Date("2026-10-13T12:00:00.000Z");
const TIME_ZONE = "UTC";

function minutesFromNow(minutes: number): Date {
  return new Date(NOW.getTime() + minutes * MS_PER_MINUTE);
}

async function runWithNumberedQuestion({ writtenAgo }: { writtenAgo: number }) {
  const setup = await setupPlayableLesson({
    steps: ["check", { content: numberedCheckContent, kind: "check" }],
  });

  const [first, numbered] = setup.steps;

  assert(numbered);

  await found(
    prisma.orm.public.Step.where({ id: numbered.id }).updateAll({
      generatedAt: minutesFromNow(-writtenAgo),
      updatedAt: minutesFromNow(-writtenAgo),
    }),
  );

  const started = await startLibraryLesson({
    input: { timeZone: TIME_ZONE },
    lessonId: setup.lesson.id,
  });

  const runId = started.status === "started" ? started.run.runId : "";

  await checkLessonStep({
    input: {
      answer: { kind: "check", optionId: "likely" },
      durationMs: 5000,
      runId,
      timeZone: TIME_ZONE,
    },
    stepId: first?.id ?? "",
  });

  async function drawPicture(minutes: number) {
    const asset = await mediaAssetFixture({ height: 1024, width: 1024 });

    assert(numbered);

    await found(
      prisma.orm.public.Step.where({ id: numbered.id }).updateAll({
        mediaAssetId: asset.id,
        pictureAvailableAt: minutesFromNow(minutes),
        updatedAt: minutesFromNow(minutes),
      }),
    );
  }

  const complete = () =>
    completeLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: setup.lesson.id });

  return { complete, drawPicture, numbered, runId, setup };
}

describe("a question whose numbered picture was missing during the run", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("is optional in that run once its picture comes after its wait, so the lesson finishes without it", async () => {
    const { complete, drawPicture } = await runWithNumberedQuestion({ writtenAgo: 10 });

    await drawPicture(2);
    vi.setSystemTime(minutesFromNow(3));

    await expect(complete()).resolves.toMatchObject({
      completion: { correctCount: 1, incorrectCount: 0 },
      status: "completed",
    });
  });

  it("is asked when its picture came within its wait, which the player waits for", async () => {
    const { complete, drawPicture } = await runWithNumberedQuestion({ writtenAgo: 1 });

    await drawPicture(2);
    vi.setSystemTime(minutesFromNow(3));

    await expect(complete()).resolves.toStrictEqual({ status: "invalid" });
  });

  it("still requires a question that had its picture when an ordinary citation update arrives during the run", async () => {
    const { complete, drawPicture, numbered, runId } = await runWithNumberedQuestion({
      writtenAgo: 10,
    });

    await drawPicture(-1);
    vi.setSystemTime(minutesFromNow(2));
    assert(numbered);
    await found(prisma.orm.public.Step.where({ id: numbered.id }).updateAll({ sourcePage: 2 }));

    await expect(complete()).resolves.toStrictEqual({ status: "invalid" });

    await expect(
      prisma.orm.public.LearningEvent.where({ id: runId }).firstOrThrow(),
    ).resolves.toMatchObject({ endedAt: null });
  });

  it("keeps historical image links required when their availability wasn't recorded", async () => {
    const { complete, drawPicture, numbered } = await runWithNumberedQuestion({ writtenAgo: 10 });
    await drawPicture(-1);
    vi.setSystemTime(minutesFromNow(2));

    assert(numbered);

    await found(
      prisma.orm.public.Step.where({ id: numbered.id }).updateAll({
        pictureAvailableAt: null,
        sourcePage: 2,
      }),
    );

    await expect(complete()).resolves.toStrictEqual({ status: "invalid" });
  });

  it("derives optional questions from the retired version the learner is still playing", async () => {
    const { complete, drawPicture, numbered, runId, setup } = await runWithNumberedQuestion({
      writtenAgo: 10,
    });

    await drawPicture(2);
    vi.setSystemTime(minutesFromNow(3));

    await prisma.orm.public.Step.where({ lessonId: setup.lesson.id }).updateAndCount({
      retiredAt: new Date(),
    });

    await prisma.orm.public.Step.createAndCount(
      setup.steps.map((step) => ({
        ...step,
        content: step.content ?? {},
        id: crypto.randomUUID(),
        marks: step.marks ?? undefined,
        pictureAvailableAt: null,
        retiredAt: null,
        stagedItem: undefined,
        version: 2,
      })),
    );

    await expect(
      startLibraryLesson({ input: { timeZone: TIME_ZONE }, lessonId: setup.lesson.id }),
    ).resolves.toMatchObject({
      run: { answers: [{ stepId: setup.steps[0]?.id }], optionalStepIds: [numbered?.id], runId },
      status: "started",
    });

    await expect(complete()).resolves.toMatchObject({ status: "completed" });
  });

  it("keeps a truly late picture optional on a same-run reload, then asks it in a new run", async () => {
    const { drawPicture, numbered, runId, setup } = await runWithNumberedQuestion({
      writtenAgo: 10,
    });

    await drawPicture(2);
    vi.setSystemTime(minutesFromNow(3));

    await expect(
      startLibraryLesson({ input: { timeZone: TIME_ZONE }, lessonId: setup.lesson.id }),
    ).resolves.toMatchObject({
      run: { optionalStepIds: [numbered?.id], runId },
      status: "started",
    });

    vi.setSystemTime(minutesFromNow(31));

    const restarted = await startLibraryLesson({
      input: { timeZone: TIME_ZONE },
      lessonId: setup.lesson.id,
    });

    expect(restarted).toMatchObject({ run: { optionalStepIds: [] }, status: "started" });
    expect(restarted.status === "started" && restarted.run.runId).not.toBe(runId);

    await expect(
      completeLibraryLesson({
        input: {
          runId: restarted.status === "started" ? restarted.run.runId : "",
          timeZone: TIME_ZONE,
        },
        lessonId: setup.lesson.id,
      }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });

  it.each([1, 10])(
    "refreshes the original run after a long pause, with a picture written %s minutes earlier",
    async (writtenAgo) => {
      const { drawPicture, numbered, runId, setup } = await runWithNumberedQuestion({ writtenAgo });
      await drawPicture(2);
      vi.setSystemTime(minutesFromNow(31));

      await expect(
        startLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: setup.lesson.id }),
      ).resolves.toMatchObject({
        run: { optionalStepIds: writtenAgo === 10 ? [numbered?.id] : [], runId },
        status: "started",
      });
    },
  );

  it("refuses another learner's run without starting a replacement", async () => {
    const { runId, setup } = await runWithNumberedQuestion({ writtenAgo: 10 });
    const other = await userFixture();
    mockSession(other.id);

    await expect(
      startLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: setup.lesson.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      countRows(prisma.orm.public.LearningEvent.where({ userId: other.id })),
    ).resolves.toBe(0);
  });

  it("never refreshes a finished run as a new sitting", async () => {
    const { complete, drawPicture, runId, setup } = await runWithNumberedQuestion({
      writtenAgo: 10,
    });

    await drawPicture(2);
    vi.setSystemTime(minutesFromNow(3));

    await expect(complete()).resolves.toMatchObject({ status: "completed" });

    await expect(
      startLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: setup.lesson.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      countRows(prisma.orm.public.LearningEvent.where({ userId: setup.user.id })),
    ).resolves.toBe(1);
  });

  it("refreshes the retained run when background review takes its lesson out of play", async () => {
    const { complete, drawPicture, runId, setup } = await runWithNumberedQuestion({
      writtenAgo: 1,
    });

    await drawPicture(2);
    vi.setSystemTime(minutesFromNow(31));

    await Promise.all([
      found(
        prisma.orm.public.Lesson.where({ id: setup.lesson.id }).updateAll({
          contentStatus: "failed",
        }),
      ),
      prisma.orm.public.Step.where({ lessonId: setup.lesson.id }).updateAndCount({
        retiredAt: new Date(),
      }),
    ]);

    await expect(
      startLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: setup.lesson.id }),
    ).resolves.toMatchObject({
      run: { answers: [{ stepId: setup.steps[0]?.id }], optionalStepIds: [], runId },
      status: "started",
    });

    await expect(
      startLibraryLesson({ input: { timeZone: TIME_ZONE }, lessonId: setup.lesson.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(complete()).resolves.toStrictEqual({ status: "invalid" });
  });
});
