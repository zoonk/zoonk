import { createHmac } from "node:crypto";
import { countRows, found, prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { centerOf, expectHydrated } from "@zoonk/e2e/hydration";
import { expect, test } from "./fixtures";
import { openAs } from "./study-flow";
import { createStudySet, findTodayStart } from "./study-set";

/** Core signs links with this key wherever no secret is set, these servers included. */
const LOCAL_UNSUBSCRIBE_SECRET = "zoonk-local-study-reminder-unsubscribe";

function signUnsubscribeToken(userId: string): string {
  const signature = createHmac("sha256", LOCAL_UNSUBSCRIBE_SECRET)
    .update(`study-reminder-email-unsubscribe:${userId}`)
    .digest("base64url");

  return `${userId}.${signature}`;
}

function readActiveGoalId(userId: string) {
  return prisma.orm.public.UserLearningProfile.where({ userId })
    .select("activeGoalId")
    .firstOrThrow()
    .then((profile) => profile.activeGoalId);
}

/** Another learner's goal moves to the learner, as a second active goal that isn't the active one. */
async function addOtherGoal(userId: string) {
  const other = await createStudySet();

  await Promise.all([
    found(prisma.orm.public.Goal.where({ id: other.goal.id }).updateAll({ userId })),
    found(
      prisma.orm.public.UserLearningProfile.where({ userId: other.user.id }).updateAll({
        activeGoalId: null,
      }),
    ),
  ]);

  return other.goal;
}

function readReminder(userId: string) {
  return prisma.orm.public.StudyReminder.where({ userId })
    .select("emailOn", "offeredAt", "time")
    .first();
}

test.describe("Study reminders", () => {
  test("the email's unsubscribe link changes nothing until its button turns email off", async ({
    browser,
  }) => {
    const user = await createE2EUser(getBaseURL());

    await prisma.orm.public.StudyReminder.create({
      emailOn: true,
      locale: "en",
      time: "19:00",
      userId: user.id,
    });

    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`/study-reminders/unsubscribe?token=${signUnsubscribeToken(user.id)}`);

    const turnOff = page.getByRole("button", { name: "Turn off" });

    await expect(readReminder(user.id)).resolves.toMatchObject({ emailOn: true });

    await turnOff.click();

    await expect(page.getByRole("heading", { name: "Email reminders are off" })).toBeVisible();
    await expect(readReminder(user.id)).resolves.toMatchObject({ emailOn: false });

    await context.close();
  });

  test("a reminder's link offers its goal on Today and switches only on the learner's click", async ({
    browser,
  }) => {
    const learner = await createStudySet();
    const other = await addOtherGoal(learner.user.id);

    const sessions = await countRows(
      prisma.orm.public.StudySession.where({ userId: learner.user.id }),
    );

    const page = await openAs(browser, learner.user);
    await page.goto(`/today?goal=${other.id}`);

    const switchGoal = page.getByRole("button", { exact: true, name: "Switch" });

    await expect(page.getByText(`Your study reminder was for ${other.title}.`)).toBeVisible();
    await expect(readActiveGoalId(learner.user.id)).resolves.toBe(learner.goal.id);

    await expect(
      countRows(prisma.orm.public.StudySession.where({ userId: learner.user.id })),
    ).resolves.toBe(sessions);

    await switchGoal.click();

    await expect(page).toHaveURL(/\/today$/u);
    await expect.poll(() => readActiveGoalId(learner.user.id)).toBe(other.id);
    await expect(switchGoal).toBeHidden();
    await expect(findTodayStart(page)).toHaveAttribute("href", new RegExp(`goal=${other.id}`, "u"));

    await page.context().close();
  });

  test("a link to another learner's, an archived or the active goal offers nothing", async ({
    browser,
  }) => {
    const [learner, stranger] = await Promise.all([createStudySet(), createStudySet()]);
    const archived = await addOtherGoal(learner.user.id);

    await found(
      prisma.orm.public.Goal.where({ id: archived.id }).updateAll({ status: "archived" }),
    );

    const page = await openAs(browser, learner.user);

    for (const goalId of [stranger.goal.id, archived.id, learner.goal.id, "not-a-goal"]) {
      // oxlint-disable-next-line no-await-in-loop -- One page, one link at a time.
      await page.goto(`/today?goal=${goalId}`);
      // oxlint-disable-next-line no-await-in-loop -- Waits for the page each link opened.
      await expectHydrated(findTodayStart(page));

      // oxlint-disable-next-line no-await-in-loop -- Checks the page each link opened.
      await expect(page.getByRole("button", { exact: true, name: "Switch" })).toHaveCount(0);
    }

    await expect(readActiveGoalId(learner.user.id)).resolves.toBe(learner.goal.id);

    await page.context().close();
  });

  test("Today can't start the previous goal while a reminder's switch is on its way", async ({
    browser,
  }) => {
    const learner = await createStudySet();
    const other = await addOtherGoal(learner.user.id);

    const page = await openAs(browser, learner.user);
    await page.goto(`/today?goal=${other.id}`);

    const switchGoal = page.getByRole("button", { exact: true, name: "Switch" });
    const start = await centerOf(findTodayStart(page));
    await expectHydrated(switchGoal);

    const held = Promise.withResolvers<null>();
    const sent = Promise.withResolvers<null>();

    await page.route("**/*", async (route) => {
      const request = route.request();

      if (request.headers()["next-action"] && request.postData()?.includes(other.id)) {
        sent.resolve(null);
        await held.promise;
      }

      await route.continue();
    });

    try {
      await switchGoal.click();
      await sent.promise;
      await page.mouse.click(start.x, start.y);
      await page.keyboard.press("Enter");

      await expect(page).toHaveURL(/\/today\?goal=/u);
    } finally {
      held.resolve(null);
    }

    await expect(page).toHaveURL(/\/today$/u);
    await expect.poll(() => readActiveGoalId(learner.user.id)).toBe(other.id);

    await expect(
      countRows(
        prisma.orm.public.StudySessionBlock.where((row) =>
          row.session.some((session) => session.goalId.eq(learner.goal.id)),
        ),
      ),
    ).resolves.toBe(0);

    await page.context().close();
  });
});
