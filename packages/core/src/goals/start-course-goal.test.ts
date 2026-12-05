import { randomUUID } from "node:crypto";
import { type CourseLevel, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useIsolatedBudgetDay } from "../_test-utils/isolated-budget-day";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { claimCourseCertificate } from "../certificates/claim-course-certificate";
import { loadGoalCurriculumInputs } from "../library/curriculum/goal-curriculum-inputs";
import { setUpPlanInSteps } from "../plans/_test-utils/set-up-plan";
import { listPlanSetupTasks } from "../plans/plan-setup";
import { parsePlanGraph } from "../plans/planner/plan-state";
import { getOnboarding } from "../view-models/onboarding/get-onboarding";
import { startCourseWithPlan } from "./_test-utils/start-course-with-plan";
import { isResearchedCourseStart } from "./goal-research";
import { prepareCourseGoalPlan } from "./prepare-course-goal-plan";
import { findCourseGoalStart, startCourseGoal } from "./start-course-goal";

/** Before other tests' learning events, so their pace never changes these plans. */
const NOW = new Date("2020-09-28T12:00:00Z");

type ChapterSpec = { level: CourseLevel; lessons: string[][]; tags?: string[]; title: string };

async function createChapter({
  courseId,
  position,
  skills,
  spec,
}: {
  courseId: string;
  position: number;
  skills: Map<string, string>;
  spec: ChapterSpec;
}) {
  const chapter = await libraryChapterFixture({ level: spec.level, title: spec.title });

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId, level: spec.level, position }),
    ...(spec.tags ?? []).map((name) =>
      prisma.chapterSkill.create({
        data: { chapterId: chapter.id, skillId: skills.get(name) ?? "" },
      }),
    ),
    ...spec.lessons.map(async (names, index) => {
      const lesson = await libraryLessonFixture({
        estimatedMinutes: 3,
        level: spec.level,
        title: names.length > 0 ? `Lesson on ${names.join(" and ")}` : `Challenge: ${spec.title}`,
      });

      await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: index });

      await Promise.all(
        names.map((name) =>
          lessonSkillFixture({ lessonId: lesson.id, skillId: skills.get(name) ?? "" }),
        ),
      );
    }),
  ]);

  return chapter;
}

const PARTIAL_ROBOTICS_OUTLINE: ChapterSpec[] = [
  {
    lessons: [["Sensors"], ["Motors"], []],
    level: "overview",
    tags: ["Build a robot"],
    title: "What robots are made of",
  },
  { lessons: [["Control loops"], ["Feedback"]], level: "overview", title: "How robots decide" },
  { lessons: [["Kinematics"]], level: "beginner", title: "Moving an arm" },
];

const ROBOTICS_OUTLINE: ChapterSpec[] = [
  ...PARTIAL_ROBOTICS_OUTLINE,
  { lessons: [["Path planning"]], level: "intermediate", title: "Planning a route" },
  { lessons: [["Robot learning"]], level: "advanced", title: "Robots that learn" },
];

function publicCourse(attrs: Parameters<typeof courseFixture>[0] = {}) {
  return courseFixture({ isPublished: true, title: "Robotics", visibility: "public", ...attrs });
}

async function outlinedCourse(
  attrs: Parameters<typeof courseFixture>[0] = {},
  specs: ChapterSpec[] = ROBOTICS_OUTLINE,
) {
  const course = await publicCourse(attrs);

  const names = [
    "Sensors",
    "Motors",
    "Build a robot",
    "Control loops",
    "Feedback",
    "Kinematics",
    "Path planning",
    "Robot learning",
  ];

  const created = await Promise.all(names.map((name) => skillFixture({ name })));
  const skills = new Map(created.map((skill) => [skill.name, skill.id]));

  const chapters = await Promise.all(
    specs.map((spec, index) =>
      createChapter({
        courseId: course.id,
        position: specs.slice(0, index).filter((other) => other.level === spec.level).length,
        skills,
        spec,
      }),
    ),
  );

  return { chapters, course, skills };
}

async function readPlan(goalId: string) {
  const plan = await prisma.plan.findUniqueOrThrow({
    include: { items: { include: { lesson: true }, orderBy: { position: "asc" } } },
    where: { goalId },
  });

  const graph = parsePlanGraph(plan.graph);

  return {
    lessons: plan.items.flatMap((item) => (item.lesson ? [item.lesson.title] : [])),
    phases: graph.phases.map((phase) => phase.name),
    skills: graph.skills.map((skill) => skill.name),
  };
}

