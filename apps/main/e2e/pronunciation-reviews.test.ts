import { and, countRows, jsonAt, or, prisma } from "@zoonk/db";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";
import { allowPronunciationRecording } from "./pronunciation-recording";
import { pressThrough, saveMissions, storyOnward } from "./study-flow";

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

  await prisma.orm.public.WordPronunciation.create({
    pronunciation: "RÉNT",
    tip: "Em inglês, o r do começo não soa como h.",
    userLanguage: "pt",
    wordId: rent.id,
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

      const session = await prisma.orm.public.StudySession.where({
        goalId: user.goalId,
        userId: user.id,
      })
        .orderBy((row) => row.createdAt.desc())
        .firstOrThrow();

      await saveMissions(session.id, [
        { anchor: {}, kind: "pronunciation", opens: { kind: "pronunciation" }, total: 1 },
      ]);

      await page.reload();

      const missions = page.getByRole("region", { name: "Missions" });
      const mission = missions.getByRole("link", { name: /^Practice pronunciation/u });

      await expect(mission).toHaveAttribute("href", `/pronunciation?goal=${user.goalId}`);

      await mission.click();

      await expect(page.getByRole("region", { name: "The sentence to say" })).toContainText(
        rent.word,
      );

      const verdict = page
        .locator("[data-slot=bottom-bar]")
        .getByRole("region", { name: "Answer feedback" });

      await page.getByRole("button", { exact: true, name: "Record" }).click();
      await page.getByRole("button", { name: /^Stop/u }).click();

      await expect(verdict).toContainText("Correct!");

      await expect(page.getByRole("region", { name: "The sentence to say" })).toContainText(
        rent.word,
      );

      await expect(
        countRows(
          prisma.orm.public.PronunciationReview.where((row) =>
            and(
              row.dueAt.lte(new Date()),
              row.userId.eq(user.id),
              row.wordId.in([rent.id, deposit.id]),
            ),
          ),
        ),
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
        countRows(
          prisma.orm.public.PronunciationReview.where((row) =>
            and(
              row.dueAt.lte(new Date()),
              row.userId.eq(user.id),
              row.wordId.in([rent.id, deposit.id]),
            ),
          ),
        ),
      ).resolves.toBe(0);

      await page.getByRole("button", { name: "See result" }).click();

      const end = page.getByRole("status").filter({ hasText: "Practice done" });

      await expect(end.getByRole("heading", { level: 2, name: "Practice done" })).toBeVisible();
      await expect(end).toContainText("2 of 2 sounded right");

      const event = await prisma.orm.public.LearningEvent.where({
        lessonKind: "pronunciationReview",
        userId: user.id,
      })
        .orderBy((row) => row.createdAt.desc())
        .firstOrThrow();

      expect(event).toMatchObject({ correctAnswers: 2, incorrectAnswers: 0 });

      await expect(
        prisma.orm.public.Attempt.where((row, tools) =>
          and(
            or(
              jsonAt(tools, row.answer, ["transcript"]).eq(`I said ${rent.word} today.`),
              jsonAt(tools, row.answer, ["transcript"]).eq(`I said ${deposit.word} today.`),
            ),
            row.userId.eq(user.id),
          ),
        )
          .select("isCorrect")
          .all(),
      ).resolves.toStrictEqual([{ isCorrect: true }, { isCorrect: true }]);

      // The mission the round finished is one of the result's next screens, and the way on waits there.
      const done = page.getByRole("link", { name: /^Done/u });

      await expect(done).toBeHidden();

      await pressThrough(
        page,
        () => storyOnward(page).click({ timeout: 1000 }),
        page.getByText("Mission done", { exact: true }),
      );

      await pressThrough(page, () => storyOnward(page).click({ timeout: 1000 }), done);
    });
  });
});
