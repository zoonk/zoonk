import {
  generateCourseOutline,
  streamCourseOutline,
} from "@zoonk/ai/tasks/curriculum/course-outline";
import { checkCoverage } from "@zoonk/ai/tasks/curriculum/coverage-check";
import { generateGoalOpening } from "@zoonk/ai/tasks/curriculum/goal-opening";
import { generateWholeSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { findTeachingChapters } from "@zoonk/ai/tasks/curriculum/teaching-chapters";
import { classifyGoalSpecificity } from "@zoonk/ai/tasks/identity/goal-specificity";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { generatePlacementItems } from "@zoonk/ai/tasks/items/placement-items";
import { judgePractitionerAudience } from "@zoonk/ai/tasks/profile/practitioner-audience";
import { trackServerEvent } from "@zoonk/core/analytics/server";
import { getDailySpendBudgetMicros } from "@zoonk/core/entitlements/limits";
import { goalOpeningSkillSchema } from "@zoonk/core/library/curriculum/opening-graph";
import { parsePlanGraph } from "@zoonk/core/plans/path/plan-state";
import { answerProfileQuestion } from "@zoonk/core/profile/questions/answer-profile-question";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { buildChapterIdentityKey } from "@zoonk/utils/identity-key";
import { type FailureReport } from "@zoonk/utils/logger";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sleep } from "workflow";
import { getRun } from "workflow/api";
import { WorkflowRunFailedError } from "workflow/errors";
import { linkGuestAccount } from "../../../../../packages/auth/src/guests/link-guest-account";
import { mockSession } from "../../../../../packages/core/src/_test-utils/mock-session";
import { openingCourseFixture } from "../../../../../packages/core/src/goals/_test-utils/opening-course";
import { getStreamedEvents } from "../_test-utils/parse-stream-events";
import { recordedOutput, replayStreamedOutline } from "../_test-utils/recorded-outputs";
import { getStartMock } from "../_test-utils/start-mock";
import { courseOutlineWorkflow } from "../courses/course-outline-workflow";
import * as outlineSteps from "../courses/steps/course-outline-steps";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { judgeGoalAudience } from "./goal-audience";
import { goalContentWorkflow } from "./goal-content-workflow";
import { rebuildGoalCurriculumWorkflow } from "./rebuild-goal-curriculum-workflow";
import * as openingSteps from "./steps/goal-opening-steps";
import * as progressSteps from "./steps/goal-progress-step";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

type SkillGraph = Awaited<ReturnType<typeof generateWholeSkillGraph>>["data"];
type Opening = Awaited<ReturnType<typeof generateGoalOpening>>["data"];
type CourseOutline = Awaited<ReturnType<typeof generateCourseOutline>>["data"];
type Specificity = Awaited<ReturnType<typeof classifyGoalSpecificity>>["data"];

const recordedGraph = recordedOutput<SkillGraph>("skill-graph");
const recordedOutline = recordedOutput<CourseOutline>("course-outline");
const recordedSpecificity = recordedOutput<Specificity>("goal-specificity");

/** Library rows are found by name, so names only this test uses keep it from reusing others'. */
function isolated(): { graph: SkillGraph; opening: Opening } {
  const token = crypto.randomUUID().slice(0, 8);

  const graph: SkillGraph = {
    ...recordedGraph,
    courses: recordedGraph.courses.map((course) => ({
      ...course,
      countrySpecific: false,
      title: `${course.title} ${token}`,
    })),
    skills: recordedGraph.skills.map((skill) => ({ ...skill, name: `${skill.name} ${token}` })),
  };

  const [course] = graph.courses;
  const [skill] = graph.skills;
  const [chapter] = recordedOutline.chapters;

  if (!course || !skill || !chapter) {
    throw new Error("The recorded graph and outline have a course, a skill and a chapter.");
  }

  const opening: Opening = {
    chapter: {
      ...chapter,
      lessons: chapter.lessons
        .slice(0, 2)
        .map((lesson) => ({ ...lesson, title: `${lesson.title} ${token}` })),
      skillKeys: [skill.key],
      title: `${chapter.title} ${token}`,
    },
    graph: { ...graph, courses: [course], skills: [skill] },
    skill,
  };

  return { graph, opening };
}

async function newGoal(attrs: Partial<Parameters<typeof goalFixture>[0]> = {}) {
  const user = await userFixture();

  const goal = await goalFixture({
    details: { answered: [], level: "basic", purpose: "overview" },
    prompt: "Understand how vaccines train the immune system",
    subjectIsDiscipline: false,
    title: "How vaccines work",
    userId: user.id,
    ...attrs,
  });

  await db
    .insert(tables.plans)
    .values({ goalId: goal.id, settings: { startDate: new Date().toISOString().slice(0, 10) } });

  return { goal, user };
}

function lessonRunsEndReady() {
  getStartMock().mockImplementation(async (workflow, args) => {
    const [input] = args as [{ lessonId?: string }];

    return {
      returnValue: Promise.resolve(
        workflow === lessonContentWorkflow ? { lessonId: input.lessonId, status: "ready" } : null,
      ),
      runId: "started-run",
    } as never;
  });
}

function reportsOf(sent: FailureReport[], operation: string) {
  return sent.filter((report) => report.operation === operation);
}

/** Fails each publish of `step` to the run's stream, as a step that used all its retries. */
function failPublishing(step: string) {
  const publish = progressSteps.goalProgressStep;
  const failure = new Error(`Publishing ${step} failed`);

  vi.spyOn(progressSteps, "goalProgressStep").mockImplementation(async (message, options) => {
    if (message.step === step) {
      throw failure;
    }

    return publish(message, options);
  });

  return failure;
}

async function readSkillIds(goalId: string) {
  const plan = foundRow(await db.query.plans.findFirst({ where: { goalId } }));
  return parsePlanGraph(plan.graph).skills.map(({ skillId }) => skillId);
}

