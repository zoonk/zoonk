import { randomUUID } from "node:crypto";
import { type Page, type Request } from "@playwright/test";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { holdScripts } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { expect, test } from "./fixtures";
import { ANSWERED, createMappedGoal } from "./onboarding-fixtures";
import { LESSON_QUESTION, openAs } from "./study-flow";
import { createStudySet, findTodayStart } from "./study-set";

function isFeedbackSend(request: Request) {
  return request.method() === "POST" && new URL(request.url()).pathname === "/v1/feedback";
}

/** A Server Action posts to the page it runs on. */
function isActionOn(path: string) {
  return (request: Request) =>
    request.method() === "POST" &&
    new URL(request.url()).pathname === path &&
    Boolean(request.headers()["next-action"]);
}

/** Answers go from the browser to the API, which saves them while the next question shows. */
function isOnboardingAnswer({ goalId, question }: { goalId: string; question: string }) {
  return (request: Request) =>
    request.method() === "POST" &&
    new URL(request.url()).pathname === `/v1/goals/${goalId}/onboarding/answers` &&
    (request.postData()?.includes(`"question":"${question}"`) ?? false);
}

function count(page: Page, matches: (request: Request) => boolean) {
  const sent: Request[] = [];

  page.on("request", (request) => {
    if (matches(request)) {
      sent.push(request);
    }
  });

  return sent;
}

async function openOnboardingStep(userId: string, step: "buddy") {
  const goal = await createMappedGoal(userId);
  const answered = [...ANSWERED.filter((question) => question !== step), "placement"];

  await db
    .update(tables.goals)
    .set({ details: { answered, subject: "algebra" } })
    .where(eq(tables.goals.id, goal.id));

  return goal;
}

