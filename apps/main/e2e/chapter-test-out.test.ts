import { type APIRequestContext } from "@playwright/test";
import { db, matching, tables } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated } from "@zoonk/e2e/hydration";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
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
import { z } from "zod";
import { type Page, expect, test } from "./fixtures";
import { followRun } from "./generation-run";
import { sortSteps } from "./onboarding-fixtures";
import { openAs, pressThrough } from "./study-flow";

const CHAPTERS = ["Percent basics", "Discounts"];
const QUESTION = "What is 10% of 50?";
const PICK_ALL = "Pick the two that are right.";
const RIGHT_PICKS = ["Right one", "Also right"];
const ORDER = "Put the steps of a discount in order.";
const ORDER_STEPS = ["Read the price", "Find the percent off", "Subtract it", "Check the total"];
const MATCH = "Match each share with its percent.";

const PAIRS = [
  { left: "A tenth", right: "Ten percent" },
  { left: "A quarter", right: "Twenty-five percent" },
  { left: "A half", right: "Fifty percent" },
  { left: "The whole", right: "One hundred percent" },
];

const QUESTIONS = 4;

/**
 * A two-chapter plan whose first chapter has one topic with all a test asks of it: a quick question
 * and one of each kind a guess rarely gets right (put in order, matching, pick all). The learner's
 * Energy sits just under 60, so the test's right answers earn a screen of their own.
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
      graph: { skills: plannedSkills(skills.map((skill, round) => ({ ...skill, round }))) },
    }),
    skillPrerequisiteFixture({ prerequisiteId: skills[0]?.id ?? "", skillId: skills[1]?.id ?? "" }),
  ]);

  await Promise.all(
    skills.map(async (skill, position) => {
      const chapterId = chapters[position]?.id ?? "";
      const lesson = await libraryLessonFixture({ homeChapterId: chapterId, title: skill.name });

      await Promise.all([
        chapterLessonFixture({ chapterId, lessonId: lesson.id, position }),
        lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        planItemFixture({
          chapterId,
          lessonId: lesson.id,
          planId: plan.id,
          position,
          skillId: skill.id,
          titleSnapshot: lesson.title,
        }),
      ]);
    }),
  );

  const [tested] = skills;

  const skillId = tested?.id ?? "";

  await Promise.all([
    itemFixture({ content: choiceItemContent(QUESTION), skillId }),
    itemFixture({
      content: { question: ORDER, reason: "In order.", steps: ORDER_STEPS },
      format: "order",
      skillId,
    }),
    itemFixture({
      content: { pairs: PAIRS, question: MATCH, reason: "Each share is its percent." },
      format: "matchPairs",
      skillId,
    }),
    itemFixture({
      content: {
        ...choiceItemContent(PICK_ALL),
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
      skillId,
    }),
  ]);

  return {
    chapterId: chapters[0]?.id ?? "",
    goal,
    unwrittenChapterId: chapters[1]?.id ?? "",
    user,
  };
}

async function startChapterTest({
  api,
  chapterId,
  goalId,
  page,
}: {
  api: APIRequestContext;
  chapterId: string;
  goalId: string;
  page: Page;
}) {
  const session = await page.request.get("/api/auth/get-session");

  const {
    session: { token },
  } = z.object({ session: z.object({ token: z.string() }) }).parse(await session.json());

  const headers = { Authorization: `Bearer ${token}` };
  const path = `${process.env.E2E_API_URL}/v1/goals/${goalId}/test-outs`;
  const start = await api.post(path, { data: { chapterId }, headers });

  await expect(start).toBeOK();

  const sitting = z
    .object({
      generationId: z.string().nullable(),
      id: z.string(),
      questions: z.array(z.object({ itemId: z.string() })),
    })
    .parse(await start.json());

  /** Saves "I don't know yet" for every question, as answers sent before a finish that never came. */
  const answerAll = async () => {
    for (const { itemId } of sitting.questions) {
      // oxlint-disable-next-line no-await-in-loop -- Each answer goes to the question the last one left next.
      const saved = await api.post(`${path}/${sitting.id}/answers`, {
        data: { answer: { dontKnow: true }, durationMs: 3000, itemId },
        headers,
      });

      // oxlint-disable-next-line no-await-in-loop -- Each answer goes to the question the last one left next.
      await expect(saved).toBeOK();
    }
  };

  return { ...sitting, answerAll };
}

/** Each kind of question takes its own answer: a pick, picks, an order or pairs. */
async function answerRight(page: Page) {
  const title = (text: string) => page.getByRole("heading", { exact: true, level: 2, name: text });

  await expect(title(QUESTION).or(title(PICK_ALL)).or(title(ORDER)).or(title(MATCH))).toBeVisible();

  if (await title(QUESTION).isVisible()) {
    await page.getByRole("radio", { exact: true, name: "Right answer" }).click();
    return;
  }

  if (await title(ORDER).isVisible()) {
    await expect(page.getByRole("button", { name: /^(?:Next|Finish)$/u })).toBeDisabled();

    await sortSteps(page, ORDER_STEPS);
    return;
  }

  /* oxlint-disable no-await-in-loop -- One tap at a time. */
  if (await title(MATCH).isVisible()) {
    for (const pair of PAIRS) {
      await page.getByRole("button", { exact: true, name: pair.left }).click();
      await page.getByRole("button", { exact: true, name: pair.right }).click();
    }

    return;
  }

  for (const name of RIGHT_PICKS) {
    await page.getByRole("checkbox", { exact: true, name }).click();
  }
  /* oxlint-enable no-await-in-loop */
}

