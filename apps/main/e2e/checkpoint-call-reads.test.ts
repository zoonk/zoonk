import { countRows, prisma } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { expect, test } from "./fixtures";
import { createLanguageChallenge } from "./language-challenge-fixtures";
import { openAs } from "./study-flow";

async function readLearnerState(userId: string) {
  const [sessions, conversations, aiCalls, usage, items] = await Promise.all([
    prisma.orm.public.StudySession.where({ userId })
      .orderBy((row) => row.localDate.asc())
      .include("blocks", (blocks) => blocks.orderBy((row) => row.position.asc()))
      .all(),
    countRows(prisma.orm.public.LanguageConversation.where({ userId })),
    countRows(prisma.orm.public.AiCall.where({ userId })),
    countRows(prisma.orm.public.UsageRecord.where({ userId })),
    prisma.orm.public.PlanItem.where((row) =>
      row.plan.some((plan) => plan.goal.some((goal) => goal.userId.eq(userId))),
    )
      .orderBy((row) => row.position.asc())
      .all(),
  ]);

  return { aiCalls, conversations, items, sessions, usage };
}

test("Today and the call's page write nothing until the learner starts the call", async ({
  browser,
}) => {
  const { block, user } = await createLanguageChallenge({ plus: true });
  const href = `/checkpoint/${block.id}?session=${block.sessionId}`;
  const before = await readLearnerState(user.id);
  const page = await openAs(browser, user);

  await page.goto("/today");
  await expectHydrated(page.getByRole("heading", { level: 1, name: "Today" }));

  const title = page.getByRole("heading", { level: 1, name: RENTING_SCENARIO.title });
  await page.goto(href);

  await expect(title).toBeVisible();

  await page.reload();

  await expect(title).toBeVisible();

  await expect(readLearnerState(user.id)).resolves.toStrictEqual(before);

  await page.context().close();
});