test.describe("Presses made before the page hydrates", () => {
  test("a help message sent twice goes out once, with its kind and the words it had at the first press, and keeps only the words typed after", async ({
    page,
  }) => {
    const email = `early-${randomUUID()}@zoonk.test`;
    const sent = `The lesson froze on my phone ${randomUUID()}.`;
    const typedAfter = "Then the app closed.";
    const sends = count(page, isFeedbackSend);
    const release = await holdScripts(page);

    await page.goto("/support", { waitUntil: "domcontentloaded" });
    const message = page.getByRole("textbox", { name: "Message" });
    const send = page.getByRole("button", { name: "Send message" });

    await page.getByRole("radio", { name: "Problem" }).check();
    await message.fill(sent);
    await page.getByRole("textbox", { name: "Your email, for our reply" }).fill(email);
    await send.click();

    await expect(send).toHaveAttribute("aria-busy", "true");

    await message.fill(`${sent} ${typedAfter}`);
    await send.click();
    await release();

    await expect(
      page.getByText("Message sent successfully! We’ll get back to you soon."),
    ).toBeVisible();

    await expect(message).toHaveValue(typedAfter);

    await expect
      .poll(() =>
        db.query.feedback.findMany({ columns: { context: true, message: true }, where: { email } }),
      )
      .toMatchObject([{ context: { topic: "problem" }, message: sent }]);

    expect(sends).toHaveLength(1);
  });

  // Each page's own content streams in its own Suspense boundary, which hydrates after the rest.
  test("a switch, a dialog and a menu in a part that hydrates after the rest each act once", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const statement = `Practices on the train ${uniqueTag(6)}`;
    await memoryFactFixture({ statement, userId: noProgressUser.id });
    const usageSaves = count(page, isActionOn("/settings/privacy"));
    const releasePrivacy = await holdScripts(page);

    await page.goto("/settings/privacy", { waitUntil: "domcontentloaded" });
    const usage = page.getByRole("switch", { name: "Share usage data" });
    const remove = page.getByRole("button", { name: "Delete account" });
    const sharing = (await usage.getAttribute("aria-checked")) === "true";

    await usage.click();
    await remove.click();
    await usage.click();

    await expect(usage).toHaveAttribute("aria-busy", "true");
    await expect(remove).toHaveAttribute("aria-busy", "true");

    await releasePrivacy();

    const confirm = page.getByRole("alertdialog", { name: "Delete your account?" });

    await expect(confirm).toBeVisible();

    await confirm.getByRole("button", { name: "Cancel" }).click();

    await expect(usage).toHaveAttribute("aria-checked", String(!sharing));

    await expect
      .poll(() =>
        db.query.userLearningProfiles.findFirst({
          columns: { shareUsageData: true },
          where: { userId: noProgressUser.id },
        }),
      )
      .toStrictEqual({ shareUsageData: !sharing });

    expect(usageSaves).toHaveLength(1);

    // A menu opens on the press itself, as a select does, so its held click must still open it.
    const releaseMemory = await holdScripts(page);
    await page.goto("/settings/about-you", { waitUntil: "domcontentloaded" });
    const options = page.getByRole("button", { name: `Options for “${statement}”` });

    await options.click();

    await expect(options).toHaveAttribute("aria-busy", "true");

    await releaseMemory();

    await expect(page.getByRole("menuitem", { name: "Delete" })).toBeVisible();
  });

  test("Enter and repeated Continue presses save the buddy name once without navigating", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await openOnboardingStep(noProgressUser.id, "buddy");
    const path = `/start/${goal.id}`;
    const isAnswer = isOnboardingAnswer({ goalId: goal.id, question: "buddy" });
    const saves = count(page, isAnswer);

    const submissions = count(page, (request) => {
      const url = new URL(request.url());

      return (
        request.isNavigationRequest() &&
        request.method() === "GET" &&
        url.pathname === path &&
        request.url().includes("?")
      );
    });

    const release = await holdScripts(page);

    await page.goto(path, { waitUntil: "domcontentloaded" });
    const name = page.getByRole("textbox", { exact: true, name: "Name" });
    const next = page.getByRole("button", { exact: true, name: "Continue" });

    await name.fill("Pip");
    await name.press("Enter");

    await expect(next).toHaveAttribute("data-held", "");

    await next.click();
    await next.click();

    expect(submissions).toHaveLength(0);
    expect(saves).toHaveLength(0);

    const [saved] = await Promise.all([
      page.waitForResponse((response) => isAnswer(response.request())),
      release(),
    ]);

    expect(saved.ok()).toBe(true);

    await expect(page.getByRole("heading", { name: "Choose your buddy" })).toBeHidden();

    await expect
      .poll(() =>
        db.query.userLearningProfiles.findFirst({
          columns: { buddyName: true },
          where: { userId: noProgressUser.id },
        }),
      )
      .toEqual({ buddyName: "Pip" });

    expect(submissions).toHaveLength(0);
    expect(saves).toHaveLength(1);
  });

  test("Enter on Today's Start opens its lesson", async ({ browser }) => {
    const { lesson, user } = await createStudySet();
    const page = await openAs(browser, user);
    const release = await holdScripts(page);

    await page.goto("/today", { waitUntil: "domcontentloaded" });

    await expect(findTodayStart(page)).toBeVisible();

    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(new RegExp(`/learn/${lesson.id}`, "u"));

    await release();

    await expect(page.getByText(LESSON_QUESTION)).toBeVisible();
  });

  test("a buddy picked, changed and picked again before the page hydrates, then sent as it hydrates, saves the last pick", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await openOnboardingStep(noProgressUser.id, "buddy");
    const path = `/start/${goal.id}`;
    const isAnswer = isOnboardingAnswer({ goalId: goal.id, question: "buddy" });
    const release = await holdScripts(page);

    await page.goto(path, { waitUntil: "domcontentloaded" });
    const noodle = page.getByRole("radio", { name: /^Noodle/u });
    const otto = page.getByRole("radio", { name: /^Otto/u });

    await noodle.click();
    await otto.click();
    await noodle.click();

    await expect(noodle).toHaveAttribute("data-held", "checked");
    await expect(otto).not.toHaveAttribute("data-held");

    // Continue lands in the first frame React owns the step, before the held pick reaches it.
    await page.evaluate(() => {
      const send = () => {
        const button = document.querySelector<HTMLButtonElement>("button[type=submit]");
        const form = button?.form;

        if (button && form && Object.keys(form).some((key) => key.startsWith("__reactProps$"))) {
          button.click();
          return;
        }

        requestAnimationFrame(send);
      };

      requestAnimationFrame(send);
    });

    const [saved] = await Promise.all([
      page.waitForResponse((response) => isAnswer(response.request())),
      release(),
    ]);

    expect(saved.ok()).toBe(true);

    await expect
      .poll(() =>
        db.query.userLearningProfiles.findFirst({
          columns: { buddyKind: true },
          where: { userId: noProgressUser.id },
        }),
      )
      .toEqual({ buddyKind: "noodle" });
  });

  test("two early lesson taps advance one screen without moving focus to its action", async ({
    browser,
    noProgressUser,
  }) => {
    const { lesson } = await playableLessonFixture({
      steps: [
        {
          content: {
            text: "A cloud shows where the electron is likely to be.",
            title: "A cloud, not a little ball",
          },
          kind: "explanation",
        },
        {
          content: { text: "Read the darker areas first.", title: "Reading the cloud" },
          kind: "explanation",
        },
        "check",
      ],
    });

    const context = await browser.newContext({
      hasTouch: true,
      storageState: noProgressUser.storageState,
    });

    const page = await context.newPage();
    const path = `/learn/${lesson.id}`;

    const starts = count(
      page,
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname === `/api/library/lessons/${lesson.id}/starts`,
    );

    const release = await holdScripts(page);

    await page.goto(path, { waitUntil: "domcontentloaded" });
    const next = page.getByRole("button", { name: /^Continue/u });
    await next.tap();
    await next.tap();

    await expect(next).toHaveAttribute("data-held", "");
    expect(starts).toHaveLength(0);

    await release();

    await expect(page.getByText("Reading the cloud", { exact: true })).toBeVisible();

    await expect(
      page.getByText('What does the electron "cloud" show?', { exact: true }),
    ).toBeHidden();

    await expect
      .poll(() => page.evaluate(() => document.activeElement === document.body))
      .toBe(true);

    await expect.poll(() => starts.length).toBe(1);

    await context.close();
  });

  test("an early Cancel Plus press opens only the confirmation", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const saved = foundRow(
      await db
        .insert(tables.subscriptions)
        .values({
          periodEnd: new Date(Date.now() + 86_400_000),
          periodStart: new Date(),
          plan: "plus",
          provider: "stripe",
          referenceId: noProgressUser.id,
          status: "active",
          stripeCustomerId: `cus_test_e2e_${randomUUID()}`,
          stripeSubscriptionId: `sub_test_e2e_${randomUUID()}`,
        })
        .returning(),
    );

    const path = "/subscription";
    const cancellations = count(page, isActionOn(path));
    const release = await holdScripts(page);

    await page.goto(path, { waitUntil: "domcontentloaded" });
    const cancel = page.getByRole("button", { exact: true, name: "Cancel Plus" });
    await cancel.click();
    await cancel.click();

    await expect(cancel).toHaveAttribute("data-held", "");

    await release();

    const confirm = page.getByRole("alertdialog", { name: "Cancel Plus?" });

    await expect(confirm).toBeVisible();

    await confirm.getByRole("button", { name: "Keep Plus" }).click();

    await expect(confirm).toBeHidden();

    expect(cancellations).toHaveLength(0);

    await expect(
      db.query.subscriptions.findFirst({ where: { id: saved.id } }),
    ).resolves.toMatchObject({ cancelAtPeriodEnd: false, status: "active" });
  });

  test("a held press on a blank goal puts the cursor in the box", async ({ page }) => {
    const sends = count(
      page,
      (request) => request.method() === "POST" && Boolean(request.headers()["next-action"]),
    );

    const release = await holdScripts(page);
    await page.goto("/courses", { waitUntil: "domcontentloaded" });

    const field = page.getByRole("textbox", { name: "I want to" }).first();
    const send = page.getByRole("button", { exact: true, name: "Build my plan" }).first();
    // Native required validation allows a space; the app reads a blank goal as nothing typed.
    await field.fill(" ");
    await send.click();

    await expect(send).toHaveAttribute("data-held", "");

    await release();

    await expect(send).not.toHaveAttribute("data-held");
    await expect(field).toBeFocused();
    await expect(page).toHaveURL(/\/courses$/u);
    expect(sends).toHaveLength(0);
  });
});
