import { prisma } from "@zoonk/db";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";
import { allowPronunciationRecording } from "./pronunciation-recording";
import { pressThrough, saveMissions } from "./study-day";

async function seedDueWords(userId: string) {
  const organization = await aiOrganizationFixture();
  const suffix = uniqueTag(6);

  const [rent, deposit] = await Promise.all(
    [`rent${suffix}`, `deposit${suffix}`].map((word) =>
      wordFixture({ organizationId: organization.id, targetLanguage: "en", word }),
    ),
  );

  if (!rent || !deposit) {
    throw new Error("Words weren't created");
  }

  await prisma.wordPronunciation.create({
    data: {
      pronunciation: "RÉNT",
      tip: "Em inglês, o r do começo não soa como h.",
      userLanguage: "pt",
      wordId: rent.id,
    },
  });

  await Promise.all([
    pronunciationReviewFixture({ dueAt: new Date(Date.now() - 60_000), userId, wordId: rent.id }),
    pronunciationReviewFixture({ userId, wordId: deposit.id }),
  ]);

  return { deposit, rent };
}

test.describe("Pronunciation reviews", () => {
  test("a recorded round saves each word and completes the pronunciation activity", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "language" }, async ({ page, user }) => {
      const { rent, deposit } = await seedDueWords(user.id);

      await page.setViewportSize({ height: 900, width: 1440 });
      await allowPronunciationRecording(page);
      await page.goto("/today");

      const session = await prisma.studySession.findFirstOrThrow({
        orderBy: { createdAt: "desc" },
        where: { goalId: user.goalId, userId: user.id },
      });

      await saveMissions(session.id, [
        { anchor: {}, kind: "pronunciation", opens: { kind: "pronunciation" }, total: 1 },
      ]);

      await page.reload();

      await page.getByRole("button", { name: /^Missions/u }).click();
      const missions = page.getByRole("dialog", { name: "Missions" });
      const mission = missions.getByRole("link", { name: /^Practice pronunciation/u });

      await expect(mission).toHaveAttribute("href", `/pronunciation?goal=${user.goalId}`);

      await mission.click();

      await expect(page.getByRole("region", { name: "The sentence to say" })).toContainText(
        rent.word,
      );

      const verdict = page
        .locator("[data-slot=bottom-bar]")
        .getByRole("region", { name: "Answer feedback" });

      const replay = page
        .locator("[data-slot=bottom-bar]")
        .getByRole("button", { name: "Hear the sentence again" });

      await expect(replay).toBeVisible();

      await page.getByRole("button", { exact: true, name: "Record" }).click();
      await page.getByRole("button", { name: /^Stop/u }).click();

      await expect(verdict).toContainText("Correct!");
      await expect(replay).toBeVisible();

      await expect(page.getByRole("region", { name: "The sentence to say" })).toContainText(
        rent.word,
      );

      await expect(
        prisma.pronunciationReview.count({
          where: {
            dueAt: { lte: new Date() },
            userId: user.id,
            wordId: { in: [rent.id, deposit.id] },
          },
        }),
      ).resolves.toBe(1);

      await page.getByRole("button", { exact: true, name: "Continue" }).click();

      await expect(page.getByRole("region", { name: "The sentence to say" })).toContainText(
        deposit.word,
      );

      await page.getByRole("button", { exact: true, name: "Record" }).click();
      await page.getByRole("button", { name: /^Stop/u }).click();

      await expect(verdict).toContainText("Correct!");

      await expect(page.getByRole("region", { name: "The sentence to say" })).toContainText(
        deposit.word,
      );

      await expect(
        prisma.pronunciationReview.count({
          where: {
            dueAt: { lte: new Date() },
            userId: user.id,
            wordId: { in: [rent.id, deposit.id] },
          },
        }),
      ).resolves.toBe(0);

      await page.getByRole("button", { name: "See result" }).click();

      const end = page.getByRole("status").filter({ hasText: "Practice done" });

      await expect(end.getByRole("heading", { level: 2, name: "Practice done" })).toBeVisible();
      await expect(end).toContainText("2 of 2 sounded right");

      const event = await prisma.learningEvent.findFirstOrThrow({
        orderBy: { createdAt: "desc" },
        where: { lessonKind: "pronunciationReview", userId: user.id },
      });

      expect(event).toMatchObject({ correctAnswers: 2, incorrectAnswers: 0 });

      await expect(
        prisma.attempt.findMany({
          select: { isCorrect: true },
          where: {
            OR: [
              { answer: { equals: `I said ${rent.word} today.`, path: ["transcript"] } },
              { answer: { equals: `I said ${deposit.word} today.`, path: ["transcript"] } },
            ],
            userId: user.id,
          },
        }),
      ).resolves.toStrictEqual([{ isCorrect: true }, { isCorrect: true }]);

      // The mission the round finished is the result's next screen, and the way on waits there.
      await expect(page.getByRole("img", { name: "Step 1 of 2" })).toBeVisible();
      await expect(page.getByRole("link", { name: /^Done/u })).toBeHidden();

      await pressThrough(
        page,
        () => page.keyboard.press("Enter"),
        page.getByRole("heading", { level: 1, name: "Today's missions done" }),
      );

      await expect(page.getByRole("link", { name: /^Done/u })).toBeVisible();
    });
  });
});
