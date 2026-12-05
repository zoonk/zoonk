import { randomUUID } from "node:crypto";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { prisma } from "@zoonk/db";
import { type Page, expect, test } from "./fixtures";
import { answerRight, createStudyDay, openAs, pressThrough, pressUntil } from "./study-day";

async function useUpFreeLessons(userId: string) {
  await prisma.usageRecord.createMany({
    data: Array.from({ length: getFreePlanLimits().lessonsPer30Days ?? 0 }, () => ({
      countedAt: new Date(),
      kind: "lessonStart" as const,
      targetId: randomUUID(),
      userId,
    })),
  });
}

async function expectUsedUp(page: Page) {
  await expect(
    page.getByRole("heading", { level: 1, name: "You've used your free lessons" }),
  ).toBeVisible();

  await expect(page.getByRole("link", { name: /^Subscribe/u })).toBeVisible();
  await expect(page.getByRole("button", { name: "Stop for today" })).toBeVisible();
}

test.describe("A free learner out of lessons", () => {
  test("reads it on the day's lesson before any tap, in the session and at the end of a block's story", async ({
    browser,
  }) => {
    const { session, user } = await createStudyDay({ reviewDone: true });
    await useUpFreeLessons(user.id);

    const lesson = await prisma.studySessionBlock.findFirstOrThrow({
      where: { kind: "learn", sessionId: session.id },
    });

    const page = await openAs(browser, user);

    await page.goto(`/session?block=${lesson.id}`);
    await expectUsedUp(page);

    await expect(page).toHaveURL(`/session?block=${lesson.id}`);

    // The day goes on past the lesson it can't open, to its practice.
    await page.goto("/session");

    await pressUntil(
      () => page.keyboard.press("Enter"),
      page.getByRole("main").getByRole("button", { exact: true, name: "Start" }),
      { visible: false },
    );

    await answerRight(page, /^Practice one/u);
    await answerRight(page, /^Practice two/u);

    await expect(page.getByRole("heading", { level: 1, name: "Practice complete" })).toBeVisible();

    await pressThrough(
      page,
      () => page.getByRole("button", { name: /^Continue/u }).click({ timeout: 1000 }),
      page.getByRole("button", { name: "Stop for today" }),
    );

    await expectUsedUp(page);

    await page.getByRole("button", { name: "Stop for today" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Done for now" })).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();
    await expectUsedUp(page);

    await expect(page).toHaveURL(`/session?block=${lesson.id}`);

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: lesson.id } }),
    ).resolves.toMatchObject({ startedAt: null, status: "pending" });

    await page.context().close();
  });
});
