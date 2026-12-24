import { generateExampleLines } from "@zoonk/ai/tasks/variants/example-lines";
import { countRows, found, prisma } from "@zoonk/db";
import { markPlanInputsChanged } from "@zoonk/db/learner-writes";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHook, sleep } from "workflow";
import { getRun, start } from "workflow/api";
import * as plannerLessons from "../../../../../packages/core/src/plans/_utils/planner-lessons";
import { buildPath } from "../../../../../packages/core/src/plans/path/build-path";
import { courseOutlineWorkflow } from "../courses/course-outline-workflow";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { sessionPreparationWorkflow } from "./session-preparation-workflow";
import * as languageCalls from "./steps/language-call-steps";

vi.mock("../../../../../packages/core/src/plans/path/build-path", { spy: true });

const TODAY = new Date("2026-09-30T00:00:00Z");

async function sessionWithLesson() {
  const user = await userFixture();

  const goal = await goalFixture({
    details: { placementDeclined: true },
    timezone: "UTC",
    userId: user.id,
  });

  const [plan, session, lesson] = await Promise.all([
    planFixture({ goalId: goal.id, inputsKey: "stages:test" }),
    studySessionFixture({ goalId: goal.id, localDate: TODAY, userId: user.id }),
    libraryLessonFixture(),
  ]);

  const item = await planItemFixture({ lessonId: lesson.id, planId: plan.id });

  await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });

  return { goal, item, lesson, plan, user };
}

