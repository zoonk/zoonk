import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { refreshGoalPlan } from "../../plans/refresh-goal-plan";
import { saveAnswerInputs } from "./_utils/save-onboarding-answer";
import { answerOnboardingQuestion } from "./answer-onboarding-question";
import { ONBOARDING_QUESTIONS } from "./onboarding-contract";

const BEFORE_TIME = ONBOARDING_QUESTIONS.filter((question) => question !== "schedule");

/** A built exam plan whose time question is still ahead: at 15 minutes a day its month can't hold every lesson. */
async function examInSetup({ onboardingId, userId }: { onboardingId: string; userId: string }) {
  const [goal, chapter, skills] = await Promise.all([
    goalFixture({
      dailyMinutes: 15,
      details: { answered: BEFORE_TIME, onboardingId, placementDeclined: true },
      kind: "exam",
      planRevealedAt: null,
      targetDate: new Date(Date.now() + 30 * MS_PER_DAY),
      userId,
    }),
    libraryChapterFixture({ title: "Life sciences" }),
    Promise.all([skillFixture({ name: "Cells" }), skillFixture({ name: "Genes" })]),
  ]);

  await planFixture({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: null, name: "Exam" }],
      skills: skills.map((skill) => ({
        area: "Life sciences",
        lessons: 20,
        name: skill.name,
        phase: 0,
        skillId: skill.id,
        weight: 5,
      })),
    },
  });

  await Promise.all(
    skills.flatMap((skill, index) =>
      Array.from({ length: 20 }, async (_, position) => {
        const lesson = await libraryLessonFixture({
          homeChapterId: chapter.id,
          title: `${skill.name} lesson ${position + 1}`,
        });

        await Promise.all([
          chapterLessonFixture({
            chapterId: chapter.id,
            lessonId: lesson.id,
            position: index * 100 + position,
          }),
          lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        ]);
      }),
    ),
  );

  await refreshGoalPlan({ goalId: goal.id, mode: "forced" });
  return goal;
}

function readVersion(goalId: string) {
  return prisma.plan.findUniqueOrThrow({ select: { version: true }, where: { goalId } });
}

describe("re-planning during onboarding", () => {
  it("saves the plan again only with the time a day, which plans from every answer before it", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const goal = await examInSetup({ onboardingId: randomUUID(), userId: user.id });
    const before = await readVersion(goal.id);

    await answerOnboardingQuestion({
      goalId: goal.id,
      input: {
        question: "targetDate",
        targetDate: toIsoDate(new Date(Date.now() + 60 * MS_PER_DAY)),
      },
    });

    await expect(readVersion(goal.id)).resolves.toStrictEqual(before);

    await answerOnboardingQuestion({
      goalId: goal.id,
      input: { dailyMinutes: 60, question: "schedule" },
    });

    const after = await readVersion(goal.id);

    expect(after.version).toBeGreaterThan(before.version);
  });

  it("settles a goal typed alongside when the time a day is sent again after its first send saved", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const onboardingId = randomUUID();

    const main = await examInSetup({ onboardingId, userId: user.id });
    const other = await examInSetup({ onboardingId, userId: user.id });
    const input = { dailyMinutes: 60, question: "schedule" } as const;

    // A first send that saved the shared time, then lost its reply before settling the other goal.
    await saveAnswerInputs({ goal: main, input });
    const before = await readVersion(other.id);

    await answerOnboardingQuestion({ goalId: main.id, input });

    const after = await readVersion(other.id);

    expect(after.version).toBeGreaterThan(before.version);
  });
});
