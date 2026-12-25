import { randomUUID } from "node:crypto";
import { type CourseLevel, db, eq, foundRow, matching, tables } from "@zoonk/db";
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
import { parsePlanGraph } from "../plans/path/plan-state";
import { getPathOnboarding } from "../view-models/onboarding/get-onboarding";
import { startCourseWithPlan } from "./_test-utils/start-course-with-plan";
import { isResearchedCourseStart } from "./goal-research";
import { findCoursePathStart, startCoursePath } from "./start-course-goal";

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
      db
        .insert(tables.chapterSkills)
        .values({ chapterId: chapter.id, skillId: skills.get(name) ?? "" })
        .returning()
        .then(foundRow),
    ),
    ...spec.lessons.map(async (names, index) => {
      const lesson = await libraryLessonFixture({
        estimatedMinutes: 3,
        level: spec.level,
        title: `Lesson on ${names.join(" and ")}`,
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
    lessons: [["Sensors"], ["Motors"]],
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
  const plan = foundRow(
    await db.query.plans.findFirst({
      where: { goalId },
      with: { items: { orderBy: { position: "asc" }, with: { lesson: true } } },
    }),
  );

  const graph = parsePlanGraph(plan.graph);

  return {
    lessons: plan.items.flatMap((item) => (item.lesson ? [item.lesson.title] : [])),
    skills: graph.skills.map((skill) => skill.name),
  };
}

describe(startCoursePath, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts the listed edition with the chosen level and drops the source chapter", async () => {
    const [family, brand, user] = await Promise.all([
      db.insert(tables.courseFamilies).values({}).returning().then(foundRow),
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

    const result = await startCoursePath(request);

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

    await expect(startCoursePath(request)).resolves.toMatchObject({
      goal: { id: result.goal.id },
      status: "existing",
    });
  });

  it.each([{ country: "US", title: "US Law" }])(
    "keeps the source country ($country) when starting without an edition",
    async (courseInput) => {
      const [course, user] = await Promise.all([publicCourse(courseInput), userFixture()]);
      await learningProfileFixture({ homeCountry: "BR", userId: user.id });
      mockSession(user.id);

      const result = await startCoursePath({ courseId: course.id, input: { language: "pt" } });

      expect(result).toMatchObject({
        goal: { language: "pt", primaryCourseId: null },
        status: "created",
      });

      const goalId = result.status === "created" ? result.goal.id : "";

      await expect(
        db.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
      ).resolves.toMatchObject({ contentCountry: course.country });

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
      input: { chapterId: randomUUID(), language: "pt", level: "basic" as const },
    };

    const results = await Promise.all([startCoursePath(request), startCoursePath(request)]);
    const created = results.find((result) => result.status === "created");
    const existing = results.find((result) => result.status === "existing");

    expect(created).toMatchObject({
      goal: {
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

    await db
      .update(tables.goals)
      .set({ primaryCourseId: resolved.id })
      .where(eq(tables.goals.id, created.goal.id));

    await expect(loadGoalCurriculumInputs(created.goal.id)).resolves.toMatchObject({
      startedCourse: null,
    });

    await expect(startCoursePath(request)).resolves.toMatchObject({
      goal: { id: created.goal.id },
      status: "existing",
    });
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

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(matching.planItems({ plan: { goalId } }));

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
      input: { chapterId: decisions },
    });

    expect(result).toMatchObject({
      goal: { details: { courseStart: { chapterId: decisions } } },
      status: "created",
    });

    const goalId = result.status === "created" ? result.goal.id : "";

    await expect(getPathOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: { examDays: null },
    });

    const plan = await readPlan(goalId);

    expect(plan.skills).toStrictEqual(["Control loops", "Feedback", "Kinematics"]);

    expect(plan.lessons).toStrictEqual([
      "Lesson on Control loops",
      "Lesson on Feedback",
      "Lesson on Kinematics",
    ]);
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

      const found = await findCoursePathStart(course.id);

      expect(found?.goalId ?? null).toBe(givenBack ? exam.id : null);

      const started = await startCoursePath({ courseId: course.id, input: {} });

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

    await expect(findCoursePathStart(course.id)).resolves.toBeNull();

    const started = await startCourseWithPlan({ courseId: course.id, input: { level: "basic" } });

    await expect(findCoursePathStart(course.id)).resolves.toStrictEqual({
      goalId: started.status === "created" ? started.goal.id : "",
      inOnboarding: true,
      isActive: true,
    });

    mockSession(other.id);

    await expect(findCoursePathStart(course.id)).resolves.toBeNull();
  });

  it("says a learner's goal on the course is past onboarding once only the plan is left", async () => {
    const [course, user] = await Promise.all([publicCourse(), userFixture()]);
    mockSession(user.id);

    const goal = await goalFixture({
      details: {
        answered: ["targetDate", "level", "age", "memory", "buddy", "placement"],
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

  it("opens the learner's goal from the course the catalog lists in its place, unless that teaches a language another way", async () => {
    const family = foundRow(await db.insert(tables.courseFamilies).values({}).returning());

    const [accounting, edition, french, user] = await Promise.all([
      publicCourse({ familyId: family.id, title: "Accounting" }),
      publicCourse({ familyId: family.id, language: "pt", title: "Contabilidade" }),
      publicCourse({ format: "language", targetLanguage: "fr", title: "French" }),
      userFixture(),
    ]);

    const [general, school] = await Promise.all([
      publicCourse({ listedAsId: accounting.id, title: "General accounting" }),
      publicCourse({ listedAsId: french.id, title: "French at school" }),
    ]);

    const [goal] = await Promise.all([
      goalFixture({ primaryCourseId: general.id, userId: user.id }),
      goalFixture({ primaryCourseId: school.id, userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(findCoursePathStart(accounting.id)).resolves.toMatchObject({ goalId: goal.id });
    await expect(findCoursePathStart(edition.id)).resolves.toMatchObject({ goalId: goal.id });
    await expect(findCoursePathStart(french.id)).resolves.toBeNull();
  });

  it("starts the listed course from an old link to an exam's course on a language, before anyone outlined it", async () => {
    const [listed, user] = await Promise.all([
      publicCourse({
        format: "language",
        isPublished: false,
        language: "pt",
        targetLanguage: "fr",
        title: "Francês",
      }),
      userFixture(),
    ]);

    const school = await publicCourse({
      language: "pt",
      listedAsId: listed.id,
      title: "Língua Francesa",
    });

    mockSession(user.id);

    const request = { courseId: school.id, input: { chapterId: randomUUID() } };

    await expect(startCoursePath(request)).resolves.toMatchObject({
      goal: { kind: "language", primaryCourseId: listed.id, targetLanguage: "fr" },
      status: "created",
    });

    await expect(startCoursePath(request)).resolves.toMatchObject({ status: "existing" });

    await expect(findCoursePathStart(school.id)).resolves.toMatchObject({
      inOnboarding: true,
      isActive: true,
    });
  });

  it("starts a language course as a language goal", async () => {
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
      db.$count(
        tables.planItems,
        matching.planItems({ plan: { goal: { primaryCourseId: course.id } } }),
      ),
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

    await expect(
      db.$count(tables.planItems, matching.planItems({ plan: { goalId } })),
    ).resolves.toBe(0);

    await expect(loadGoalCurriculumInputs(goalId)).resolves.toMatchObject({
      hasPlanGraph: false,
      startedCourse: { id: course.id, ownerId: null, title: "Robotics" },
    });
  });

  it.each(["running"] as const)(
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

      await db
        .insert(tables.examSkillGraphs)
        .values({
          examBlueprintId: blueprint.id,
          generatedAt: NOW,
          graph: {
            skills: examSkills.map((name) => ({
              area: null,
              ...(attribution === "none"
                ? {}
                : { courseIds: [attribution === "course" ? course.id : randomUUID()] }),
              lessons: 1,
              name,
              round: 0,
              skillId: skills.get(name) ?? "",
              weight: null,
            })),
          },
          language: blueprint.language,
          model: "test",
          primaryCourseId: course.id,
          promptVersion: "test",
          runId: randomUUID(),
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

    await db
      .insert(tables.examSkillGraphs)
      .values({
        examBlueprintId: blueprint.id,
        generatedAt: NOW,
        graph: {},
        language: blueprint.language,
        model: "test",
        primaryCourseId: course.id,
        promptVersion: "test",
        runId: randomUUID(),
      });

    mockSession(user.id);

    const result = await startCourseWithPlan({ courseId: course.id, input: {} });

    expect(result).toMatchObject({
      goal: { examBlueprintId: blueprint.id, examDate: "2020-11-08", kind: "exam" },
      status: "created",
    });

    const goalId = result.status === "created" ? result.goal.id : "";

    await expect(
      db.query.plans.findFirst({ where: { goalId } }).then(foundRow),
    ).resolves.toMatchObject({ inputVersion: 1, settings: { noticeDate: "2020-11-08" } });

    await startCourseWithPlan({ courseId: course.id, input: {} });

    const other = await userFixture();
    mockSession(other.id);
    const translated = await startCoursePath({ courseId: course.id, input: { language: "pt" } });

    expect(translated).toMatchObject({
      goal: {
        examBlueprintId: null,
        examDate: null,
        kind: "exam",
        language: "pt",
        primaryCourseId: null,
      },
      status: "created",
    });

    const translatedId = translated.status === "created" ? translated.goal.id : "";

    await expect(loadGoalCurriculumInputs(translatedId)).resolves.toMatchObject({
      sourceCourse: { format: "exam", id: course.id },
      startedCourse: null,
    });
  });

  it.each([true])(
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

      await db
        .insert(tables.examSkillGraphs)
        .values({
          examBlueprintId: blueprint.id,
          generatedAt: NOW,
          graph: {
            skills: [...skills].map(([name, skillId]) => ({
              area: null,
              courseIds: [course.id],
              lessons: 1,
              name,
              round: 0,
              skillId,
              weight: null,
            })),
          },
          language: blueprint.language,
          model: "test",
          primaryCourseId: isFirstCourse ? course.id : null,
          promptVersion: "test",
          runId: randomUUID(),
        });

      mockSession(user.id);

      await expect(startCoursePath({ courseId: course.id, input: {} })).resolves.toMatchObject({
        goal: { examBlueprintId: null, examDate: null, kind: "learn", primaryCourseId: course.id },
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

  it.each([true])(
    "rejects another learner's private start without writes (published: %s)",
    async (isPublished) => {
      const [owner, other] = await Promise.all([userFixture(), userFixture()]);
      const course = await courseFixture({ isPublished, userId: owner.id, visibility: "private" });

      mockSession(other.id);

      await expect(
        startCoursePath({ courseId: course.id, input: { level: "basic" } }),
      ).resolves.toStrictEqual({ status: "notFound" });

      await expect(
        startCourseWithPlan({ courseId: randomUUID(), input: {} }),
      ).resolves.toStrictEqual({ status: "notFound" });

      mockGuestSession(other.id);

      await expect(startCourseWithPlan({ courseId: course.id, input: {} })).resolves.toStrictEqual({
        status: "notFound",
      });

      await expect(db.$count(tables.goals, eq(tables.goals.userId, other.id))).resolves.toBe(0);

      await expect(
        db.$count(tables.plans, matching.plans({ goal: { userId: other.id } })),
      ).resolves.toBe(0);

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
      startCoursePath({ courseId: course.id, input: { chapterId: otherChapter.id } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(0);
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

    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));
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
  const family = foundRow(await db.insert(tables.courseFamilies).values({}).returning());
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

    const result = await startCoursePath({ courseId: course.id, input: { language: "pt" } });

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

    const result = await startCoursePath({ courseId: course.id, input: { language: "es" } });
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

    const first = await startCoursePath({ courseId: course.id, input: {} });
    const second = await startCoursePath({ courseId: course.id, input: { language: "pt" } });

    expect([first.status, second.status]).toStrictEqual(["created", "existing"]);
  });

  it("resumes a pending goal from the edition staff linked after it started", async () => {
    const { data, source } = await startFamily();
    const first = await startCoursePath({ courseId: source.id, input: { language: "pt" } });

    if (first.status !== "created") {
      throw new Error(first.status);
    }

    const edition = await courseFixture({ ...data, language: "pt" });

    await expect(findCoursePathStart(source.id)).resolves.toMatchObject({ goalId: first.goal.id });

    const second = await startCoursePath({ courseId: edition.id, input: { language: "pt" } });

    expect(second).toMatchObject({ goal: { id: first.goal.id }, status: "existing" });
  });
});
