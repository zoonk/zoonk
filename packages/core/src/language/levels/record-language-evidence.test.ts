import { db, foundRow } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { loadLanguageStepEvidence, writeLanguageStepEvidence } from "./record-language-evidence";

const ENGLISH_BEGINNER = { level: "beginner" as const, targetLanguage: "en" };

async function learner() {
  const user = await userFixture();

  await goalFixture({
    details: { level: "A2", skillLevels: { listening: "B1" } },
    kind: "language",
    language: "pt",
    targetLanguage: "en",
    userId: user.id,
  });

  return user;
}

async function recordEvidence(input: Parameters<typeof loadLanguageStepEvidence>[0]) {
  const evidence = await loadLanguageStepEvidence(input);

  if (evidence) {
    await db.transaction((tx) => writeLanguageStepEvidence(tx, evidence));
  }
}

describe(writeLanguageStepEvidence, () => {
  it("starts each skill at the level test's level and counts the answer", async () => {
    const user = await learner();

    await recordEvidence({
      isCorrect: true,
      lesson: ENGLISH_BEGINNER,
      step: { kind: "listening" },
      userId: user.id,
    });

    const listening = foundRow(
      await db.query.languageSkillLevels.findFirst({
        where: { language: "en", skill: "listening", userId: user.id },
      }),
    );

    expect(listening).toMatchObject({
      score: 2,
      startScore: 2,
      windowCeiling: 1.5,
      windowCorrect: 1,
      windowTotal: 1,
    });
  });

  it("counts every answer given at the same moment, even before the skill has a level", async () => {
    const user = await learner();
    const answers = 5;

    await Promise.all(
      Array.from({ length: answers }, () =>
        recordEvidence({
          isCorrect: true,
          lesson: ENGLISH_BEGINNER,
          step: { kind: "vocabulary" },
          userId: user.id,
        }),
      ),
    );

    const levels = await db.query.languageSkillLevels.findMany({ where: { userId: user.id } });

    expect(levels).toMatchObject([{ windowCorrect: answers, windowTotal: answers }]);
  });
});