function openingLessonStarts() {
  return getStartMock()
    .mock.calls.filter(([workflow]) => workflow === lessonContentWorkflow)
    .map(([, args]) => (args as [Record<string, unknown>])[0])
    .filter((input) => input.wait === "learner" && !input.planGoalId);
}

describe("a learn goal's opening", () => {
  beforeAll(async () => {
    await aiOrganizationFixture();
  });

  let graph: SkillGraph;
  let opening: Opening;

  /** A language's graph has situations in every band. */
  function mockLanguageGraph() {
    const bands = ["beginner", "intermediate", "advanced"] as const;

    vi.mocked(generateWholeSkillGraph).mockResolvedValue({
      ...taskResult({
        ...graph,
        skills: graph.skills.map((skill, index) => ({
          ...skill,
          level: bands[index % 3] ?? skill.level,
        })),
      }),
      repaired: [],
    });
  }

  beforeEach(() => {
    ({ graph, opening } = isolated());

    lessonRunsEndReady();
    vi.mocked(generateGoalOpening).mockResolvedValue(taskResult(opening));
    vi.mocked(generateWholeSkillGraph).mockResolvedValue({ ...taskResult(graph), repaired: [] });
    vi.mocked(classifyGoalSpecificity).mockResolvedValue(taskResult(recordedSpecificity));
    vi.mocked(generateCourseOutline).mockResolvedValue(taskResult(recordedOutline));

    vi.mocked(streamCourseOutline).mockImplementation(
      replayStreamedOutline(recordedOutline) as never,
    );

    vi.mocked(generateItems).mockResolvedValue(taskResult({ items: [] }) as never);
    vi.mocked(generatePlacementItems).mockResolvedValue(taskResult({ skills: [] }) as never);

    vi.mocked(generateSearchTerms).mockImplementation(
      async ({ subjects }) =>
        taskResult({
          subjects: subjects.map(() => ({ terms: [`zq${crypto.randomUUID().slice(0, 8)}`] })),
        }) as never,
    );

    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(checkCoverage).mockResolvedValue(
      taskResult({ examWeights: [], missing: [], placements: [] }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { during: "opening", isPrivate: false },
    { during: "opening", isPrivate: true },
    { during: "graph", isPrivate: false },
    { during: "graph", isPrivate: true },
  ])(
    "keeps a guest's plan when they make an account during the $during call (private: $isPrivate)",
    async ({ during, isPrivate }) => {
      const { goal, user } = await newGoal({ planRevealedAt: null });
      const account = await userFixture();
      await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));

      const makeAccount = () =>
        linkGuestAccount({ account: { id: account.id }, guestUserId: user.id });

      if (isPrivate) {
        vi.mocked(classifyGoalSpecificity).mockResolvedValue(
          taskResult({ generalGoal: null, personalDetails: ["My thesis"], privateCourse: true }),
        );
      }

      if (during === "opening") {
        vi.mocked(generateGoalOpening).mockImplementation(async () => {
          await makeAccount();
          return taskResult(opening);
        });
      } else {
        vi.mocked(generateWholeSkillGraph).mockImplementation(async () => {
          await vi.waitUntil(() => openingLessonStarts().length > 0);
          await makeAccount();
          return { ...taskResult(graph), repaired: [] };
        });
      }

      recordFailureReports();
      await goalContentWorkflow({ goalId: goal.id });

      const [saved, skillIds] = await Promise.all([
        db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
        readSkillIds(goal.id),
      ]);

      expect(saved.userId).toBe(account.id);
      expect(skillIds).toHaveLength(graph.skills.length);
      expect(openingLessonStarts()).not.toHaveLength(0);
    },
  );

  it("judges the returning learner before the opening and graph", async () => {
    const { goal, user } = await newGoal({ planRevealedAt: null, subjectIsDiscipline: true });
    mockSession(user.id);

    await answerProfileQuestion({
      input: {
        answer: { declined: false, job: "Family doctor", status: "work" },
        question: "work",
      },
      locale: "en",
    });

    vi.mocked(judgePractitionerAudience).mockResolvedValue(taskResult({ practitioner: true }));
    await goalContentWorkflow({ goalId: goal.id });

    expect(judgePractitionerAudience).toHaveBeenCalledOnce();

    for (const task of [generateGoalOpening, generateWholeSkillGraph]) {
      expect(task).toHaveBeenCalledWith(expect.objectContaining({ practitioner: true }));
    }

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ audience: "practitioner" });
  });

  it("builds a practitioner goal from practitioner courses and keeps an outside course general", async () => {
    const { goal, user } = await newGoal({ planRevealedAt: null, subjectIsDiscipline: true });
    mockSession(user.id);

    await answerProfileQuestion({
      input: {
        answer: { declined: false, job: "Family doctor", status: "work" },
        question: "work",
      },
      locale: "en",
    });

    const [field] = graph.courses;
    const outsideSkill = graph.skills.at(-1);

    if (!field || !outsideSkill) {
      throw new Error("The recorded graph has a course and skills.");
    }

    const outside = {
      countrySpecific: false,
      key: "statistics",
      levels: field.levels,
      practitioner: false,
      title: `Statistics ${outsideSkill.name}`,
    };

    vi.mocked(generateWholeSkillGraph).mockResolvedValue({
      ...taskResult({
        ...graph,
        courses: [{ ...field, practitioner: true }, outside],
        skills: graph.skills.map((skill) =>
          skill.key === outsideSkill.key ? { ...skill, course: outside.key } : skill,
        ),
      }),
      repaired: [],
    });

    vi.mocked(judgePractitionerAudience).mockResolvedValue(taskResult({ practitioner: true }));
    await goalContentWorkflow({ goalId: goal.id });

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
    const start = goalOpeningSkillSchema.parse(saved.openingSkill);
    const plan = foundRow(await db.query.plans.findFirst({ where: { goalId: goal.id } }));
    const planSkillIds = parsePlanGraph(plan.graph).skills.map((skill) => skill.skillId);

    const [courses, openingSkill, planSkills, outsideCourse] = await Promise.all([
      db.query.courses.findMany({
        columns: { audience: true },
        where: { id: { in: [saved.primaryCourseId ?? "", start.course.id] } },
      }),
      db.query.skills.findFirst({ where: { id: start.skill.id } }).then(foundRow),
      db.query.skills.findMany({ where: { id: { in: [...planSkillIds] } } }),
      db.query.courses.findFirst({ where: { title: outside.title } }).then(foundRow),
    ]);

    expect(saved.audience).toBe("practitioner");
    expect(start.course.practitioner).toBe(true);
    expect(courses.map((course) => course.audience)).toStrictEqual(["practitioner"]);
    expect(openingSkill.audience).toBe("practitioner");
    expect(outsideCourse.audience).toBeNull();

    expect(
      planSkills.map((skill) => [skill.name === outsideSkill.name, skill.audience]),
    ).toStrictEqual(
      planSkills.map((skill) =>
        skill.name === outsideSkill.name ? [true, null] : [false, "practitioner"],
      ),
    );

    expect(planSkills).toHaveLength(graph.skills.length);
  });

  it.each(["audience", "country"] as const)(
    "preserves the published plan when a %s rebuild has no allowance",
    async (reason) => {
      const { goal, user } = await newGoal({ planRevealedAt: new Date() });
      await goalContentWorkflow({ goalId: goal.id });
      vi.mocked(generateGoalOpening).mockClear();
      vi.mocked(generateWholeSkillGraph).mockClear();

      const [earlier, oldPlan] = await Promise.all([
        db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
        db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
        usageRecordsFixture({
          costMicros: getDailySpendBudgetMicros("free"),
          count: 1,
          kind: "upload",
          userId: user.id,
        }),
      ]);

      await db
        .update(tables.goals)
        .set(reason === "audience" ? { audienceChoice: "practitioner" } : { contentCountry: "BR" })
        .where(eq(tables.goals.id, goal.id));

      const followUp = foundRow(
        await db
          .insert(tables.followUps)
          .values({
            input: { ...(reason === "audience" && { audience: "practitioner" }), goalId: goal.id },
            key: goal.id,
            kind: "rebuildGoalCurriculum",
            userId: user.id,
          })
          .returning(),
      );

      await rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id });

      expect(generateGoalOpening).not.toHaveBeenCalled();
      expect(generateWholeSkillGraph).not.toHaveBeenCalled();

      await expect(
        db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      ).resolves.toMatchObject({
        audience: earlier.audience,
        openingLessonId: earlier.openingLessonId,
      });

      await expect(
        db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
      ).resolves.toMatchObject({ buildFailedAt: null, graph: oldPlan.graph });

      await expect(
        db.query.followUps.findFirst({ where: { id: followUp.id } }).then(foundRow),
      ).resolves.toMatchObject({ failedAt: expect.any(Date) });
    },
  );

  it("uses the existing opening of the matching audience's subject course", async () => {
    const { goal, user } = await newGoal({ planRevealedAt: new Date() });
    await goalContentWorkflow({ goalId: goal.id });

    const previous = foundRow(
      await db.query.goals.findFirst({ where: { id: goal.id }, with: { primaryCourse: true } }),
    );

    const oldCourse = previous.primaryCourse;
    const oldOpening = goalOpeningSkillSchema.parse(previous.openingSkill);

    if (!oldCourse) {
      throw new Error("Expected a primary course.");
    }

    const [course, chapter, skill, lesson] = await Promise.all([
      courseFixture({
        audience: "practitioner",
        normalizedTitle: oldCourse.normalizedTitle,
        organizationId: oldCourse.organizationId,
        title: oldCourse.title,
      }),
      libraryChapterFixture({ level: oldOpening.skill.level, outlineStatus: "completed" }),
      skillFixture({ audience: "practitioner" }),
      libraryLessonFixture({ contentStatus: "completed" }),
    ]);

    const [followUp] = await Promise.all([
      db
        .insert(tables.followUps)
        .values({
          input: { audience: "practitioner", goalId: goal.id },
          key: goal.id,
          kind: "rebuildGoalCurriculum",
          userId: user.id,
        })
        .returning()
        .then(foundRow),
      chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
      courseChapterFixture({
        chapterId: chapter.id,
        courseId: course.id,
        level: oldOpening.skill.level,
      }),
      db
        .update(tables.goals)
        .set({ audienceChoice: "practitioner" })
        .where(eq(tables.goals.id, goal.id))
        .returning()
        .then(foundRow),
    ]);

    vi.mocked(generateGoalOpening).mockClear();

    getStartMock().mockImplementation(async (workflow, args) => {
      const [request] = args as [{ lessonId: string; wait?: string }];

      if (workflow === lessonContentWorkflow && request.wait === "learner") {
        await db
          .update(tables.lessons)
          .set({ contentStatus: "completed" })
          .where(eq(tables.lessons.id, request.lessonId));
      }

      return { returnValue: Promise.resolve({ status: "ready" }), runId: "started-run" } as never;
    });

    await rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id });

    expect(generateGoalOpening).not.toHaveBeenCalled();

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({
      audience: "practitioner",
      openingLessonId: lesson.id,
      primaryCourseId: course.id,
    });
  });

  it("keeps the old opening and graph playable until a late verdict's replacement is ready", async () => {
    const { goal, user } = await newGoal({ planRevealedAt: null, subjectIsDiscipline: true });

    await goalContentWorkflow({ goalId: goal.id });

    const [earlier, oldPlan] = await Promise.all([
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ]);

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, earlier.openingLessonId ?? ""));

    await memoryFactFixture({
      category: "background",
      statement: "Works as a family doctor",
      userId: user.id,
    });

    vi.mocked(judgePractitionerAudience).mockResolvedValue(taskResult({ practitioner: true }));
    await judgeGoalAudience({ goalId: goal.id });

    const followUp = foundRow(
      await db.query.followUps.findFirst({
        where: { key: goal.id, kind: "rebuildGoalCurriculum", userId: user.id },
      }),
    );

    expect(followUp.input).toMatchObject({ audience: "practitioner" });

    const replacement = isolated();

    vi.mocked(generateGoalOpening).mockResolvedValue(taskResult(replacement.opening));

    vi.mocked(generateWholeSkillGraph).mockResolvedValue({
      ...taskResult(replacement.graph),
      repaired: [],
    });

    const writing = Promise.withResolvers<string>();
    const playable = Promise.withResolvers<{ status: "ready" }>();

    getStartMock().mockImplementation(async (workflow, args) => {
      const [request] = args as [{ lessonId: string; wait?: string }];

      if (workflow === lessonContentWorkflow && request.wait === "learner") {
        writing.resolve(request.lessonId);
        return { returnValue: playable.promise, runId: "replacement-lesson" } as never;
      }

      return { returnValue: Promise.resolve(null), runId: "started-run" } as never;
    });

    const rebuilt = rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id });

    const replacementId = await Promise.race([
      writing.promise,
      rebuilt.then(() => {
        throw new Error("The rebuild ended without a replacement opening.");
      }),
    ]);

    try {
      await expect(
        db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      ).resolves.toMatchObject({
        audience: null,
        openingLessonId: earlier.openingLessonId,
        primaryCourseId: earlier.primaryCourseId,
      });

      await expect(
        db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
      ).resolves.toMatchObject({ graph: oldPlan.graph });
    } finally {
      await db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(eq(tables.lessons.id, replacementId));

      playable.resolve({ status: "ready" });
      await rebuilt;
    }

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ audience: "practitioner", openingLessonId: replacementId });
  });

  it("keeps a first lesson the learner already opened when a late verdict rebuilds their plan", async () => {
    const { goal, user } = await newGoal({ planRevealedAt: null, subjectIsDiscipline: true });
    await goalContentWorkflow({ goalId: goal.id });

    const { openingLessonId } = foundRow(
      await db.query.goals.findFirst({ where: { id: goal.id } }),
    );

    const lessonId = openingLessonId ?? "";

    await Promise.all([
      db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(eq(tables.lessons.id, lessonId)),
      // As the start that opens lesson 1 for the goal writes it.
      db
        .update(tables.goals)
        .set({ openingStartedAt: new Date() })
        .where(eq(tables.goals.id, goal.id)),
      memoryFactFixture({
        category: "background",
        statement: "Works as a family doctor",
        userId: user.id,
      }),
    ]);

    vi.mocked(judgePractitionerAudience).mockResolvedValue(taskResult({ practitioner: true }));
    await judgeGoalAudience({ goalId: goal.id });

    const followUp = foundRow(
      await db.query.followUps.findFirst({
        where: { key: goal.id, kind: "rebuildGoalCurriculum", userId: user.id },
      }),
    );

    vi.mocked(generateGoalOpening).mockClear();

    const replacement = isolated();

    vi.mocked(generateWholeSkillGraph).mockResolvedValue({
      ...taskResult(replacement.graph),
      repaired: [],
    });

    getStartMock().mockImplementation(
      async () => ({ returnValue: Promise.resolve(null), runId: "started-run" }) as never,
    );

    await rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id });

    expect(generateGoalOpening).not.toHaveBeenCalled();

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ audience: "practitioner", openingLessonId: lessonId });

    await expect(
      db.query.planItems.findFirst({
        orderBy: { position: "asc" },
        where: { kind: "lesson", plan: { goalId: goal.id } },
      }),
    ).resolves.toMatchObject({ lessonId });
  });

  it("keeps the saved opening as FIRST_SKILL when an answer rebuilds the curriculum", async () => {
    const { goal } = await newGoal();
    await goalContentWorkflow({ goalId: goal.id });
    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
    const firstSkill = vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].firstSkill;
    const starts = openingLessonStarts().length;

    await db
      .update(tables.goals)
      .set({ details: { answered: ["purpose", "level"], level: "basic", purpose: "deep" } })
      .where(eq(tables.goals.id, goal.id));

    await goalContentWorkflow({ goalId: goal.id, rebuild: true });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls.at(-1)?.[0]).toMatchObject({
      firstSkill,
      purpose: "deep",
    });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({
      openingLessonId: saved.openingLessonId,
      openingSkill: saved.openingSkill,
    });

    expect(generateGoalOpening).toHaveBeenCalledOnce();
    expect(openingLessonStarts()).toHaveLength(starts);
  });

  it("writes the first lesson through the learner's own start and plans from it", async () => {
    const { goal, user } = await newGoal();
    const progress = vi.spyOn(progressSteps, "goalProgressStep");

    // The graph is the slower call, so the first lesson is saved by the time it's written.
    vi.mocked(generateWholeSkillGraph).mockImplementation(async () => {
      await vi.waitFor(async () => {
        const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

        expect(saved.openingLessonId).not.toBeNull();
      });

      return { ...taskResult(graph), repaired: [] };
    });

    await goalContentWorkflow({ goalId: goal.id });

    const { openingLessonId } = foundRow(
      await db.query.goals.findFirst({ where: { id: goal.id } }),
    );

    const lesson = foundRow(
      await db.query.lessons.findFirst({ where: { id: openingLessonId ?? "" } }),
    );

    expect(lesson.title).toBe(opening.chapter.lessons[0]?.title);

    expect(openingLessonStarts()).toStrictEqual([
      {
        analytics: expect.objectContaining({ distinctId: user.id }),
        forExam: false,
        lessonId: lesson.id,
        wait: "learner",
      },
    ]);

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "lessonStart", targetId: lesson.id }),
      ),
    ).resolves.toBe(1);

    const first = await db.query.planItems.findFirst({
      orderBy: { position: "asc" },
      where: { kind: "lesson", plan: { goalId: goal.id } },
    });

    expect(first?.lessonId).toBe(lesson.id);

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].firstSkill).toStrictEqual({
      course: { key: opening.graph.courses[0]?.key, title: foundRow(opening.graph.courses).title },
      description: opening.skill.description,
      key: opening.skill.key,
      name: opening.skill.name,
    });

    // The graph writes the first skill again under its key, and the plan keeps the saved one.
    await expect(
      db.$count(tables.skills, eq(tables.skills.name, opening.skill.name)),
    ).resolves.toBe(1);

    await expect(
      db.query.courses
        .findFirst({ where: { title: foundRow(opening.graph.courses).title } })
        .then(foundRow),
    ).resolves.toMatchObject({ outlineStatus: "completed" });

    expect(progress).toHaveBeenCalledWith(
      { entityId: goal.id, lessonId: lesson.id, status: "completed", step: "firstLessonReady" },
      { cache: "cold" },
    );

    const firstLessonEvents = getStreamedEvents().filter(
      ({ step }) => step === "writeFirstLesson" || step === "firstLessonReady",
    );

    expect(firstLessonEvents).toStrictEqual([
      {
        entityId: goal.id,
        lessonId: lesson.id,
        lessonMinutes: lesson.estimatedMinutes,
        lessonTitle: lesson.title,
        status: "started",
        step: "writeFirstLesson",
      },
      { entityId: goal.id, lessonId: lesson.id, status: "completed", step: "firstLessonReady" },
    ]);
  });

  it.each([
    { cache: "cold", contentStatus: "pending", status: "start" },
    { cache: "cold", contentStatus: "running", status: "generating" },
    { cache: "warm", contentStatus: "completed", status: "ready" },
  ] as const)(
    "classifies an old $contentStatus lesson as $cache when requested",
    async ({ cache, contentStatus, status }) => {
      const { goal } = await newGoal();

      const lesson = await libraryLessonFixture({
        contentRunId: "active-lesson-run",
        contentStatus,
        createdAt: new Date("2026-11-01"),
      });

      vi.mocked(getRun).mockReturnValue({
        exists: Promise.resolve(true),
        status: Promise.resolve("running"),
      } as never);

      await expect(
        openingSteps.requestOpeningLessonStep({ goalId: goal.id, lessonId: lesson.id }),
      ).resolves.toMatchObject({ cache, status });
    },
  );

  it("finishes outlining the opening's course after lesson 1 is ready", async () => {
    const { goal } = await newGoal();
    const { promise: held, resolve: release } = Promise.withResolvers<null>();

    const outlines: Promise<unknown>[] = [];
    let outlining = false;

    vi.mocked(findTeachingChapters).mockImplementation(async ({ skills }) =>
      taskResult(skills.map(({ key }) => ({ after: 1, chapter: null, key }))),
    );

    vi.mocked(generateCourseOutline).mockImplementation(async () => {
      outlining = true;
      await held;
      return taskResult(recordedOutline);
    });

    getStartMock().mockImplementation(async (workflow, args) => {
      if (workflow === courseOutlineWorkflow) {
        const run = courseOutlineWorkflow(
          ...(args as [Parameters<typeof courseOutlineWorkflow>[0]]),
        );

        outlines.push(run);
        return { returnValue: run, runId: "course-outline-run" } as never;
      }

      const [input] = args as [{ lessonId?: string }];

      return {
        returnValue: Promise.resolve(
          workflow === lessonContentWorkflow ? { lessonId: input.lessonId, status: "ready" } : null,
        ),
        runId: "started-run",
      } as never;
    });

    const run = goalContentWorkflow({ goalId: goal.id });

    try {
      await vi.waitFor(
        () => {
          expect(outlining).toBe(true);
          expect(getStreamedEvents().map(({ step }) => step)).toContain("firstLessonReady");
        },
        { timeout: 5000 },
      );
    } finally {
      await db
        .update(tables.goals)
        .set({
          details: {
            answered: [
              "purpose",
              "level",
              "role",
              "followUps",
              "targetDate",
              "buddy",
              "placement",
              "schedule",
            ],
            level: "basic",
            placementDeclined: true,
            purpose: "overview",
          },
        })
        .where(eq(tables.goals.id, goal.id));

      release(null);
      await run;
      await Promise.all(outlines);
    }

    const chapterCount = await db.$count(
      tables.courseChapters,
      matching.courseChapters({ course: { title: foundRow(opening.graph.courses).title } }),
    );

    expect(chapterCount).toBeGreaterThan(1);

    const items = await db.query.planItems.findMany({
      where: { kind: "lesson", plan: { goalId: goal.id } },
    });

    expect(items.filter(({ lessonId }) => lessonId !== null).length).toBeGreaterThan(
      opening.chapter.lessons.length,
    );
  });

  it("saves the opening chapter before starting the graph", async () => {
    const { goal } = await newGoal();
    const { promise: held, resolve: release } = Promise.withResolvers<null>();

    const save = openingSteps.saveOpeningChapterStep;
    let saving = false;

    vi.spyOn(openingSteps, "saveOpeningChapterStep").mockImplementation(async (input) => {
      saving = true;
      await held;
      return save(input);
    });

    const run = goalContentWorkflow({ goalId: goal.id });

    try {
      await vi.waitFor(() => expect(saving).toBe(true));

      expect(generateWholeSkillGraph).not.toHaveBeenCalled();
    } finally {
      release(null);
      await run;
    }
  });

  it("opens the lesson an earlier run picked and writes the graph from its skill again", async () => {
    const { goal } = await newGoal();
    const token = crypto.randomUUID().slice(0, 8);

    const [course, chapter, skill] = await Promise.all([
      courseFixture({ title: `Immunology ${token}` }),
      libraryChapterFixture({ outlineStatus: "completed" }),
      skillFixture({ level: "overview", name: `Identify pathogens ${token}` }),
    ]);

    const picked = await libraryLessonFixture({
      homeChapterId: chapter.id,
      title: `Picked ${token}`,
    });

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, level: "overview" }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
    ]);

    // An earlier run saved the opening and stopped before its lesson's run started.
    await openingSteps.saveGoalOpeningStep({
      goalId: goal.id,
      lessonId: picked.id,
      opening: {
        course: { countrySpecific: false, id: course.id, key: "immunology", title: course.title },
        skill: {
          area: "Immunology",
          description: skill.description,
          estimatedLessons: 1,
          id: skill.id,
          key: "identify-pathogens",
          level: "overview",
          name: skill.name,
        },
      },
      scope: { country: null, ownerId: null },
    });

    await goalContentWorkflow({ goalId: goal.id });

    expect(generateGoalOpening).not.toHaveBeenCalled();
    expect(openingLessonStarts().map((input) => input.lessonId)).toStrictEqual([picked.id]);

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].firstSkill).toMatchObject({
      course: { title: course.title },
      name: skill.name,
    });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ openingLessonId: picked.id });
  });

  it("replaces an opening an earlier run picked for another country", async () => {
    const { goal } = await newGoal();
    const token = crypto.randomUUID().slice(0, 8);

    const [course, chapter, skill] = await Promise.all([
      courseFixture({ country: "DE", title: `German taxes ${token}` }),
      libraryChapterFixture({ outlineStatus: "completed" }),
      skillFixture({ level: "overview", name: `File a German return ${token}` }),
    ]);

    const picked = await libraryLessonFixture({ homeChapterId: chapter.id });

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, level: "overview" }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
    ]);

    // The first run saved Germany's opening and failed before its graph; then the country changed.
    await openingSteps.saveGoalOpeningStep({
      goalId: goal.id,
      lessonId: picked.id,
      opening: {
        course: { countrySpecific: true, id: course.id, key: "taxes", title: course.title },
        skill: {
          area: "Taxes",
          description: skill.description,
          estimatedLessons: 1,
          id: skill.id,
          key: "file-a-return",
          level: "overview",
          name: skill.name,
        },
      },
      scope: { country: "DE", ownerId: null },
    });

    await db.update(tables.goals).set({ contentCountry: "PT" }).where(eq(tables.goals.id, goal.id));

    await goalContentWorkflow({ goalId: goal.id });

    expect(generateGoalOpening).toHaveBeenCalledOnce();

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].firstSkill).toMatchObject({
      name: opening.skill.name,
    });

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    expect(saved.openingLessonId).not.toBe(picked.id);

    expect(openingLessonStarts().map((input) => input.lessonId)).toStrictEqual([
      saved.openingLessonId,
    ]);
  });

  it("plans the first lesson as before when the opening fails for good", async () => {
    const { goal } = await newGoal();
    vi.mocked(generateGoalOpening).mockRejectedValue(new Error("Provider unavailable"));

    await goalContentWorkflow({ goalId: goal.id });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ openingLessonId: null });

    expect(openingLessonStarts()).toStrictEqual([]);
    expect(getStreamedEvents().some(({ step }) => step === "writeFirstLesson")).toBe(false);

    expect(trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Generation Failed",
        properties: { content_kind: "curriculum", model: null, task: "goal-opening" },
      }),
    );

    await expect(
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ buildFailedAt: null });
  });

  it("reports once when reading the saved opening fails, and plans the first lesson as before", async () => {
    const sent = recordFailureReports();
    const { goal } = await newGoal();
    const failure = new Error("Database unavailable");
    vi.spyOn(openingSteps, "readSavedGoalOpeningStep").mockRejectedValueOnce(failure);

    await goalContentWorkflow({ goalId: goal.id });

    expect(reportsOf(sent, "Preparing a goal's opening failed")).toMatchObject([
      { error: failure },
    ]);

    expect(openingLessonStarts()).toStrictEqual([]);
  });

  it("reports a first lesson whose ready message couldn't be published", async () => {
    const sent = recordFailureReports();
    const { goal } = await newGoal();
    const failure = failPublishing("firstLessonReady");

    await goalContentWorkflow({ goalId: goal.id });

    expect(openingLessonStarts()).toHaveLength(1);

    expect(reportsOf(sent, "Telling a learner their first lesson is ready failed")).toMatchObject([
      { error: failure },
    ]);
  });

  it("leaves a first lesson whose run failed to that run's own report", async () => {
    const sent = recordFailureReports();
    const { goal } = await newGoal();

    getStartMock().mockImplementation(async (workflow, args) => {
      const [input] = args as [{ lessonId?: string; planGoalId?: string; wait?: string }];
      const isOpening = input.wait === "learner" && !input.planGoalId;
      const failed = new WorkflowRunFailedError("lesson-run", new Error("No model answered"));

      return {
        returnValue:
          workflow === lessonContentWorkflow && isOpening
            ? Promise.reject(failed)
            : Promise.resolve({ lessonId: input.lessonId, status: "ready" }),
        runId: "started-run",
      } as never;
    });

    await goalContentWorkflow({ goalId: goal.id });

    expect(openingLessonStarts()).toHaveLength(1);
    expect(getStreamedEvents().some(({ step }) => step === "firstLessonReady")).toBe(false);

    expect(reportsOf(sent, "Telling a learner their first lesson is ready failed")).toStrictEqual(
      [],
    );
  });

  it("opens a subject other learners started on its band's first chapter, with that chapter's skill", async () => {
    const token = crypto.randomUUID().slice(0, 8);

    const [user, course, first, later, firstSkill, pickedSkill] = await Promise.all([
      userFixture(),
      courseFixture({ title: `Python ${token}` }),
      libraryChapterFixture({ outlineStatus: "completed" }),
      libraryChapterFixture({ outlineStatus: "completed" }),
      skillFixture({ name: `Run Python code ${token}` }),
      skillFixture({ name: `Use numeric values ${token}` }),
    ]);

    const [firstLesson, laterLesson] = await Promise.all([
      libraryLessonFixture({ homeChapterId: first.id }),
      libraryLessonFixture({ homeChapterId: later.id }),
    ]);

    await Promise.all([
      courseChapterFixture({
        area: "Basics",
        chapterId: first.id,
        courseId: course.id,
        position: 0,
      }),
      courseChapterFixture({ chapterId: later.id, courseId: course.id, position: 1 }),
      chapterSkillFixture({ chapterId: first.id, skillId: firstSkill.id }),
      chapterSkillFixture({ chapterId: later.id, skillId: pickedSkill.id }),
      chapterLessonFixture({ chapterId: first.id, lessonId: firstLesson.id, position: 0 }),
      chapterLessonFixture({ chapterId: later.id, lessonId: laterLesson.id, position: 0 }),
    ]);

    const picked = {
      course: { countrySpecific: false, id: course.id, key: "python", title: course.title },
      skill: {
        area: "Values",
        description: pickedSkill.description,
        estimatedLessons: 4,
        id: pickedSkill.id,
        key: "numeric-values",
        level: "beginner" as const,
        name: pickedSkill.name,
      },
    };

    await expect(
      openingSteps.findOpeningStartStep({ opening: picked, startsSubject: true, userId: user.id }),
    ).resolves.toStrictEqual({
      lessonId: firstLesson.id,
      opening: {
        course: picked.course,
        skill: {
          area: "Basics",
          description: firstSkill.description,
          estimatedLessons: 1,
          id: firstSkill.id,
          key: `run-python-code-${token}`,
          level: "beginner",
          name: firstSkill.name,
        },
      },
    });

    // A narrow ask keeps its own skill's lesson.
    await expect(
      openingSteps.findOpeningStartStep({ opening: picked, startsSubject: false, userId: user.id }),
    ).resolves.toStrictEqual({ lessonId: laterLesson.id, opening: picked });
  });

  it("doesn't open a narrow ask on another skill's lesson when the opening's chapter is one the course has", async () => {
    const token = crypto.randomUUID().slice(0, 8);
    const title = `Cellular respiration ${token}`;

    const [user, course, other, skill] = await Promise.all([
      userFixture(),
      courseFixture({ title: `Cell biology ${token}` }),
      skillFixture({ name: `Glycolysis ${token}` }),
      skillFixture({ name: `Krebs cycle ${token}` }),
    ]);

    const chapter = await libraryChapterFixture({
      identityKey: buildChapterIdentityKey({
        courseId: course.id,
        level: "beginner",
        targetLanguage: null,
        title,
      }),
      outlineStatus: "completed",
      title,
    });

    const lesson = await libraryLessonFixture({ homeChapterId: chapter.id });

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: other.id }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
    ]);

    const saved = await openingSteps.saveOpeningChapterStep({
      chapter: { ...opening.chapter, title },
      opening: {
        course: { countrySpecific: false, id: course.id, key: "cell-biology", title: course.title },
        skill: {
          area: "Biology",
          description: skill.description,
          estimatedLessons: 2,
          id: skill.id,
          key: opening.skill.key,
          level: "beginner",
          name: skill.name,
        },
      },
      provenance: taskResult(opening).provenance,
      scope: {
        generalGoal: null,
        language: "en",
        ownerId: null,
        targetLanguage: null,
        teamId: null,
      },
      startsSubject: false,
      userId: user.id,
      workflowRunId: `opening-run-${token}`,
    });

    await expect(
      db.$count(
        tables.chapterSkills,
        matching.chapterSkills({ chapterId: chapter.id, skillId: skill.id }),
      ),
    ).resolves.toBe(1);

    expect(saved.value).toBeNull();
  });

  it("leaves a busy course to the plan without waiting on the opening", async () => {
    const { goal } = await newGoal();
    const claim = outlineSteps.claimCourseOutlineStep;

    vi.spyOn(outlineSteps, "claimCourseOutlineStep")
      .mockResolvedValueOnce({ tags: [], value: "running" })
      .mockImplementation(claim);

    await goalContentWorkflow({ goalId: goal.id });

    expect(sleep).not.toHaveBeenCalledWith("15s");
    expect(openingLessonStarts()).toHaveLength(0);

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ openingLessonId: null });

    expect(vi.mocked(generateWholeSkillGraph).mock.calls[0]?.[0].firstSkill).toBeNull();
  });

  it("starts a language on the pair's first lesson, in this learner's plan and not in the graph others share", async () => {
    mockLanguageGraph();

    const { chapters, course } = await openingCourseFixture({
      format: "language",
      language: "pt",
      targetLanguage: "ia",
      title: "Interlíngua",
    });

    const [chapter] = chapters;
    const lessonId = chapter?.lessons[0]?.id;

    const ask = {
      kind: "language",
      language: "pt",
      planRevealedAt: null,
      prompt: `Quero aprender interlíngua ${crypto.randomUUID().slice(0, 8)}`,
      targetLanguage: "ia",
    } as const;

    const beginner = await newGoal({ ...ask, details: { level: "none" } });
    await goalContentWorkflow({ goalId: beginner.goal.id });

    const advanced = await newGoal({ ...ask, details: { level: "advanced" } });
    await goalContentWorkflow({ goalId: advanced.goal.id });

    const [skillIds, sharedSkillIds, goal, first] = await Promise.all([
      readSkillIds(beginner.goal.id),
      readSkillIds(advanced.goal.id),
      db.query.goals.findFirst({ where: { id: beginner.goal.id } }).then(foundRow),
      db.query.planItems.findFirst({
        orderBy: { position: "asc" },
        where: { kind: "lesson", plan: { goalId: beginner.goal.id } },
      }),
    ]);

    // Only the advanced learner's band has no chapter in the Library to start in.
    expect(generateGoalOpening).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ courseLevel: "advanced", goalKind: "language" }),
    );

    expect(generateWholeSkillGraph).toHaveBeenCalledOnce();
    expect(goal.openingLessonId).toBe(lessonId);
    expect(first?.lessonId).toBe(lessonId);
    expect(skillIds).toStrictEqual([chapter?.skill.id, ...sharedSkillIds]);
    expect(sharedSkillIds).not.toContain(chapter?.skill.id);
    expect(goal.primaryCourseId).toBe(course.id);

    expect(getStreamedEvents()).toContainEqual({
      entityId: beginner.goal.id,
      lessonId,
      status: "completed",
      step: "firstLessonReady",
    });
  });

  it("writes a language's opening while its graph is written when the Library has no band to start in, after a run that holds its course", async () => {
    const claim = outlineSteps.claimCourseOutlineStep;

    vi.spyOn(outlineSteps, "claimCourseOutlineStep")
      .mockResolvedValueOnce({ tags: [], value: "running" })
      .mockImplementation(claim);

    const { goal } = await newGoal({
      details: { answered: ["reason", "level"], level: "basic" },
      kind: "language",
      language: "pt",
      planRevealedAt: null,
      prompt: `Quero aprender suaíli ${crypto.randomUUID().slice(0, 8)}`,
      targetLanguage: "sw",
    });

    mockLanguageGraph();

    const [first] = opening.graph.skills;

    if (!first) {
      throw new Error("The opening has a skill.");
    }

    vi.mocked(generateGoalOpening).mockResolvedValue(
      taskResult({
        ...opening,
        graph: { ...opening.graph, skills: [{ ...first, level: "beginner" }] },
        skill: { ...opening.skill, level: "beginner" },
      }),
    );

    await goalContentWorkflow({ goalId: goal.id });

    expect(generateGoalOpening).toHaveBeenCalledWith(
      expect.objectContaining({
        courseLevel: "beginner",
        goalKind: "language",
        targetLanguage: "sw",
      }),
    );

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
    const [firstTitle] = opening.chapter.lessons.map((lesson) => lesson.title);

    const lesson = foundRow(
      await db.query.lessons.findFirst({ where: { title: foundRow(firstTitle) } }),
    );

    const [firstSkillId] = await readSkillIds(goal.id);

    expect(saved.openingLessonId).toBe(lesson.id);
    expect(lesson.targetLanguage).toBe("sw");
    expect(firstSkillId).toBe(goalOpeningSkillSchema.parse(saved.openingSkill).skill.id);
    expect(openingLessonStarts().map((input) => input.lessonId)).toStrictEqual([lesson.id]);

    expect(getStreamedEvents()).toContainEqual({
      entityId: goal.id,
      lessonId: lesson.id,
      status: "completed",
      step: "firstLessonReady",
    });
  });

  it("writes no opening beside a language band the learner already started in the Library", async () => {
    const { goal, user } = await newGoal({
      details: { answered: ["level"], level: "basic" },
      kind: "language",
      language: "pt",
      planRevealedAt: null,
      prompt: `Quero aprender irlandês ${crypto.randomUUID().slice(0, 8)}`,
      targetLanguage: "ga",
    });

    mockLanguageGraph();

    const { chapters } = await openingCourseFixture({
      format: "language",
      language: "pt",
      targetLanguage: "ga",
      title: "Irlandês",
    });

    await Promise.all(
      (chapters[0]?.lessons ?? []).map((lesson) =>
        learningEventFixture({ contentIds: { lessonId: lesson.id }, userId: user.id }),
      ),
    );

    await goalContentWorkflow({ goalId: goal.id });

    expect(generateGoalOpening).not.toHaveBeenCalled();
  });

  it("opens a language in the band the learner answers once the goal has started", async () => {
    const { goal } = await newGoal({
      details: { answered: [], onboardingId: crypto.randomUUID() },
      kind: "language",
      language: "pt",
      planRevealedAt: null,
      prompt: `Quero aprender islandês ${crypto.randomUUID().slice(0, 8)}`,
      targetLanguage: "is",
    });

    mockLanguageGraph();

    vi.mocked(sleep).mockImplementationOnce(async () => {
      await db
        .update(tables.goals)
        .set({
          details: { answered: ["level"], level: "advanced", onboardingId: crypto.randomUUID() },
        })
        .where(eq(tables.goals.id, goal.id));
    });

    await goalContentWorkflow({ goalId: goal.id });

    expect(generateGoalOpening).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ courseLevel: "advanced", goalKind: "language" }),
    );
  });

  it("leaves a language to its plan when the learner hasn't answered their level by the end of the wait", async () => {
    const { goal } = await newGoal({
      details: { answered: [], onboardingId: crypto.randomUUID() },
      kind: "language",
      language: "pt",
      planRevealedAt: null,
      prompt: `Quero aprender islandês ${crypto.randomUUID().slice(0, 8)}`,
      targetLanguage: "is",
    });

    mockLanguageGraph();
    await goalContentWorkflow({ goalId: goal.id });

    expect(generateGoalOpening).not.toHaveBeenCalled();
  });

  it("reports readiness without waiting for other learners' replans", async () => {
    const { goal } = await newGoal();
    const other = await userFixture();
    const otherGoal = await goalFixture({ userId: other.id });
    const { promise: held, resolve: release } = Promise.withResolvers<null>();

    let otherReplanStarted = false;

    const request = openingSteps.requestOpeningLessonStep;

    vi.spyOn(openingSteps, "requestOpeningLessonStep").mockImplementation(async (input) => {
      const skill = foundRow(
        await db.query.skills.findFirst({ where: { name: opening.skill.name } }),
      );

      const plan = foundRow(
        await db.insert(tables.plans).values({ goalId: otherGoal.id }).returning(),
      );

      await db
        .insert(tables.planItems)
        .values({
          kind: "lesson",
          planId: plan.id,
          position: 0,
          skillId: skill.id,
          stageId: 1,
          status: "todo",
          titleSnapshot: skill.name,
        });

      return request(input);
    });

    const replan = outlineSteps.replanWaitingGoalStep;

    vi.spyOn(outlineSteps, "replanWaitingGoalStep").mockImplementation(async (goalId) => {
      if (goalId === otherGoal.id) {
        otherReplanStarted = true;
        await held;
      }

      return replan(goalId);
    });

    const run = goalContentWorkflow({ goalId: goal.id });

    try {
      await vi.waitFor(
        () => {
          expect(getStreamedEvents().map(({ step }) => step)).toContain("firstLessonReady");
        },
        { timeout: 5000 },
      );

      expect(otherReplanStarted).toBe(false);
    } finally {
      release(null);
      await run;
    }
  });
});
