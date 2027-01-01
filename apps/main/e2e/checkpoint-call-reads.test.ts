import { db, eq, tables } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { expect, test } from "./fixtures";
import { createLanguageChallenge } from "./language-challenge-fixtures";
import { openAs } from "./study-flow";

async function readLearnerState(userId: string) {
  const [sessions, conversations, aiCalls, usage, items] = await Promise.all([
    db.query.studySessions.findMany({
      orderBy: { localDate: "asc" },
      where: { userId },
      with: { blocks: { orderBy: { position: "asc" } } },
    }),
    db.$count(tables.languageConversations, eq(tables.languageConversations.userId, userId)),
    db.$count(tables.aiCalls, eq(tables.aiCalls.userId, userId)),
    db.$count(tables.usageRecords, eq(tables.usageRecords.userId, userId)),
    db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { plan: { goal: { userId } } },
    }),
  ]);

  return { aiCalls, conversations, items, sessions, usage };
}

test("Learn and the call's page write nothing until the learner starts the call", async ({
  browser,
}) => {
  const { block, user } = await createLanguageChallenge({ plus: true });
  const href = `/checkpoint/${block.id}?session=${block.sessionId}`;
  const before = await readLearnerState(user.id);
  const page = await openAs(browser, user);

  await page.goto("/learn");
  await expectHydrated(page.getByRole("navigation", { name: "Stages" }).getByRole("link").first());

  const title = page.getByRole("heading", { level: 1, name: RENTING_SCENARIO.title });
  await page.goto(href);

  await expect(title).toBeVisible();

  await page.reload();

  await expect(title).toBeVisible();

  await expect(readLearnerState(user.id)).resolves.toStrictEqual(before);

  await page.context().close();
});