async function openChapterFromMission({ page, userId }: { page: Page; userId: string }) {
  const { goal } = await languageGoalFixture({ userId });

  await Promise.all([
    learningProfileFixture({ activeGoalId: goal.id, userId }),
    db
      .insert(tables.onboardingMissions)
      .values({ userId })
      .onConflictDoUpdate({ set: { resolvedAt: null }, target: tables.onboardingMissions.userId }),
  ]);

  await page.goto("/learn");

  await page
    .getByRole("button", { name: /^(?:Missions|First steps|Courses|Study tools)/u })
    .click();

  const sheet = page.getByRole("dialog", { name: "Missions" });
  await sheet.getByRole("button", { name: /^Courses/u }).click();
  await sheet.getByText("Take a chapter test").click();

  await expect(page).toHaveURL(/\/plan\?focus=chapters$/u);

  await page
    .getByRole("dialog")
    .getByRole("link", { name: /Percent basics/u })
    .click();
}

test.describe("A chapter's test", () => {
  test("reopened from an old link whose run ended without its questions, says writing them failed and offers Try again", async ({
    browser,
    request,
  }) => {
    const { goal, unwrittenChapterId, user } = await createTestOutLearner();
    const page = await openAs(browser, user);

    const { generationId: runId, id } = await startChapterTest({
      api: request,
      chapterId: unwrittenChapterId,
      goalId: goal.id,
      page,
    });

    if (!runId) {
      throw new Error("Expected a run writing the chapter's questions");
    }

    // Days after a run ends, its events are gone and only its status is left.
    await followRun({ events: [], page, runId, status: "completed" });
    await page.goto(`/test-out/${id}?run=${runId}`);

    await expect(page.getByText("Something went wrong on our side")).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Try again" })).toBeVisible();
  });

  test("reopened with every answer saved but no result, holds the last question and Try again finishes it", async ({
    browser,
    request,
  }) => {
    const { chapterId, goal, user } = await createTestOutLearner();
    const page = await openAs(browser, user);

    const { answerAll, id } = await startChapterTest({
      api: request,
      chapterId,
      goalId: goal.id,
      page,
    });

    await answerAll();
    await page.goto(`/test-out/${id}`);

    await expect(
      page.getByRole("progressbar", { name: `Question ${QUESTIONS} of ${QUESTIONS}` }),
    ).toHaveAttribute("aria-valuenow", "100");

    await expect(page.getByText("Not saved yet")).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Finish" })).toBeDisabled();

    await expect(db.query.testOuts.findFirst({ where: { id } })).resolves.toMatchObject({
      finishedAt: null,
    });

    const retry = page.getByRole("button", { exact: true, name: "Try again" });

    await expectHydrated(retry);
    await retry.click();

    await expect(page.getByRole("heading", { level: 1, name: "Your next lessons" })).toBeVisible();
  });

  test("passes with every kind of question answered right, tells it on its own page, then what it earned, and Enter goes back to the chapter", async ({
    browser,
  }) => {
    const { chapterId, goal, user } = await createTestOutLearner();
    const page = await openAs(browser, user);
    const starts: unknown[] = [];

    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/test-outs")) {
        starts.push(request.postDataJSON());
      }
    });

    await openChapterFromMission({ page, userId: user.id });
    const offer = page.getByRole("button", { name: "Skip this chapter with a test" });
    await expectHydrated(offer);
    await offer.click();
    const dialog = page.getByRole("alertdialog", { name: "Percent basics" });
    await dialog.getByRole("button", { name: "Cancel" }).click();

    await expect(offer).toBeFocused();

    await offer.click();

    await expect(dialog).toBeVisible();
    expect(starts).toHaveLength(0);

    await dialog.getByRole("button", { name: "Start the test" }).click();
    await expectHydrated(page.getByRole("button", { exact: true, name: "I don’t know yet" }));

    expect(starts).toEqual([{ chapterId }]);

    for (let asked = 1; asked <= QUESTIONS; asked += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await expect(
        page.getByRole("progressbar", { name: `Question ${asked} of ${QUESTIONS}` }),
      ).toBeVisible();

      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await answerRight(page);

      // The drag sensor suppresses clicks for 50 ms after pointer release.
      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await page
        .getByRole("button", { exact: true, name: asked === QUESTIONS ? "Finish" : "Next" })
        .click({ delay: 80 });
    }

    await expect(
      page.getByRole("heading", { level: 1, name: "You passed the test" }),
    ).toBeVisible();

    await expect(page.getByText("Your plan skips 1 lesson you already know.")).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Undo" })).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Back" })).toHaveCount(0);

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
      db.$count(
        tables.planItems,
        matching.planItems({ kind: "lesson", plan: { goalId: goal.id }, status: "testedOut" }),
      ),
    ).resolves.toBe(1);

    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(new RegExp(`/content/chapters/${chapterId}$`, "u"));
  });
});
