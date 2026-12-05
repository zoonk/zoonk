import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated } from "@zoonk/e2e/hydration";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { userProgressFixture } from "@zoonk/testing/fixtures/progress";
import {
  choiceItemContent,
  itemFixture,
  skillFixture,
  skillPrerequisiteFixture,
} from "@zoonk/testing/fixtures/skills";
import { type Page, expect, test } from "./fixtures";
import { openAs, pressThrough } from "./study-day";

const CHAPTERS = ["Percent basics", "Discounts"];
const QUESTION = "What is 10% of 50?";
const PICK_ALL = ["first", "second", "third"];
const QUESTIONS = 1 + PICK_ALL.length;
const RIGHT_PICKS = ["Right one", "Also right"];

/**
 * A two-chapter plan whose first chapter has one topic with all a test asks of it: a quick question
 * and three a guess rarely gets right. The learner's Energy sits just under 60, so the test's right
 * answers earn a screen of their own.
 */
async function createTestOutLearner() {
  const user = await createE2EUser(getBaseURL());
  const goal = await goalFixture({ details: { placementDeclined: true }, userId: user.id });

  await Promise.all([
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    userProgressFixture({ currentEnergy: 59.99, userId: user.id }),
  ]);

  const [chapters, skills] = await Promise.all([
    Promise.all(CHAPTERS.map((title) => libraryChapterFixture({ title }))),
    Promise.all(CHAPTERS.map((name) => skillFixture({ name: `${name} ${crypto.randomUUID()}` }))),
  ]);

  const [plan] = await Promise.all([
    planFixture({
      goalId: goal.id,
      graph: { skills: plannedSkills(skills.map((skill, phase) => ({ ...skill, phase }))) },
      phases: CHAPTERS.map((name) => ({ name })),
    }),
    skillPrerequisiteFixture({ prerequisiteId: skills[0]?.id ?? "", skillId: skills[1]?.id ?? "" }),
  ]);

  await Promise.all(
    skills.map(async (skill, phase) => {
      const chapterId = chapters[phase]?.id ?? "";
      const lesson = await libraryLessonFixture({ homeChapterId: chapterId, title: skill.name });

      await Promise.all([
        chapterLessonFixture({ chapterId, lessonId: lesson.id, position: phase }),
        lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        planItemFixture({
          chapterId,
          lessonId: lesson.id,
          phase,
          planId: plan.id,
          position: phase,
          skillId: skill.id,
          titleSnapshot: lesson.title,
        }),
      ]);
    }),
  );

  const [tested] = skills;

  await Promise.all([
    itemFixture({ content: choiceItemContent(QUESTION), skillId: tested?.id ?? "" }),
    ...PICK_ALL.map((copy) =>
      itemFixture({
        content: {
          ...choiceItemContent(`Pick the ${copy} two that are right.`),
          options: [
            ...RIGHT_PICKS.map((text) => ({
              isCorrect: true,
              misconception: null,
              reason: "It follows the rule.",
              text,
            })),
            ...["Backwards", "A step short", "Another rule"].map((text) => ({
              isCorrect: false,
              misconception: text,
              reason: "It breaks the rule.",
              text,
            })),
          ],
          select: "all",
        },
        skillId: tested?.id ?? "",
      }),
    ),
  ]);

  return { chapterId: chapters[0]?.id ?? "", goal, user };
}

async function answerRight(page: Page) {
  const quick = page.getByRole("radio", { exact: true, name: "Right answer" });
  const first = page.getByRole("checkbox", { exact: true, name: RIGHT_PICKS[0] });

  await expect(quick.or(first)).toBeVisible();

  if (await quick.isVisible()) {
    await quick.click();
    return;
  }

  for (const name of RIGHT_PICKS) {
    // oxlint-disable-next-line no-await-in-loop -- One pick at a time.
    await page.getByRole("checkbox", { exact: true, name }).click();
  }
}

test.describe("A chapter's test", () => {
  test("tells a passed test on its own page, then what it earned, and Enter goes back to the chapter", async ({
    browser,
  }) => {
    const { chapterId, goal, user } = await createTestOutLearner();
    const page = await openAs(browser, user);

    await page.goto(`/test-out/${chapterId}`);
    await expectHydrated(page.getByRole("button", { exact: true, name: "I don't know yet" }));

    for (let asked = 1; asked <= QUESTIONS; asked += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await expect(
        page.getByRole("progressbar", { name: `Question ${asked} of ${QUESTIONS}` }),
      ).toBeVisible();

      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await answerRight(page);
      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await page.keyboard.press("Enter");
    }

    await expect(
      page.getByRole("heading", { level: 1, name: "You passed the test" }),
    ).toBeVisible();

    await expect(page.getByText("Your plan skips 1 lesson you already know.")).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Undo" })).toBeVisible();

    // Sending the answers reads the page again, and the result still tells what the test earned.
    const wayOn = page.getByRole("link", { name: /^Continue/u });

    await expect(wayOn).toBeHidden();

    await pressThrough(
      page,
      () => page.keyboard.press("Enter"),
      page.getByRole("heading", { level: 1, name: "Energy" }),
    );

    await pressThrough(
      page,
      () => page.keyboard.press("Enter"),
      page.getByRole("heading", { level: 1, name: "Chapter finished" }),
    );

    await expect(wayOn).toHaveAttribute("href", `/content/chapters/${chapterId}`);

    await expect(
      prisma.planItem.count({ where: { plan: { goalId: goal.id }, status: "testedOut" } }),
    ).resolves.toBe(1);

    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(new RegExp(`/content/chapters/${chapterId}$`, "u"));
  });
});
