import { countRows, found, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { mockSession } from "../../_test-utils/mock-session";
import { replanWaitingGoal } from "../../library/curriculum/replan-waiting-goals";
import { planLibraryFixture, unplannedGoalFixture } from "../../plans/_test-utils/plan-library";
import * as planChanges from "../../plans/_utils/read-plan-changes";
import { createGoalPath } from "../../plans/create-goal-plan";
import { decidePathChange } from "../../plans/path/decide-path-change";
import { parsePlanSettings } from "../../plans/path/plan-state";
import {
  ENGLISH,
  ENGLISH_II,
  FOREIGN,
  FOREIGN_LANGUAGE,
  HISTORY,
  LANGUAGES,
  MATH,
  PHILOSOPHY,
  SPANISH,
  SPANISH_HISTORY,
  choiceBlueprintFixture,
  twoChoiceBlueprintFixture,
} from "./_test-utils/choice-blueprint";
import { choosePathExamOption } from "./choose-exam-option";

const NOW = new Date("2020-09-28T12:00:00Z");
const TODAY = "2020-09-28";
const TIME_ZONE = "America/Sao_Paulo";

async function setup({ built = true }: { built?: boolean } = {}) {
  const user = await userFixture();
  const blueprint = await choiceBlueprintFixture();

  const library = await planLibraryFixture({
    skills: [
      { area: LANGUAGES, lessons: 2 },
      { area: ENGLISH, lessons: 1 },
      { area: SPANISH, lessons: 1 },
      { area: MATH, lessons: 2 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    language: blueprint.language,
    settings: { startDate: "2020-09-28" },
    userId: user.id,
  });

  if (built) {
    await createGoalPath({ goalId: goal.id, graph: library.graph });
  }

  mockSession(user.id);

  return { goal, library, plan, user };
}

async function loadChoices(planId: string) {
  const plan = await prisma.orm.public.Plan.where({ id: planId }).firstOrThrow();
  return parsePlanSettings(plan.settings).examChoices;
}

const spanish = { group: FOREIGN, subjects: [SPANISH], timeZone: TIME_ZONE };

async function writeStandInLessons(
  library: Awaited<ReturnType<typeof planLibraryFixture>>,
): Promise<string[]> {
  const [chapter] = library.chapters;
  const skillId = library.skills[1]?.id ?? "";

  return Promise.all(
    Array.from({ length: 4 }, async (_, index) => {
      const lesson = await libraryLessonFixture({
        estimatedMinutes: 3,
        homeChapterId: chapter?.id ?? null,
        title: `Written lesson ${index + 1} ${crypto.randomUUID()}`,
      });

      await Promise.all([
        chapterLessonFixture({
          chapterId: chapter?.id ?? "",
          lessonId: lesson.id,
          position: 150 + index,
        }),
        lessonSkillFixture({ lessonId: lesson.id, skillId }),
      ]);

      return lesson.id;
    }),
  );
}

describe("exam option choices", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each([true, false])(
    "replaces only the missing subject and refuses an unlisted replacement (built: %s)",
    async (built) => {
      const { goal, plan } = await setup({ built });

      await found(
        prisma.orm.public.Plan.where({ id: plan.id }).updateAll({
          settings: { examSubjects: ["Física", MATH] },
        }),
      );

      const choose = (subject: string) =>
        choosePathExamOption({
          goalId: goal.id,
          input: { group: "Física", subjects: [subject], timeZone: TIME_ZONE },
        });

      await expect(choose("Química")).resolves.toStrictEqual({
        error: "unknownOption",
        status: "invalid",
      });

      await expect(choose(LANGUAGES)).resolves.toMatchObject({ status: "applied" });

      const saved = await prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow();

      expect(parsePlanSettings(saved.settings)).toMatchObject({
        examChoices: [],
        examSubjects: [LANGUAGES, MATH],
      });
    },
  );

  it("applies a choice on the path and keeps the next choice off the dated planner", async () => {
    const { goal, plan } = await setup();

    await expect(choosePathExamOption({ goalId: goal.id, input: spanish })).resolves.toMatchObject({
      change: { status: "applied" },
      status: "applied",
    });

    await expect(prisma.orm.public.Plan.where({ id: plan.id }).first()).resolves.toMatchObject({
      inputsKey: expect.stringMatching(/^stages:/u),
    });

    await expect(
      choosePathExamOption({ goalId: goal.id, input: { ...spanish, subjects: [ENGLISH] } }),
    ).resolves.toMatchObject({
      change: { effect: { lessonsAdded: expect.any(Number) }, status: "applied" },
      status: "applied",
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: FOREIGN, subjects: [ENGLISH] },
    ]);
  });

  it("keeps the learner's option with their plan, as a change they can undo", async () => {
    const { goal, plan } = await setup();

    const result = await choosePathExamOption({ goalId: goal.id, input: spanish });

    expect(result).toMatchObject({ change: { status: "applied" }, status: "applied" });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: FOREIGN, subjects: [SPANISH] },
    ]);

    const changeId = result.status === "applied" ? (result.change?.id ?? "") : "";

    const change = await prisma.orm.public.PlanChange.where({ id: changeId }).firstOrThrow();

    expect(change.payload).toMatchObject({
      operations: [{ group: FOREIGN, kind: "setExamChoice", subjects: [SPANISH] }],
      source: "learner",
    });

    const english = await choosePathExamOption({
      goalId: goal.id,
      input: { ...spanish, subjects: [ENGLISH] },
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: FOREIGN, subjects: [ENGLISH] },
    ]);

    await decidePathChange({
      changeId: english.status === "applied" ? (english.change?.id ?? "") : "",
      decision: { status: "undone", timeZone: TIME_ZONE },
      goalId: goal.id,
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: FOREIGN, subjects: [SPANISH] },
    ]);
  });

  it("owes the lessons of the subjects a choice brings in, even when the request fails after saving it", async () => {
    const { goal, plan, user } = await setup();

    vi.spyOn(planChanges, "readChangeWithUndo").mockRejectedValueOnce(new Error("Connection lost"));

    await expect(choosePathExamOption({ goalId: goal.id, input: spanish })).rejects.toThrow(
      "Connection lost",
    );

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: FOREIGN, subjects: [SPANISH] },
    ]);

    await expect(
      prisma.orm.public.FollowUp.where({ userId: user.id }).select("key", "kind").all(),
    ).resolves.toStrictEqual([{ key: goal.id, kind: "prepareGoalLessons" }]);
  });

  it("changes nothing when the learner picks the option they already take", async () => {
    const { goal } = await setup();

    await choosePathExamOption({ goalId: goal.id, input: spanish });
    const again = await choosePathExamOption({ goalId: goal.id, input: spanish });

    expect(again).toStrictEqual({ change: null, onboardingMissions: null, status: "applied" });

    await expect(
      countRows(
        prisma.orm.public.PlanChange.where((row) =>
          row.plan.some((entry) => entry.goalId.eq(goal.id)),
        ),
      ),
    ).resolves.toBe(1);
  });

  it("keeps the option for the planner when the plan isn't built yet", async () => {
    const { goal, plan, user } = await setup({ built: false });

    await expect(choosePathExamOption({ goalId: goal.id, input: spanish })).resolves.toStrictEqual({
      change: null,
      onboardingMissions: null,
      status: "applied",
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: FOREIGN, subjects: [SPANISH] },
    ]);

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("refuses an option the exam doesn't offer, and a choice it doesn't have", async () => {
    const { goal, plan } = await setup();

    await expect(
      choosePathExamOption({
        goalId: goal.id,
        input: { ...spanish, subjects: ["Língua Francesa"] },
      }),
    ).resolves.toStrictEqual({ error: "unknownOption", status: "invalid" });

    await expect(
      choosePathExamOption({ goalId: goal.id, input: { ...spanish, subjects: [LANGUAGES] } }),
    ).resolves.toStrictEqual({ error: "unknownOption", status: "invalid" });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([]);
  });

  it("never changes another learner's plan", async () => {
    const { goal } = await setup();
    const other = await userFixture();
    mockSession(other.id);

    await expect(choosePathExamOption({ goalId: goal.id, input: spanish })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it.each([
    {
      case: "a pick on a started day",
      pickFirst: false,
      picks: [SPANISH],
      started: true,
      undo: false,
    },
    {
      case: "a day opened after the pick, while its lessons are pending",
      pickFirst: true,
      picks: [SPANISH],
      started: true,
      undo: false,
    },
    {
      case: "a second pick while the first one's are pending",
      pickFirst: false,
      picks: [ENGLISH, SPANISH],
      started: false,
      undo: false,
    },
    {
      case: "an undo while the pick's are pending",
      pickFirst: false,
      picks: [SPANISH],
      started: true,
      undo: true,
    },
  ])(
    "brings the newly written lessons onto the current path: $case",
    async ({ pickFirst, picks, undo }) => {
      const [user, blueprint, course] = await Promise.all([
        userFixture(),
        choiceBlueprintFixture(),
        courseFixture({ outlineStatus: "completed" }),
      ]);

      const library = await planLibraryFixture({
        skills: [
          { area: LANGUAGES, lessons: 2 },
          { area: MATH, lessons: 0, size: 4 },
          { area: ENGLISH, lessons: 2 },
          { area: SPANISH, lessons: 2 },
          { area: MATH, lessons: 12 },
        ],
      });

      const { goal } = await unplannedGoalFixture({
        examBlueprintId: blueprint.id,
        kind: "exam",
        language: blueprint.language,
        primaryCourseId: course.id,
        settings: { startDate: TODAY },
        userId: user.id,
      });

      await createGoalPath({ goalId: goal.id, graph: library.graph });
      mockSession(user.id);

      const pickAll = async (): Promise<string> => {
        let changeId = "";

        for (const subject of picks) {
          // oxlint-disable-next-line no-await-in-loop -- The second pick comes while the first one's lessons are pending.
          const result = await choosePathExamOption({
            goalId: goal.id,
            input: { ...spanish, subjects: [subject] },
          });

          changeId = result.status === "applied" ? (result.change?.id ?? "") : "";
        }

        return changeId;
      };

      const pickedFirst = pickFirst ? await pickAll() : "";
      const changeId = pickFirst ? pickedFirst : await pickAll();

      if (undo) {
        await decidePathChange({
          changeId,
          decision: { status: "undone", timeZone: TIME_ZONE },
          goalId: goal.id,
        });
      }

      const written = await writeStandInLessons(library);

      await replanWaitingGoal(goal.id);

      const current = await prisma.orm.public.Plan.where({ goalId: goal.id })
        .include("items", (rows) =>
          rows.where({ status: "todo" }).orderBy((row) => row.position.asc()),
        )
        .firstOrThrow();

      expect(current.items.map((item) => item.lessonId)).toStrictEqual(
        expect.arrayContaining(written),
      );

      expect(current.inputsKey).toMatch(/^stages:/u);
    },
  );

  it("changes one choice of an exam with several and keeps the others", async () => {
    const user = await userFixture();
    const blueprint = await twoChoiceBlueprintFixture();

    const { goal, plan } = await unplannedGoalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: "es",
      settings: { examChoices: [{ group: HISTORY, subjects: [SPANISH_HISTORY] }] },
      userId: user.id,
    });

    mockSession(user.id);

    await choosePathExamOption({
      goalId: goal.id,
      input: { group: FOREIGN_LANGUAGE, subjects: [ENGLISH_II], timeZone: TIME_ZONE },
    });

    await choosePathExamOption({
      goalId: goal.id,
      input: { group: HISTORY, subjects: [PHILOSOPHY], timeZone: TIME_ZONE },
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: HISTORY, subjects: [PHILOSOPHY] },
      { group: FOREIGN_LANGUAGE, subjects: [ENGLISH_II] },
    ]);
  });
});
