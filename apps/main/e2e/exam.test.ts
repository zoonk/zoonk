import { type Request, type Route } from "@playwright/test";
import { playMock, readRunningMock } from "./exam-fixtures";
import { type Page, expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";

const NOT_THROUGH = "That didn’t go through. Your answers are saved. Try again in a moment.";

async function holdPosts(page: Page, matches: (request: Request) => boolean) {
  const held: Route[] = [];
  const { promise: intercepted, resolve } = Promise.withResolvers<Request>();
  let holding = true;

  await page.route("**/*", async (route) => {
    const request = route.request();

    if (holding && request.method() === "POST" && matches(request)) {
      held.push(route);
      resolve(request);
      return;
    }

    await route.fallback();
  });

  return {
    intercepted,
    release: async () => {
      holding = false;
      await Promise.all(held.map((route) => route.abort().catch(() => null)));
    },
    stopHolding: () => {
      holding = false;
    },
  };
}

function holdServerActions(page: Page, matches: (body: string) => boolean) {
  return holdPosts(
    page,
    (request) => Boolean(request.headers()["next-action"]) && matches(request.postData() ?? ""),
  );
}

test.describe("Exam goal", () => {
  test("a mock in real conditions, its hand-in wait bounded, and its result", async ({
    browser,
  }) => {
    test.slow();

    await asPersona(browser, { persona: "exam", state: "mock-ready" }, async ({ page, user }) => {
      await page.goto("/today");
      await page.getByRole("link", { exact: true, name: "Start" }).click();

      const start = page.getByRole("button", { exact: true, name: "Start" });
      const timer = page.getByRole("timer", { name: "Time left" });

      await expect(start).toBeEnabled();
      await expect(timer).toBeHidden();

      await start.click();

      await expect(timer).toBeVisible();

      const mock = await readRunningMock({ goalId: user.goalId, userId: user.id });

      const isHandIn = (body: string) => body.includes(mock.blockId) && !body.includes("itemId");

      await page.clock.install();

      const handingIn = await holdServerActions(page, isHandIn);
      await playMock({ answers: mock.answers, page });

      const handIn = page.getByRole("button", { exact: true, name: "Hand in" });

      await expect(page.getByRole("alertdialog")).toBeHidden();
      await expect(handIn).toBeDisabled();

      const heldHandIn = await handingIn.intercepted;
      await page.clock.fastForward(11_000);

      await expect(
        page.getByText("Still handing it in. This is taking longer than usual."),
      ).toBeVisible();

      await page.clock.fastForward(35_000);

      await expect(page.getByText(NOT_THROUGH)).toBeVisible();

      await handingIn.release();

      await handIn.click();

      const submitted = page.waitForResponse((response) => {
        const request = response.request();

        return (
          request.method() === "POST" &&
          request.headers()["next-action"] === heldHandIn.headers()["next-action"] &&
          isHandIn(request.postData() ?? "")
        );
      });

      await page
        .getByRole("alertdialog", { name: "Hand in the mock exam?" })
        .getByRole("button", { name: "Hand in" })
        .click();

      const response = await submitted;

      expect(response.ok()).toBe(true);
      expect(await response.finished()).toBeNull();

      await expect(
        page.getByRole("heading", { level: 1, name: /^Mock exam \d+\s*\d+–\d+ estimated$/u }),
      ).toBeVisible();

      // On a wide screen the answers sit under the score, opening on the misses.
      const answers = page.getByRole("region", { name: "Answers" });
      const wrongAnswer = answers.getByRole("button", { name: /, Wrong, Not sure/u });

      await expect(wrongAnswer).toHaveAttribute("aria-expanded", "false");

      await wrongAnswer.click();

      await expect(wrongAnswer).toHaveAttribute("aria-expanded", "true");

      await wrongAnswer.click();

      await expect(wrongAnswer).toHaveAttribute("aria-expanded", "false");

      // A right answer the learner marked as unsure is a tab away, with the miss.
      await answers.getByRole("tab", { name: /Not sure/u }).click();

      const unsure = answers.getByRole("tabpanel", { name: /Not sure/u });

      await expect(unsure.getByRole("button", { name: /, Right, Not sure/u })).toBeVisible();
      await expect(unsure.getByRole("button", { name: /, Wrong, Not sure/u })).toBeVisible();
    });
  });
});
