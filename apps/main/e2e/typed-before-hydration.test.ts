import { expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { expect, test } from "./fixtures";

test.describe("Text typed before the page hydrates", () => {
  test("an answer typed before a lesson hydrates is the one checked", async ({
    userWithoutProgress: page,
  }) => {
    const { lesson } = await playableLessonFixture({ steps: ["typedAnswer"] });
    const release = await holdScripts(page);

    await page.goto(`/learn/${lesson.id}`, { waitUntil: "domcontentloaded" });

    const answer = page.getByRole("textbox", {
      name: "In your own words: why is the electron drawn as a cloud?",
    });

    await answer.fill("It shows where the electron is likely to be");
    await release();

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();
  });

  test("words added before hydration to a goal the link filled in stay in the box", async ({
    page,
  }) => {
    const release = await holdScripts(page);

    await page.goto("/start?goal=learn+to+cook", { waitUntil: "domcontentloaded" });
    const box = page.getByRole("textbox", { name: "I want to" });

    await expect(box).toHaveValue("learn to cook");

    await box.fill("learn to cook for my family");
    await release();
    await expectHydrated(box);

    await expect(box).toHaveValue("learn to cook for my family");
  });
});
