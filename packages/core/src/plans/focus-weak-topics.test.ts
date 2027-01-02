import { interpretPlanEdit } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { db, foundRow } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { focusWeakTopics, listOwedWeakTopics, placeWeakTopic } from "./focus-weak-topics";
import { parsePlanGraph, parsePlanSettings } from "./path/plan-state";
import { listPlanSetupTasks } from "./plan-setup";

vi.mock("@zoonk/ai/tasks/plans/plan-edit-intent", () => ({ interpretPlanEdit: vi.fn() }));

/** A Monday in 2020, before other tests' learning events, so pace estimates stay out of it. */
const NOW = new Date("2020-09-28T12:00:00Z");

const READING = "Reading and Writing";
const MATH = "Math";
const ESSAY = "Essay";

type CourseSkill = {
  area: string;
  lessons: number;
  name: string;
  planned?: false;
  title?: string;
  written?: true;
};

const SKILLS: CourseSkill[] = [
  { area: READING, lessons: 4, name: "Find central ideas" },
  { area: READING, lessons: 4, name: "Use transitions" },
  { area: MATH, lessons: 4, name: "Work with percentages" },
  { area: MATH, lessons: 4, name: "Interpret scatterplots" },
  { area: MATH, lessons: 4, name: "Linear equations in 2 variables" },
  { area: ESSAY, lessons: 4, name: "Argue a position", written: true },
  {
    area: MATH,
    lessons: 2,
    name: "Graph lines",
    planned: false,
    title: "Slope as a rate of change",
  },
];

/** One course that teaches every skill, with a topic its exam's plan leaves out. */
async function examCourse() {
  const course = await courseFixture({ visibility: "public" });

  const taught = await Promise.all(
    SKILLS.map(async (spec, position) => {
      const [skill, chapter] = await Promise.all([
        skillFixture({ name: spec.name }),
        libraryChapterFixture({ homeCourseId: course.id, title: spec.name }),
      ]);

      await courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position });

      await Promise.all(
        Array.from({ length: spec.lessons }, async (_, index) => {
          const lesson = await libraryLessonFixture({
            homeChapterId: chapter.id,
            title: `${spec.title ?? spec.area} ${position}.${index}`,
          });

          await Promise.all([
            chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: index }),
            lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
          ]);
        }),
      );

      return { ...spec, skillId: skill.id };
    }),
  );

  const graph = {
    skills: taught
      .filter((skill) => skill.planned !== false)
      .map(({ area, lessons, name, skillId, written }) => ({
        area,
        courseIds: [course.id],
        lessons,
        name,
        outcome: written,
        round: 0,
        skillId,
        weight: null,
      })),
  };

  const idOf = (name: string) => foundRow(taught.find((skill) => skill.name === name)).skillId;
  return { course, graph, idOf };
}

async function plannedExam({
  settings = {},
  weakTopics,
}: {
  settings?: object;
  weakTopics?: string[];
}) {
  const [user, { course, graph, idOf }] = await Promise.all([userFixture(), examCourse()]);

  const { goal, plan } = await unplannedGoalFixture({
    details: { examName: "SAT", ...(weakTopics && { weakTopics }) },
    kind: "exam",
    primaryCourseId: course.id,
    settings,
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph });
  return { goalId: goal.id, graph, idOf, planId: plan.id };
}

/** Where the model finds a topic in the plan. */
function focusOn(skillId: string, area = MATH) {
  return taskResult({
    leftOut: [],
    operations: [
      {
        areas: [area],
        kind: "focusAreas" as const,
        parts: [{ area, name: "the topic", skillIds: [skillId] }],
      },
    ],
    summary: "",
    understood: true,
  });
}

/** The steps the goal's run takes once its plan exists. */
async function runFocus(goalId: string) {
  const topics = await listOwedWeakTopics(goalId);
  const places = await Promise.all(topics.map((topic) => placeWeakTopic({ goalId, topic })));
  await focusWeakTopics({ goalId, places: places.filter((place) => place !== null) });
}

async function readPlan(planId: string) {
  const plan = foundRow(
    await db.query.plans.findFirst({
      where: { id: planId },
      with: { items: { orderBy: { position: "asc" }, where: { kind: "lesson" } } },
    }),
  );

  return {
    areas: new Set(parsePlanGraph(plan.graph).skills.map((skill) => skill.area)),
    settings: parsePlanSettings(plan.settings),
    topics: [...new Set(plan.items.map((item) => item.skillId))],
  };
}

describe("what a learner says is hard for them in their exam", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  it("opens the plan on each of them, and keeps the whole exam", async () => {
    const { goalId, graph, idOf, planId } = await plannedExam({
      weakTopics: ["slopes", "percentages"],
    });

    const before = await readPlan(planId);
    const percentages = idOf("Work with percentages");
    const slope = idOf("Graph lines");

    vi.mocked(interpretPlanEdit).mockImplementation(async ({ request }) =>
      focusOn(request.endsWith("slopes") ? idOf("Linear equations in 2 variables") : percentages),
    );

    await runFocus(goalId);

    const after = await readPlan(planId);

    expect(after.areas).toStrictEqual(new Set([READING, MATH, ESSAY]));

    // Only a lesson of the course says slope: the exam's plan had it inside linear equations.
    expect(new Set(after.topics)).toStrictEqual(new Set([...before.topics, slope]));
    expect(new Set(after.topics.slice(0, 2))).toStrictEqual(new Set([percentages, slope]));

    expect(after.settings).toMatchObject({
      focusAreas: [MATH],
      focusParts: [
        { area: MATH, name: "Slopes", skillIds: [slope] },
        { area: MATH, name: "Percentages", skillIds: [percentages] },
      ],
    });

    await expect(listPlanSetupTasks(goalId)).resolves.not.toContain("focus");

    // The exam's graph built again, as when two readings of its notice are joined.
    await createGoalPath({ goalId, graph });

    expect((await readPlan(planId)).topics).toContain(slope);
  });

  it("gives lessons on the written test to a learner who finds it hard", async () => {
    const { goalId, idOf, planId } = await plannedExam({ weakTopics: ["the essay"] });
    const essay = idOf("Argue a position");

    expect((await readPlan(planId)).topics).not.toContain(essay);

    vi.mocked(interpretPlanEdit).mockResolvedValue(focusOn(essay, ESSAY));
    await runFocus(goalId);

    expect((await readPlan(planId)).topics[0]).toBe(essay);
  });

  it("keeps the focus the learner already chose", async () => {
    const { goalId, idOf, planId } = await plannedExam({
      settings: { focusAreas: [READING] },
      weakTopics: ["slopes"],
    });

    vi.mocked(interpretPlanEdit).mockResolvedValue(focusOn(idOf("Work with percentages")));
    await runFocus(goalId);

    await expect(readPlan(planId)).resolves.toMatchObject({
      settings: { focusAreas: [READING], focusParts: [] },
    });

    await expect(listPlanSetupTasks(goalId)).resolves.not.toContain("focus");
  });
});