describe(startCourseGoal, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([{}, { language: "en-US" }])("keeps the course with input %j", async (input) => {
    const [course, user] = await Promise.all([publicCourse(), userFixture()]);
    mockSession(user.id);

    await expect(startCourseGoal({ courseId: course.id, input })).resolves.toMatchObject({
      goal: { language: "en", primaryCourseId: course.id },
      status: "created",
    });
  });

  it("starts the listed edition with the chosen level and drops the source chapter", async () => {
    const [family, brand, user] = await Promise.all([
      prisma.courseFamily.create({ data: {} }),
      organizationFixture({ kind: "brand" }),
      userFixture(),
    ]);

    const [source, edition] = await Promise.all([
      publicCourse({ familyId: family.id, organizationId: brand.id, title: "Economics" }),
      publicCourse({
        country: "CA",
        familyId: family.id,
        language: "pt-BR",
        organizationId: brand.id,
        title: "Economia",
      }),
    ]);

    mockSession(user.id);

    const request = {
      courseId: source.id,
      input: { chapterId: randomUUID(), language: "pt", level: "basic" as const },
    };

    const result = await startCourseGoal(request);

    expect(result).toMatchObject({
      goal: {
        details: { courseStart: { chapterId: null }, level: "basic" },
        displayName: edition.title,
        primaryCourseId: edition.id,
        prompt: edition.title,
        title: edition.title,
      },
      status: "created",
    });

    if (result.status !== "created") {
      throw new Error("Expected an edition goal");
    }

    await expect(loadGoalCurriculumInputs(result.goal.id)).resolves.toMatchObject({
      goal: { contentCountry: edition.country },
      startedCourse: { id: edition.id },
    });

    await expect(startCourseGoal(request)).resolves.toMatchObject({
      goal: { id: result.goal.id },
      status: "existing",
    });
  });

  it.each([
    { country: "US", title: "US Law" },
    { country: null, title: "Robotics" },
  ])(
    "keeps the source country ($country) when starting without an edition",
    async (courseInput) => {
      const [course, user] = await Promise.all([publicCourse(courseInput), userFixture()]);
      await learningProfileFixture({ homeCountry: "BR", userId: user.id });
      mockSession(user.id);

      const result = await startCourseGoal({ courseId: course.id, input: { language: "pt" } });

      expect(result).toMatchObject({
        goal: { language: "pt", primaryCourseId: null },
        status: "created",
      });

      const goalId = result.status === "created" ? result.goal.id : "";

      await expect(prisma.goal.findUniqueOrThrow({ where: { id: goalId } })).resolves.toMatchObject(
        { contentCountry: course.country },
      );

      await expect(loadGoalCurriculumInputs(goalId)).resolves.toMatchObject({
        goal: { contentCountry: course.country },
        startedCourse: null,
      });
    },
  );

  it("starts one unpinned goal in the learner's language across concurrent requests", async () => {
    const [course, user] = await Promise.all([publicCourse(), userFixture()]);
    mockSession(user.id);

    const request = {
      courseId: course.id,
      input: { chapterId: randomUUID(), dailyMinutes: 25, language: "pt", level: "basic" as const },
    };

    const results = await Promise.all([startCourseGoal(request), startCourseGoal(request)]);
    const created = results.find((result) => result.status === "created");
    const existing = results.find((result) => result.status === "existing");

    expect(created).toMatchObject({
      goal: {
        dailyMinutes: 25,
        details: { courseStart: { chapterId: null }, level: "basic" },
        language: "pt",
        primaryCourseId: null,
      },
    });

    expect(existing?.goal.id).toBe(created?.goal.id);
    expect(created).toBeDefined();

    if (!created) {
      return;
    }

    const resolved = await publicCourse({ language: "pt" });

    await prisma.goal.update({
      data: { primaryCourseId: resolved.id },
      where: { id: created.goal.id },
    });

    await expect(loadGoalCurriculumInputs(created.goal.id)).resolves.toMatchObject({
      startedCourse: null,
    });

    await expect(startCourseGoal(request)).resolves.toMatchObject({
      goal: { id: created.goal.id },
      status: "existing",
    });
  });

  it("makes the course the learner's goal with its plan built from the course, in its order", async () => {
    const [{ course }, user] = await Promise.all([outlinedCourse(), userFixture()]);
    mockSession(user.id);

    const result = await startCourseWithPlan({ courseId: course.id, input: { timeZone: "UTC" } });

    expect(result).toMatchObject({
      goal: {
        dailyMinutes: 15,
        details: { courseStart: { chapterId: null } },
        isActive: true,
        kind: "learn",
        plan: { phaseCount: 4, ready: true },
        primaryCourseId: course.id,
        prompt: "Robotics",
        title: "Robotics",
      },
      status: "created",
    });

    const goalId = result.status === "created" ? result.goal.id : "";

    await expect(readPlan(goalId)).resolves.toStrictEqual({
      lessons: [
        "Lesson on Sensors",
        "Lesson on Motors",
        "Challenge: What robots are made of",
        "Lesson on Control loops",
        "Lesson on Feedback",
        "Lesson on Kinematics",
        "Lesson on Path planning",
        "Lesson on Robot learning",
      ],
      phases: ["Overview", "Beginner", "Intermediate", "Advanced"],
      skills: [
        "Sensors",
        "Motors",
        "Build a robot",
        "Control loops",
        "Feedback",
        "Kinematics",
        "Path planning",
        "Robot learning",
      ],
    });
  });

  it("takes the level the start page asked, so onboarding goes on without asking it again", async () => {
    const [{ course }, user] = await Promise.all([outlinedCourse(), userFixture()]);
    mockSession(user.id);

    const known = await startCourseGoal({ courseId: course.id, input: { level: "basic" } });

    expect(known).toMatchObject({
      goal: { details: { answered: ["level"], courseStart: { chapterId: null }, level: "basic" } },
      status: "created",
    });

    const goalId = known.status === "created" ? known.goal.id : "";

    await expect(prisma.planItem.count({ where: { plan: { goalId } } })).resolves.toBe(0);

    await prepareCourseGoalPlan({ goalId });
    const onboarding = await getOnboarding({ goalId });

    const steps = onboarding.status === "ready" ? onboarding.onboarding.steps : [];

    expect(steps).not.toContain("level");
    expect(steps).not.toContain("placement");

    await expect(listPlanSetupTasks(goalId)).resolves.toStrictEqual(["placement", "routine"]);

    await setUpPlanInSteps(goalId);

    await expect(listPlanSetupTasks(goalId)).resolves.toStrictEqual([]);
  });

  it("takes a quick test as the level's answer, leaving the level to placement", async () => {
    const [course, user] = await Promise.all([publicCourse(), userFixture()]);
    mockSession(user.id);

    const result = await startCourseWithPlan({ courseId: course.id, input: { level: null } });
    const goal = result.status === "created" ? result.goal : null;

    expect(goal?.details).toMatchObject({ answered: ["level"], placementRequested: true });
    expect(goal?.details).not.toHaveProperty("level");
  });

  it("keeps shared-skill lessons in their published chapters and levels", async () => {
    const [{ course }, user] = await Promise.all([
      outlinedCourse({}, [
        ...ROBOTICS_OUTLINE.slice(0, 2),
        { lessons: [["Kinematics", "Motors"]], level: "beginner", title: "Moving an arm" },
        ...ROBOTICS_OUTLINE.slice(3),
      ]),
      userFixture(),
    ]);

    mockSession(user.id);

    const result = await startCourseWithPlan({ courseId: course.id, input: {} });
    const plan = await readPlan(result.status === "created" ? result.goal.id : "");

    expect(plan.lessons).toStrictEqual([
      "Lesson on Sensors",
      "Lesson on Motors",
      "Challenge: What robots are made of",
      "Lesson on Control loops",
      "Lesson on Feedback",
      "Lesson on Kinematics and Motors",
      "Lesson on Path planning",
      "Lesson on Robot learning",
    ]);
  });

  it.each<[string, ChapterSpec]>([
    [
      "a chapter whose skill an earlier one teaches",
      { lessons: [["Motors"]], level: "beginner", title: "Gripping" },
    ],
    [
      "a chapter whose lessons aren't written yet",
      { lessons: [], level: "beginner", title: "Gripping" },
    ],
  ])("certifies every level of a whole course plan, even beside %s", async (_label, gripping) => {
    const [{ chapters, course }, user] = await Promise.all([
      outlinedCourse({}, [...ROBOTICS_OUTLINE.slice(0, 3), gripping, ...ROBOTICS_OUTLINE.slice(3)]),
      userFixture(),
    ]);

    mockSession(user.id);

    const result = await startCourseWithPlan({
      courseId: course.id,
      input: { chapterId: chapters[0]?.id ?? "" },
    });

    const goalId = result.status === "created" ? result.goal.id : "";

    await prisma.planItem.updateMany({
      data: { completedAt: new Date(), status: "done" },
      where: { plan: { goalId } },
    });

    const claimed = await claimCourseCertificate(goalId);

    expect(
      claimed.status === "ready" ? claimed.certificates.map((row) => row.courseLevel) : claimed,
    ).toStrictEqual(["overview", "beginner", "intermediate", "advanced"]);
  });

  it("starts the plan at a chapter, leaving the chapters before it out", async () => {
    const [{ chapters, course }, user] = await Promise.all([
      outlinedCourse({}, PARTIAL_ROBOTICS_OUTLINE),
      userFixture(),
    ]);

    const decisions = chapters[1]?.id ?? "";
    mockSession(user.id);

    const result = await startCourseWithPlan({
      courseId: course.id,
      input: { chapterId: decisions, dailyMinutes: 30 },
    });

    expect(result).toMatchObject({
      goal: {
        dailyMinutes: 30,
        details: { courseStart: { chapterId: decisions, dailyMinutes: 30 } },
      },
      status: "created",
    });

    const goalId = result.status === "created" ? result.goal.id : "";

    await expect(getOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: { examDays: null, recommendedMinutes: 30 },
    });

    const plan = await readPlan(goalId);

    expect(plan.phases).toStrictEqual(["Overview", "Beginner"]);
    expect(plan.skills).toStrictEqual(["Control loops", "Feedback", "Kinematics"]);

    expect(plan.lessons).toStrictEqual([
      "Lesson on Control loops",
      "Lesson on Feedback",
      "Lesson on Kinematics",
    ]);
  });

  it("gives a learner back their goal on the course instead of a second one", async () => {
    const [{ course }, user] = await Promise.all([outlinedCourse(), userFixture()]);
    mockSession(user.id);

    const first = await startCourseWithPlan({ courseId: course.id, input: {} });
    const again = await startCourseWithPlan({ courseId: course.id, input: {} });

    expect(again).toMatchObject({
      goal: { id: first.status === "created" ? first.goal.id : "" },
      inOnboarding: true,
      status: "existing",
    });

    await expect(prisma.goal.count({ where: { userId: user.id } })).resolves.toBe(1);
  });

  it.each([
    ["a subject course the exam reuses", "core", false],
    ["the exam's own course", "exam", true],
  ] as const)(
    "gives an exam goal back from its primary course only when that's the exam's own: %s",
    async (_label, format, givenBack) => {
      const [course, user, blueprint] = await Promise.all([
        publicCourse({ format }),
        userFixture(),
        examBlueprintFixture(),
      ]);

      const exam = await goalFixture({
        examBlueprintId: blueprint.id,
        kind: "exam",
        primaryCourseId: course.id,
        userId: user.id,
      });

      mockSession(user.id);

      const found = await findCourseGoalStart(course.id);

      expect(found?.goalId ?? null).toBe(givenBack ? exam.id : null);

      const started = await startCourseGoal({ courseId: course.id, input: {} });

      expect(started).toMatchObject(
        givenBack
          ? { goal: { id: exam.id }, status: "existing" }
          : { goal: { kind: "learn", primaryCourseId: course.id }, status: "created" },
      );
    },
  );

  it("finds the learner's own goal on the course for its start page, and nobody else's", async () => {
    const [{ course }, user, other] = await Promise.all([
      outlinedCourse(),
      userFixture(),
      userFixture(),
    ]);

    mockSession(user.id);

    await expect(findCourseGoalStart(course.id)).resolves.toBeNull();

    const started = await startCourseWithPlan({ courseId: course.id, input: { level: "basic" } });

    await expect(findCourseGoalStart(course.id)).resolves.toStrictEqual({
      goalId: started.status === "created" ? started.goal.id : "",
      inOnboarding: true,
      isActive: true,
    });

    mockSession(other.id);

    await expect(findCourseGoalStart(course.id)).resolves.toBeNull();
  });

  it("says a learner's goal on the course is past onboarding once only the plan is left", async () => {
    const [course, user] = await Promise.all([publicCourse(), userFixture()]);
    mockSession(user.id);

    const goal = await goalFixture({
      details: {
        answered: ["targetDate", "level", "schedule", "age", "memory", "buddy", "placement"],
        courseStart: { chapterId: null },
      },
      primaryCourseId: course.id,
      userId: user.id,
    });

    await expect(startCourseWithPlan({ courseId: course.id, input: {} })).resolves.toMatchObject({
      goal: { id: goal.id },
      inOnboarding: false,
      status: "existing",
    });
  });

  it("starts a language course as a language goal, with its phases in the course's language", async () => {
    const [{ course }, user] = await Promise.all([
      outlinedCourse({ language: "pt", targetLanguage: "en", title: "Inglês" }),
      userFixture(),
    ]);

    mockSession(user.id);

    const result = await startCourseWithPlan({ courseId: course.id, input: {} });

    expect(result).toMatchObject({
      goal: { kind: "language", language: "pt", targetLanguage: "en", title: "Inglês" },
      status: "created",
    });

    const plan = await readPlan(result.status === "created" ? result.goal.id : "");

    expect(plan.phases).toStrictEqual(["Visão geral", "Iniciante", "Intermediário", "Avançado"]);
  });

  it("leaves a course nobody outlined yet to the goal's first run", async () => {
    const [course, user] = await Promise.all([publicCourse({ title: "Astronomy" }), userFixture()]);

    mockSession(user.id);

    const result = await startCourseWithPlan({ courseId: course.id, input: {} });

    expect(result).toMatchObject({
      goal: { plan: { ready: false }, primaryCourseId: course.id },
      status: "created",
    });

    await expect(
      prisma.planItem.count({ where: { plan: { goal: { primaryCourseId: course.id } } } }),
    ).resolves.toBe(0);

    await expect(
      loadGoalCurriculumInputs(result.status === "created" ? result.goal.id : ""),
    ).resolves.toMatchObject({
      hasPlanGraph: false,
      startedCourse: { id: course.id, ownerId: null, title: "Astronomy" },
    });
  });

  it("leaves a later learner's plan to the goal's own graph while the course misses a level", async () => {
    const [{ course }, user] = await Promise.all([
      outlinedCourse({}, PARTIAL_ROBOTICS_OUTLINE),
      userFixture(),
    ]);

    mockSession(user.id);

    const result = await startCourseWithPlan({ courseId: course.id, input: { level: "basic" } });
    const goalId = result.status === "created" ? result.goal.id : "";

    expect(result).toMatchObject({
      goal: { plan: { ready: false }, primaryCourseId: course.id },
      status: "created",
    });

    await expect(prisma.planItem.count({ where: { plan: { goalId } } })).resolves.toBe(0);

    await expect(loadGoalCurriculumInputs(goalId)).resolves.toMatchObject({
      hasPlanGraph: false,
      startedCourse: { id: course.id, ownerId: null, title: "Robotics" },
    });
  });

  it("makes phases only of the bands that teach something", async () => {
    const [{ chapters, course }, user] = await Promise.all([
      outlinedCourse({}, [
        ...PARTIAL_ROBOTICS_OUTLINE,
        { lessons: [], level: "intermediate", title: "Planning a route" },
      ]),
      userFixture(),
    ]);

    mockSession(user.id);

    const result = await startCourseWithPlan({
      courseId: course.id,
      input: { chapterId: chapters[0]?.id ?? "" },
    });

    const plan = await readPlan(result.status === "created" ? result.goal.id : "");

    expect(plan.phases).toStrictEqual(["Overview", "Beginner"]);
  });

  it.each(["running", "failed"] as const)(
    "leaves the plan to the goal's run while the course's outline is %s",
    async (outlineStatus) => {
      const [{ course }, user] = await Promise.all([
        outlinedCourse({ outlineStatus }),
        userFixture(),
      ]);

      mockSession(user.id);

      const result = await startCourseWithPlan({ courseId: course.id, input: {} });

      expect(result).toMatchObject({ goal: { plan: { ready: false } }, status: "created" });
    },
  );

  it("leaves the plan to the goal's run while a chapter's lessons haven't landed", async () => {
    const [{ course }, user] = await Promise.all([
      outlinedCourse({}, [
        ...ROBOTICS_OUTLINE,
        { lessons: [], level: "advanced", title: "Robots that see" },
      ]),
      userFixture(),
    ]);

    mockSession(user.id);

    const result = await startCourseWithPlan({ courseId: course.id, input: {} });

    expect(result).toMatchObject({ goal: { plan: { ready: false } }, status: "created" });
  });

  it.each([
    ["teaches every skill its exam gives it", ["Sensors", "Kinematics"], "course", true],
    [
      "misses a skill its exam gives it",
      ["Sensors", "Kinematics", "Path planning"],
      "course",
      false,
    ],
    ["misses a skill its exam names for no course", ["Sensors", "Path planning"], "none", false],
    ["teaches the whole exam its graph gives other courses", ["Sensors"], "other", true],
    [
      "misses a skill of the whole exam its graph gives other courses",
      ["Sensors", "Path planning"],
      "other",
      false,
    ],
  ] as const)(
    "plans an exam course from its outline only when it %s",
    async (_label, examSkills, attribution, ready) => {
      const [{ course, skills }, user, blueprint] = await Promise.all([
        outlinedCourse({ format: "exam" }, PARTIAL_ROBOTICS_OUTLINE),
        userFixture(),
        examBlueprintFixture({ name: "Robotics exam" }),
      ]);

      await prisma.examSkillGraph.create({
        data: {
          examBlueprintId: blueprint.id,
          generatedAt: NOW,
          graph: {
            phases: [{ milestone: null, name: "Exam" }],
            skills: examSkills.map((name) => ({
              area: null,
              ...(attribution === "none"
                ? {}
                : { courseIds: [attribution === "course" ? course.id : randomUUID()] }),
              lessons: 1,
              name,
              phase: 0,
              skillId: skills.get(name) ?? "",
              weight: null,
            })),
          },
          model: "test",
          primaryCourseId: course.id,
          promptVersion: "test",
          runId: randomUUID(),
        },
      });

      mockSession(user.id);

      const result = await startCourseWithPlan({ courseId: course.id, input: {} });

      expect(result).toMatchObject({
        goal: { examBlueprintId: blueprint.id, kind: "exam", plan: { ready } },
        status: "created",
      });
    },
  );

  it("keeps a linked exam course's exam kind in either language and its notice only in the original", async () => {
    const [course, user, blueprint] = await Promise.all([
      publicCourse({ format: "exam" }),
      userFixture(),
      examBlueprintFixture({
        edition: {
          check: null,
          citations: [],
          dates: [
            {
              citation: { passage: "", sourceId: "notice" },
              date: "2020-11-08",
              kind: "exam",
              label: "Exam",
              startTime: null,
            },
          ],
          noticeUrl: null,
          questionCount: null,
          sourceHash: null,
          timeZone: null,
          year: 2020,
        },
      }),
    ]);

    await prisma.examSkillGraph.create({
      data: {
        examBlueprintId: blueprint.id,
        generatedAt: NOW,
        graph: {},
        model: "test",
        primaryCourseId: course.id,
        promptVersion: "test",
        runId: randomUUID(),
      },
    });

    mockSession(user.id);

    const result = await startCourseWithPlan({ courseId: course.id, input: {} });

    expect(result).toMatchObject({
      goal: { examBlueprintId: blueprint.id, kind: "exam", targetDate: "2020-11-08" },
      status: "created",
    });

    const goalId = result.status === "created" ? result.goal.id : "";

    await expect(prisma.plan.findUniqueOrThrow({ where: { goalId } })).resolves.toMatchObject({
      inputVersion: 2,
      settings: { noticeDate: "2020-11-08" },
    });

    await startCourseWithPlan({ courseId: course.id, input: {} });

    const other = await userFixture();
    mockSession(other.id);
    const translated = await startCourseGoal({ courseId: course.id, input: { language: "pt" } });

    expect(translated).toMatchObject({
      goal: {
        examBlueprintId: null,
        kind: "exam",
        language: "pt",
        primaryCourseId: null,
        targetDate: null,
      },
      status: "created",
    });

    const translatedId = translated.status === "created" ? translated.goal.id : "";

    await expect(loadGoalCurriculumInputs(translatedId)).resolves.toMatchObject({
      sourceCourse: { format: "exam", id: course.id },
      startedCourse: null,
    });
  });

  it.each([true, false])(
    "starts a subject course one exam reuses as an undated course goal (the exam's first course: %s)",
    async (isFirstCourse) => {
      const [{ course, skills }, user, blueprint] = await Promise.all([
        outlinedCourse({ format: "core" }),
        userFixture(),
        examBlueprintFixture({
          edition: {
            check: null,
            citations: [],
            dates: [
              {
                citation: { passage: "", sourceId: "notice" },
                date: "2020-11-08",
                kind: "exam",
                label: "Exam",
                startTime: null,
              },
            ],
            noticeUrl: null,
            questionCount: null,
            sourceHash: null,
            timeZone: null,
            year: 2020,
          },
        }),
      ]);

      await prisma.examSkillGraph.create({
        data: {
          examBlueprintId: blueprint.id,
          generatedAt: NOW,
          graph: {
            phases: [{ milestone: null, name: "Exam" }],
            skills: [...skills].map(([name, skillId]) => ({
              area: null,
              courseIds: [course.id],
              lessons: 1,
              name,
              phase: 0,
              skillId,
              weight: null,
            })),
          },
          model: "test",
          primaryCourseId: isFirstCourse ? course.id : null,
          promptVersion: "test",
          runId: randomUUID(),
        },
      });

      mockSession(user.id);

      await expect(startCourseGoal({ courseId: course.id, input: {} })).resolves.toMatchObject({
        goal: {
          examBlueprintId: null,
          kind: "learn",
          primaryCourseId: course.id,
          targetDate: null,
        },
        status: "created",
      });
    },
  );

  it("starts an exam course without a stored exam as an exam goal, which research reads", async () => {
    const [course, user] = await Promise.all([
      publicCourse({ format: "exam", title: "OAB" }),
      userFixture(),
    ]);

    mockSession(user.id);

    const result = await startCourseWithPlan({ courseId: course.id, input: {} });
    const goal = result.status === "created" ? result.goal : null;

    expect(goal).toMatchObject({ examBlueprintId: null, kind: "exam", primaryCourseId: course.id });
    expect(goal && isResearchedCourseStart(goal)).toBe(true);
  });

  it("only lets the owner start a private course, and nobody an unlisted one", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);

    const [privateCourse, unlisted] = await Promise.all([
      courseFixture({ userId: owner.id, visibility: "private" }),
      courseFixture({ isPublished: false, visibility: "public" }),
    ]);

    mockSession(other.id);

    await expect(
      startCourseWithPlan({ courseId: privateCourse.id, input: {} }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(startCourseWithPlan({ courseId: unlisted.id, input: {} })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      startCourseWithPlan({ courseId: "not-a-course", input: {} }),
    ).resolves.toStrictEqual({ status: "notFound" });

    mockSession(owner.id);

    await expect(
      startCourseWithPlan({ courseId: privateCourse.id, input: {} }),
    ).resolves.toMatchObject({ status: "created" });
  });

  it.each([false, true])(
    "rejects another learner's private start without writes (published: %s)",
    async (isPublished) => {
      const [owner, other] = await Promise.all([userFixture(), userFixture()]);
      const course = await courseFixture({ isPublished, userId: owner.id, visibility: "private" });

      mockSession(other.id);

      await expect(
        startCourseGoal({ courseId: course.id, input: { level: "basic" } }),
      ).resolves.toStrictEqual({ status: "notFound" });

      await expect(
        startCourseWithPlan({ courseId: randomUUID(), input: {} }),
      ).resolves.toStrictEqual({ status: "notFound" });

      mockGuestSession(other.id);

      await expect(startCourseWithPlan({ courseId: course.id, input: {} })).resolves.toStrictEqual({
        status: "notFound",
      });

      await expect(prisma.goal.count({ where: { userId: other.id } })).resolves.toBe(0);
      await expect(prisma.plan.count({ where: { goal: { userId: other.id } } })).resolves.toBe(0);

      mockSession(owner.id);

      await expect(startCourseWithPlan({ courseId: course.id, input: {} })).resolves.toMatchObject({
        goal: { primaryCourseId: course.id },
        status: "created",
      });
    },
  );

  it("refuses a chapter from another course", async () => {
    const [course, other, user] = await Promise.all([
      publicCourse(),
      publicCourse(),
      userFixture(),
    ]);

    const chapter: ChapterSpec = { lessons: [], level: "overview", title: "Introduction" };
    const skills = new Map<string, string>();

    const [, otherChapter] = await Promise.all([
      createChapter({ courseId: course.id, position: 0, skills, spec: chapter }),
      createChapter({ courseId: other.id, position: 0, skills, spec: chapter }),
    ]);

    mockSession(user.id);

    await expect(
      startCourseGoal({ courseId: course.id, input: { chapterId: otherChapter.id } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(prisma.goal.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("keeps a free learner to three active goals", async () => {
    const [course, learner] = await Promise.all([publicCourse(), userFixture()]);

    await Promise.all([
      goalFixture({ userId: learner.id }),
      goalFixture({ userId: learner.id }),
      goalFixture({ userId: learner.id }),
    ]);

    mockSession(learner.id);

    await expect(startCourseWithPlan({ courseId: course.id, input: {} })).resolves.toMatchObject({
      refusals: [
        { decision: { limit: { limit: 3, resource: "activeGoals" }, status: "limitReached" } },
      ],
      status: "refused",
    });
  });

  it("keeps a guest to one goal", async () => {
    await useIsolatedBudgetDay();

    const [first, second, guest] = await Promise.all([
      publicCourse(),
      publicCourse({ title: "Astronomy" }),
      userFixture(),
    ]);

    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });
    mockGuestSession(guest.id);

    await expect(startCourseWithPlan({ courseId: first.id, input: {} })).resolves.toMatchObject({
      status: "created",
    });

    await expect(startCourseWithPlan({ courseId: second.id, input: {} })).resolves.toMatchObject({
      refusals: [{ decision: { limit: { tier: "guest" }, status: "limitReached" } }],
      status: "refused",
    });
  });

  it("needs a session", async () => {
    const course = await publicCourse();
    mockSession(null);

    await expect(startCourseWithPlan({ courseId: course.id, input: {} })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });
});

async function startFamily() {
  const user = await userFixture();
  mockSession(user.id);
  const brand = await organizationFixture({ kind: "brand" });
  const family = await prisma.courseFamily.create({ data: {} });
  const data = { familyId: family.id, isPublished: true, organizationId: brand.id };
  const source = await courseFixture(data);
  return { data, source };
}

describe("course starts across languages", () => {
  it("the learner's own private course is still the course they start", async () => {
    const user = await userFixture();

    const course = await courseFixture({
      format: "personalized",
      title: "My thesis notes",
      userId: user.id,
      visibility: "private",
    });

    mockSession(user.id);

    const result = await startCourseGoal({ courseId: course.id, input: { language: "pt" } });

    expect(result).toMatchObject({ goal: { primaryCourseId: course.id }, status: "created" });
  });

  it("a language course never becomes a goal to learn a language in itself", async () => {
    const [user, brand] = await Promise.all([
      userFixture(),
      organizationFixture({ kind: "brand" }),
    ]);

    const course = await courseFixture({
      format: "language",
      isPublished: true,
      language: "en",
      organizationId: brand.id,
      targetLanguage: "es",
      title: "Spanish",
      visibility: "public",
    });

    mockSession(user.id);

    const result = await startCourseGoal({ courseId: course.id, input: { language: "es" } });
    const goal = result.status === "created" ? result.goal : null;

    expect(goal).not.toBeNull();
    expect(goal?.language).not.toBe(goal?.targetLanguage);
  });

  it("a learner already on the course in its language gets that goal back", async () => {
    const user = await userFixture();

    const course = await courseFixture({
      isPublished: true,
      title: "Economics",
      visibility: "public",
    });

    mockSession(user.id);

    const first = await startCourseGoal({ courseId: course.id, input: {} });
    const second = await startCourseGoal({ courseId: course.id, input: { language: "pt" } });

    expect([first.status, second.status]).toStrictEqual(["created", "existing"]);
  });

  it("starts a published guest edition before its description arrives", async () => {
    const { data, source } = await startFamily();
    const edition = await courseFixture({ ...data, description: null, language: "pt" });
    const result = await startCourseGoal({ courseId: source.id, input: { language: "pt" } });

    expect(result).toMatchObject({ goal: { primaryCourseId: edition.id } });
  });

  it("resumes a pending goal from the edition staff linked after it started", async () => {
    const { data, source } = await startFamily();
    const first = await startCourseGoal({ courseId: source.id, input: { language: "pt" } });

    if (first.status !== "created") {
      throw new Error(first.status);
    }

    const edition = await courseFixture({ ...data, language: "pt" });

    await expect(findCourseGoalStart(source.id)).resolves.toMatchObject({ goalId: first.goal.id });

    const second = await startCourseGoal({ courseId: edition.id, input: { language: "pt" } });

    expect(second).toMatchObject({ goal: { id: first.goal.id }, status: "existing" });
  });
});
