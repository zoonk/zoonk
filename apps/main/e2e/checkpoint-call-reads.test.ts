import { prisma } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { expect, test } from "./fixtures";
import { createLanguageChallenge } from "./language-challenge-fixtures";
import { openAs } from "./study-flow";

async function readLearnerState(userId: string) {
  const [sessions, conversations, aiCalls, usage, items] = await Promise.all([
    prisma.studySession.findMany({
      include: { blocks: { orderBy: { position: "asc" } } },
      orderBy: { localDate: "asc" },
      where: { userId },
    }),
    prisma.languageConversation.count({ where: { userId } }),
    prisma.aiCall.count({ where: { userId } }),
    prisma.usageRecord.count({ where: { userId } }),
    prisma.planItem.findMany({
      orderBy: { position: "asc" },
      where: { plan: { goal: { userId } } },
    }),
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
