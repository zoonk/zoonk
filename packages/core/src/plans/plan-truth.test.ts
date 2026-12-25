import { db, eq, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { getPathSyllabusView } from "../view-models/syllabus/get-syllabus-view";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createSetUpGoalPlan } from "./_test-utils/set-up-plan";
import { changeGoalPath } from "./change-goal-plan";
import { type PlanOperation } from "./plan-contract";
import { refreshGoalPath } from "./refresh-goal-path";

/** A Monday in 2020, before the learning events other tests write, so nobody's pace moves it. */
const NOW = new Date("2020-09-28T12:00:00Z");

const AREAS = ["Matemática", "Direito", "Inglês"] as const;

const citation = { passage: "Conteúdo programático", sourceId: "notice" };

const SKILLS = AREAS.flatMap((area, index) => [
  { area, lessons: 6, round: 0, topic: `${area}: fundamentos` },
  { area, builds: index * 2, lessons: 6, round: 1, topic: `${area}: aplicação` },
]);

async function setup() {
  const user = await userFixture();

  const blueprint = await examBlueprintFixture({
    structure: {
      formats: [],
      mock: null,
      rules: [],
      subjects: AREAS.map((area) => ({
        citation,
        name: area,
        questions: 10,
        topics: SKILLS.filter((skill) => skill.area === area).map((skill) => skill.topic),
        weight: null,
      })),
    },
  });

  const library = await planLibraryFixture({ rounds: ["Basics", "Further"], skills: SKILLS });

  await db
    .update(tables.lessons)
    .set({ estimatedMinutes: 6 })
    .where(matching.lessons({ id: { in: library.lessons.map((lesson) => lesson.id) } }));

  const graph = {
    ...library.graph,
    skills: library.graph.skills.map((skill, index) => ({
      ...skill,
      topics: [SKILLS[index]?.topic ?? ""],
    })),
  };

  const { goal } = await unplannedGoalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    settings: { startDate: "2020-09-28" },
    targetDate: new Date("2020-10-19T00:00:00Z"),
    userId: user.id,
  });

  await createSetUpGoalPlan({ goalId: goal.id, graph });
  mockSession(user.id);

  return { goal, library, user };
}

async function readTruth(goalId: string) {
  const syllabus = await getPathSyllabusView({ goalId });

  const topics =
    syllabus.status === "ready"
      ? syllabus.syllabus.subjects.flatMap((subject) => subject.topics)
      : [];

  return {
    reasons: Object.fromEntries(topics.map((topic) => [topic.name, topic.notPlannedReason])),
  };
}

async function change(goalId: string, operations: PlanOperation[]) {
  const result = await changeGoalPath({ goalId, input: { operations } });

  expect(result.status).toBe("applied");
}

describe("a plan's headline and its topics tell one truth", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2020-09-28T00:00:00Z"),
      currentInstant: NOW,
      timeZone: "UTC",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says a subject's basics are past once harder lessons skip them", async () => {
    const { goal, library, user } = await setup();

    await Promise.all(
      Array.from({ length: 8 }, () =>
        attemptFixture({ skillId: library.skills[2]?.id ?? "", userId: user.id }),
      ),
    );

    await change(goal.id, [{ bias: "harder", kind: "setDifficultyBias" }]);

    const truth = await readTruth(goal.id);

    expect(truth.reasons["Direito: fundamentos"]).toBe("pastBasics");
  });

  it("keeps a topic whose skill only shares a chapter with a lesson placement skipped, and says so", async () => {
    const { goal, library } = await setup();
    const english = AREAS.indexOf("Inglês") * 2;
    const [basics, applied] = [library.skills[english], library.skills[english + 1]];
    const [basicsChapter] = library.chapters;
    const shared = library.lessons[english * 6];

    if (!basics || !applied || !basicsChapter || !shared) {
      throw new Error("The library has no English skills.");
    }

    const [course, appliedChapter] = await Promise.all([
      courseFixture(),
      libraryChapterFixture({ title: `English in use ${goal.id}` }),
    ]);

    await Promise.all([
      courseChapterFixture({ chapterId: basicsChapter.id, courseId: course.id, position: 0 }),
      courseChapterFixture({ chapterId: appliedChapter.id, courseId: course.id, position: 1 }),
      chapterSkillFixture({ chapterId: basicsChapter.id, skillId: basics.id }),
      chapterSkillFixture({ chapterId: appliedChapter.id, skillId: applied.id }),
      chapterLessonFixture({ chapterId: appliedChapter.id, lessonId: shared.id, position: 0 }),
    ]);

    await db
      .update(tables.planItems)
      .set({ completedAt: NOW, status: "testedOut" })
      .where(eq(tables.planItems.lessonId, shared.id));

    await refreshGoalPath({ goalId: goal.id });

    await expect(readTruth(goal.id)).resolves.toMatchObject({
      reasons: expect.objectContaining({ "Inglês: aplicação": null }),
    });
  });
});
