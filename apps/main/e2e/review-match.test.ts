import { randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { type Page, expect, test } from "./fixtures";
import { openAs } from "./study-flow";

const CORRECTION = "il martedì → Tuesday · il giovedì → Thursday";

const PAIRS = [
  { left: "il martedì", right: "Tuesday" },
  { left: "il giovedì", right: "Thursday" },
  { left: "la sera", right: "the evening" },
];

/** A review under way whose only question is a learning match. */
async function createReviewMatch() {
  const [user, skill] = await Promise.all([
    createE2EUser(getBaseURL()),
    skillFixture({ name: `Days in Italian ${randomUUID()}` }),
  ]);

  const [item, goal] = await Promise.all([
    itemFixture({
      content: {
        pairs: PAIRS,
        question: "Match each Italian word with its meaning",
        reason: "Days, times and meals come up when making plans.",
      },
      format: "matchPairs",
      skillId: skill.id,
    }),
    goalFixture({ timezone: "UTC", title: `E2E Italian ${uniqueTag(6)}`, userId: user.id }),
  ]);

  const [, session] = await Promise.all([
    planFixture({ goalId: goal.id }),
    studySessionFixture({ goalId: goal.id, userId: user.id }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  const block = await studySessionBlockFixture({
    estimatedMinutes: 2,
    kind: "review",
    payload: {
      capsules: [
        {
          format: "matchPairs",
          itemIds: [item.id],
          key: `skill:${skill.id}`,
          lessonId: null,
          skillIds: [skill.id],
          title: "Days",
        },
      ],
      skillIds: [skill.id],
    },
    position: 0,
    sessionId: session.id,
    startedAt: new Date(),
    status: "active",
  });

  return { href: `/session?session=${session.id}&block=${block.id}`, item, user };
}

function card(page: Page, name: string) {
  return page.getByRole("main").getByRole("button", { exact: true, name });
}

test.describe("Review match", () => {
  test("checks each pair as it's made and sends the board, wrong tries included, on the last pair", async ({
    browser,
  }) => {
    const { href, item, user } = await createReviewMatch();
    const page = await openAs(browser, user);
    await page.goto(href);

    const next = page.getByRole("button", { name: /^Continue/u });

    await expect(next).toBeDisabled();
    await expect(page.getByRole("button", { name: /^Check/u })).toHaveCount(0);

    await card(page, "il martedì").click();
    await card(page, "Thursday").click();

    await expect(card(page, "il martedì")).toHaveAttribute("aria-pressed", "true");

    await expect(page.getByText("il martedì → Tuesday", { exact: true })).toBeVisible();

    await card(page, "Tuesday").click();

    await expect(page.getByText("il martedì → Tuesday", { exact: true })).toHaveCount(0);

    await card(page, "il giovedì").click();
    await card(page, "Thursday").click();
    await card(page, "la sera").click();
    await card(page, "the evening").click();

    const feedback = page
      .locator("[data-slot=bottom-bar]")
      .getByRole("region", { name: "Answer feedback" });

    await expect(feedback.getByText("Not quite")).toBeVisible();
    await expect(feedback.getByText(CORRECTION)).toBeVisible();
    await expect(next).toBeEnabled();
    await expect(next).toBeFocused();

    await feedback.getByRole("button", { name: "Explain" }).click();

    await expect(
      page.getByRole("region", { name: "Explain" }).getByText("il martedì → Thursday"),
    ).toBeVisible();

    const attempt = foundRow(
      await db.query.attempts.findFirst({ where: { itemId: item.id, userId: user.id } }),
    );

    expect(attempt.isCorrect).toBe(false);
    expect(attempt.answer).toMatchObject({ misses: [{ left: 0 }] });
  });
});