describe("session preparation records admission for its children", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-30T12:00:00Z"));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("personalizes the current block's written lessons without waiting for the next block's", async () => {
    const { goal, lesson, plan, user } = await sessionWithLesson();

    const [written, nextBlock] = await Promise.all([
      Promise.all([
        libraryLessonFixture({ contentStatus: "completed" }),
        libraryLessonFixture({ contentStatus: "completed" }),
      ]),
      Promise.all([libraryLessonFixture(), libraryLessonFixture(), libraryLessonFixture()]),
    ]);

    await Promise.all([
      found(
        prisma.orm.public.Lesson.where({ id: lesson.id }).updateAll({ contentStatus: "completed" }),
      ),
      found(
        prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
          details: { placementDeclined: true, purpose: "work", role: "ICU nurse" },
        }),
      ),
      ...written.map((later, index) =>
        planItemFixture({ lessonId: later.id, planId: plan.id, position: index + 1 }),
      ),
      planItemFixture({ kind: "practice", planId: plan.id, position: 3 }),
      ...nextBlock.map((later, index) =>
        planItemFixture({ lessonId: later.id, planId: plan.id, position: index + 4 }),
      ),
    ]);

    await expect(
      sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id }),
    ).resolves.toMatchObject({
      laterLessonIds: [nextBlock[0]?.id],
      lessonIds: [],
      status: "prepared",
    });

    expect(sleep).not.toHaveBeenCalled();
  });

  it("surfaces preparation failures after the other members have settled", async () => {
    const { goal, user } = await sessionWithLesson();
    const failure = new Error("Language-call preparation exhausted its step retries");
    vi.spyOn(languageCalls, "writeLanguageCalls").mockRejectedValueOnce(failure);

    await expect(
      sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id }),
    ).rejects.toThrow(failure);
  });

  it.each([
    { guest: false, lands: true },
    { guest: false, lands: false },
    { guest: true, lands: true },
  ])(
    "prepares the selected lesson after outlining (guest: $guest, lands: $lands)",
    async ({ guest, lands }) => {
      const { goal, item, lesson, plan, user } = await sessionWithLesson();

      const [course, skill, first, second, later] = await Promise.all([
        courseFixture(),
        skillFixture(),
        libraryLessonFixture(),
        libraryLessonFixture(),
        libraryLessonFixture(),
      ]);

      const [placeholder] = await Promise.all([
        planItemFixture({ planId: plan.id, position: 1, skillId: skill.id }),
        planItemFixture({ lessonId: later.id, planId: plan.id, position: 3 }),
        found(
          prisma.orm.public.Plan.where({ id: plan.id }).updateAll({
            graph: {
              skills: [
                {
                  area: null,
                  courseIds: [course.id],
                  lessons: 2,
                  name: skill.name,
                  round: 0,
                  skillId: skill.id,
                  weight: null,
                },
              ],
            },
          }),
        ),
        guest ? found(prisma.orm.public.PlanItem.where({ id: item.id }).deleteAll()) : null,
        guest
          ? found(prisma.orm.public.User.where({ id: user.id }).updateAll({ isAnonymous: true }))
          : null,
      ]);

      vi.mocked(start).mockImplementation((workflow: unknown) =>
        Promise.resolve({
          runId: workflow === courseOutlineWorkflow ? "outline" : "lesson",
        } as Awaited<ReturnType<typeof start>>),
      );

      vi.mocked(getRun).mockImplementation((runId) => {
        if (runId === "outline") {
          return {
            exists: Promise.resolve(true),
            get returnValue() {
              // The workflow runtime is mocked; persist the outline's plan landing before it returns.
              return landOutline();
            },
            status: Promise.resolve("completed"),
          } as ReturnType<typeof getRun>;
        }

        return { exists: Promise.resolve(false) } as ReturnType<typeof getRun>;
      });

      async function landOutline() {
        if (lands) {
          await Promise.all([
            found(
              prisma.orm.public.PlanItem.where({ id: placeholder.id }).updateAll({
                lessonId: first.id,
              }),
            ),
            planItemFixture({
              lessonId: second.id,
              planId: plan.id,
              position: 2,
              skillId: skill.id,
            }),
          ]);
        } else {
          await found(prisma.orm.public.PlanItem.where({ id: placeholder.id }).deleteAll());
        }

        return { bandsWritten: 1, chapterIds: [], status: "written" };
      }

      const lessonsAskedAt = TODAY.getTime();

      const prepared = await sessionPreparationWorkflow({
        goalId: goal.id,
        lessonsAskedAt,
        userId: user.id,
      });

      const preparedIds =
        prepared.status === "prepared" ? [...prepared.lessonIds, ...prepared.laterLessonIds] : [];

      expect(prepared.status).toBe(guest ? "guest" : "prepared");

      const landed = lands ? [first.id, later.id] : [later.id];

      expect(preparedIds).toStrictEqual(expect.arrayContaining(guest ? [] : landed));

      const token = `goal-preparation:${goal.id}:${lessonsAskedAt}`;

      expect(start).toHaveBeenCalledWith(
        courseOutlineWorkflow,
        [expect.objectContaining({ courseId: course.id, forGuest: guest })],
        { hook: { token: `${token}:${course.id}` } },
      );

      const calls: readonly unknown[][] = vi.mocked(start).mock.calls;
      const children = calls.filter(([workflow]) => workflow === lessonContentWorkflow);

      const started = children.flatMap(([, args]) =>
        Array.isArray(args) ? args.map((arg: { lessonId: string }) => arg.lessonId) : [],
      );

      expect(started.toSorted()).toStrictEqual(
        (guest
          ? [first.id]
          : [lesson.id, ...(lands ? [first.id, second.id] : []), later.id]
        ).toSorted(),
      );

      await expect(
        prisma.orm.public.UsageRecord.where({ kind: "lessonStart", userId: user.id })
          .select("targetId")
          .all(),
      ).resolves.toStrictEqual(guest ? [{ targetId: first.id }] : []);
    },
  );

  it.each([
    { readyToday: true, used: 2, writes: "neither day" },
    { readyToday: false, used: 1, writes: "today" },
    { readyToday: true, used: 3, writes: "neither day" },
  ] as const)(
    "writes $writes for a guest with $used starts used",
    async ({ readyToday, used, writes }) => {
      const { goal, lesson, plan, user } = await sessionWithLesson();

      const [tomorrow] = await Promise.all([
        libraryLessonFixture(),
        found(prisma.orm.public.User.where({ id: user.id }).updateAll({ isAnonymous: true })),
        usageRecordsFixture({ count: used, userId: user.id }),
        readyToday
          ? found(
              prisma.orm.public.Lesson.where({ id: lesson.id }).updateAll({
                contentStatus: "completed",
              }),
            )
          : null,
      ]);

      await planItemFixture({ lessonId: tomorrow.id, planId: plan.id, position: 1 });

      await expect(
        sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id }),
      ).resolves.toStrictEqual({ status: "guest" });

      const expected = { "neither day": [], today: [[{ lessonId: lesson.id, wait: "learner" }]] };

      const calls: readonly unknown[][] = vi.mocked(start).mock.calls;
      const started = calls.filter(([workflow]) => workflow === lessonContentWorkflow);

      expect(started.map(([, args]) => args)).toMatchObject(expected[writes]);

      await expect(
        countRows(prisma.orm.public.UsageRecord.where({ kind: "lessonStart", userId: user.id })),
      ).resolves.toBe(used + expected[writes].length);
    },
  );

  it("writes the learner's example lines for today's written lessons in the background", async () => {
    const { goal, lesson, user } = await sessionWithLesson();

    const [step] = await Promise.all([
      libraryStepFixture({
        content: {
          exampleLineSlot: { idea: "Waiting for one thing while doing others." },
          text: "`await` pauses only its own function.",
        },
        lessonId: lesson.id,
      }),
      found(
        prisma.orm.public.Lesson.where({ id: lesson.id }).updateAll({ contentStatus: "completed" }),
      ),
      memoryFactFixture({ category: "routine", statement: "Cooks dinner", userId: user.id }),
    ]);

    vi.mocked(generateExampleLines).mockResolvedValueOnce({
      data: { lines: ["While the pasta water boils, you keep chopping."] },
      provenance: {
        generatedAt: new Date().toISOString(),
        latencyMs: 1,
        model: "openai/gpt-6.1-terra",
        promptVersion: "test",
        provider: "test",
        requestedModel: "openai/gpt-6.1-terra",
        runId: "run",
        usage: {},
      },
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    await sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id });

    expect(generateExampleLines).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ wait: "later" }),
    );

    await expect(
      prisma.orm.public.StepExampleLine.where({ stepId: step.id, userId: user.id }).firstOrThrow(),
    ).resolves.toMatchObject({ text: "While the pasta water boils, you keep chopping." });
  });

  it("publishes one parent manifest for the selected children without a planner entry", async () => {
    const { goal, item, lesson, plan, user } = await sessionWithLesson();
    vi.mocked(buildPath).mockClear();

    const result = await sessionPreparationWorkflow({
      goalId: goal.id,
      lessonsAskedAt: null,
      userId: user.id,
    });

    expect(result).toMatchObject({ lessonIds: [lesson.id], status: "prepared" });

    expect(start).toHaveBeenCalledWith(lessonContentWorkflow, [
      expect.objectContaining({
        lessonId: lesson.id,
        planGoalId: goal.id,
        planManifest: expect.objectContaining({
          basis: expect.objectContaining({
            inputVersion: plan.inputVersion,
            planId: plan.id,
            planVersion: plan.version,
          }),
          goalId: goal.id,
          targets: [expect.objectContaining({ lessonId: lesson.id, sourceItemIds: [item.id] })],
        }),
      }),
    ]);

    expect(buildPath).not.toHaveBeenCalled();

    await expect(prisma.orm.public.Lesson.where({ id: lesson.id }).first()).resolves.toMatchObject({
      contentStatus: "pending",
    });
  });

  it("starts the session's lessons once other runs' writes stop moving the plan, letting the token go meanwhile", async () => {
    const { goal, lesson, plan, user } = await sessionWithLesson();

    const skill = await skillFixture();
    await planItemFixture({ planId: plan.id, skillId: skill.id });

    const load = plannerLessons.loadGoalPlannerLessons;

    const markWhileReading = async (input: Parameters<typeof load>[0]) => {
      await prisma.transaction((tx) => markPlanInputsChanged(tx, { userIds: [user.id] }));
      return load(input);
    };

    vi.spyOn(plannerLessons, "loadGoalPlannerLessons")
      .mockImplementationOnce(markWhileReading)
      .mockImplementationOnce(markWhileReading);

    const held = new Set<string>();
    const heldWhileWaiting: boolean[] = [];

    vi.mocked(createHook).mockImplementation((options) => {
      const token = options?.token ?? "generated-token";
      const release = () => held.delete(token);
      held.add(token);

      return {
        [Symbol.dispose]: release,
        dispose: release,
        getConflict: () => Promise.resolve(null),
        token,
      } as unknown as ReturnType<typeof createHook>;
    });

    vi.mocked(sleep).mockImplementation(async () => {
      heldWhileWaiting.push(held.has(`session-prep:${user.id}`));

      expect(start).not.toHaveBeenCalledWith(lessonContentWorkflow, expect.anything());
    });

    await expect(
      sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id }),
    ).resolves.toMatchObject({ lessonIds: [lesson.id], status: "prepared" });

    expect(start).toHaveBeenCalledWith(lessonContentWorkflow, [
      expect.objectContaining({
        lessonId: lesson.id,
        planGoalId: goal.id,
        planManifest: expect.objectContaining({
          basis: expect.objectContaining({ inputVersion: plan.inputVersion + 2 }),
        }),
      }),
    ]);

    expect(heldWhileWaiting).toStrictEqual([false]);
  });
});
