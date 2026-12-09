import { prisma } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonsFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  choiceItemContent,
  itemFixture,
  skillPrerequisiteFixture,
} from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { pickInPlacement } from "../_test-utils/shown-choice";
import { placementItemBank } from "../learner/_test-utils/placement-tap-items";
import { answerPlacementQuestion } from "../learner/placement/answer-placement-question";
import { finishGoalPlacement } from "../learner/placement/finish-goal-placement";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";

/** A Monday in 2020, before the learning events other tests write, six weeks before the exam. */
const NOW = new Date("2020-09-28T12:00:00Z");
const TODAY = "2020-09-28";
const LESSONS_PER_SKILL = 12;

async function setup() {
  const user = await userFixture();

  const library = await planLibraryFixture({
    skills: [
      { area: "Portuguese", lessons: 0, size: LESSONS_PER_SKILL, weight: 1 },
      { area: "Portuguese", lessons: 0, size: LESSONS_PER_SKILL, weight: 5 },
      { area: "Logic", lessons: 0, size: LESSONS_PER_SKILL, weight: 4 },
      { area: "Law", lessons: 0, size: LESSONS_PER_SKILL, weight: 3 },
    ],
  });

  const [foundation, rewrite] = library.skills;

  const { goal, plan } = await unplannedGoalFixture({
    kind: "exam",
    settings: { startDate: TODAY },
    targetDate: new Date("2020-11-08T00:00:00Z"),
    userId: user.id,
  });

  const [[bank]] = await Promise.all([
    placementItemBank([foundation!.id]),
    skillPrerequisiteFixture({ prerequisiteId: foundation?.id ?? "", skillId: rewrite?.id ?? "" }),
  ]);

  mockSession(user.id);

  vi.mocked(getRequestProgressDateContext).mockResolvedValue({
    currentDate: new Date(`${TODAY}T00:00:00Z`),
    currentInstant: NOW,
    timeZone: "UTC",
  });

  return { bank: bank!, goal, library, plan };
}

async function outlineSkills(skillIds: readonly string[]) {
  await Promise.all(
    skillIds.map(async (skillId) => {
      const [chapter, lessons] = await Promise.all([
        libraryChapterFixture({ title: `Chapter ${skillId}` }),
        libraryLessonsFixture(LESSONS_PER_SKILL, { estimatedMinutes: 3 }),
      ]);

      await Promise.all([
        prisma.chapterLesson.createMany({
          data: lessons.map((lesson, position) => ({
            chapterId: chapter.id,
            lessonId: lesson.id,
            position,
          })),
        }),
        prisma.lessonSkill.createMany({
          data: lessons.map((lesson) => ({ lessonId: lesson.id, skillId })),
        }),
      ]);
    }),
  );
}

describe("an exam plan after placement", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps what placement showed the learner knows out once its lessons are outlined", async () => {
    const { bank, goal, library, plan } = await setup();
    const [foundation, rewrite] = library.skills;

    await createGoalPath({ goalId: goal.id, graph: library.graph });

    await Promise.all(
      bank.map(({ answer, item }) =>
        answerPlacementQuestion({
          goalId: goal.id,
          input: { answer, durationMs: 4000, itemId: item.id, timeZone: "UTC" },
        }),
      ),
    );

    const finished = await finishGoalPlacement({ goalId: goal.id, input: { timeZone: "UTC" } });

    expect(finished.status === "ready" && finished.completion.knownSkillIds).toContain(
      foundation?.id,
    );

    await outlineSkills(library.skills.map((skill) => skill.id));
    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const planned = await prisma.planItem.findMany({
      include: { lesson: { select: { skills: { select: { skillId: true } } } } },
      orderBy: { position: "asc" },
      where: { kind: "lesson", planId: plan.id, status: "todo" },
    });

    const skillOf = (item: (typeof planned)[number]) =>
      item.skillId ?? item.lesson?.skills[0]?.skillId ?? null;

    expect(planned.some((item) => skillOf(item) === foundation?.id)).toBe(false);

    const [first] = planned;

    expect(first && skillOf(first)).toBe(rewrite?.id);
  });
});
